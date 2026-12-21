/// <reference types="@cloudflare/workers-types" />

interface Env {
  DB: D1Database;
  MEDIA: KVNamespace;
  ASSETS: Fetcher;
}

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
};

const json = (data: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...SECURITY_HEADERS, ...extra },
  });
const fail = (msg: string, status = 400) => json({ error: msg }, status);

type AdminUser = { email: string; role: "admin" | "editor" };

const SETTING_KEYS = [
  "address_street", "address_city", "contact_phone", "contact_email",
  "schedule_weekdays", "schedule_saturday", "schedule_sunday",
  "social_instagram", "social_whatsapp", "social_facebook", "social_tiktok",
  "booking_url", "legal_name", "legal_nipc",
];

/* ───────────── Autenticação própria (email + password, sessões em D1) ───────────── */

const SESSION_COOKIE = "cb_session";
const SESSION_HOURS = 12;
const INVITE_DAYS = 7;
const PBKDF2_ITER = 100_000;
// Bloqueios: por email (5 falhas em 15 min → 15 min; 10 falhas em 24 h → bloqueado até um administrador desbloquear ou passarem 24 h)
// e por IP (20 em 15 min; 50 em 24 h), para travar ataques a vários emails a partir do mesmo sítio.
const MAX_FAILS = 5;
const FAIL_WINDOW_MIN = 15;
const MAX_FAILS_DAY = 10;
const IP_FAILS = 20;
const IP_FAILS_DAY = 50;
const COMMON_PASSWORDS = ["1234567890", "0123456789", "password123", "password1234", "qwertyuiop", "corebeauty", "corebeauty1", "corebeauty123", "maia123456", "estetica123", "123456789a", "abcdefghij", "iloveyou12", "passwordpassword", "admin12345", "administrador"];

const enc = new TextEncoder();
const toHex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const fromHex = (h: string) => Uint8Array.from(h.match(/.{2}/g)!.map((x) => parseInt(x, 16)));
const randomToken = () => toHex(crypto.getRandomValues(new Uint8Array(32)));
const sha256 = async (s: string) => toHex(await crypto.subtle.digest("SHA-256", enc.encode(s)));

async function pbkdf2(password: string, salt: Uint8Array, iter: number) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations: iter }, key, 256));
}
async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${PBKDF2_ITER}$${toHex(salt)}$${toHex(await pbkdf2(password, salt, PBKDF2_ITER))}`;
}
function timingSafeEqual(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}
async function verifyPassword(password: string, stored: string | null) {
  // Always do the work, so that unknown emails take as long as known ones.
  const [, iter, salt, hash] = (stored || `pbkdf2$${PBKDF2_ITER}$${"00".repeat(16)}$${"00".repeat(32)}`).split("$");
  const got = await pbkdf2(password, fromHex(salt), Number(iter));
  return !!stored && timingSafeEqual(got, fromHex(hash));
}
function checkPasswordStrength(pw: unknown, email = ""): string {
  if (typeof pw !== "string" || pw.length < 10) throw new Error("A password tem de ter pelo menos 10 caracteres");
  if (pw.length > 200) throw new Error("Password demasiado longa");
  const low = pw.toLowerCase();
  const local = email.split("@")[0].toLowerCase();
  if (new Set(low).size < 5) throw new Error("A password é demasiado repetitiva. Use uma combinação mais variada.");
  if (local.length >= 4 && low.includes(local)) throw new Error("A password não pode conter o seu email");
  if (COMMON_PASSWORDS.some((c) => low.includes(c))) throw new Error("Essa password é demasiado comum. Escolha outra.");
  if (!/[a-zA-Z]/.test(pw) || !/[0-9\W_]/.test(pw)) throw new Error("A password tem de ter letras e pelo menos um número ou símbolo");
  return pw;
}

function cookieHeader(token: string, maxAge: number) {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}
function readCookie(req: Request, name: string) {
  const c = req.headers.get("Cookie") || "";
  const m = c.match(new RegExp(`(?:^|;\\s*)${name}=([a-f0-9]{64})`));
  return m ? m[1] : null;
}

async function createSession(env: Env, email: string) {
  const token = randomToken();
  await env.DB.prepare("INSERT INTO admin_sessions (tokenHash,email,expiresAt) VALUES (?,?,datetime('now',?))")
    .bind(await sha256(token), email, `+${SESSION_HOURS} hours`).run();
  await env.DB.prepare("DELETE FROM admin_sessions WHERE expiresAt < datetime('now')").run();
  return token;
}

async function currentUser(req: Request, env: Env): Promise<AdminUser | null> {
  const token = readCookie(req, SESSION_COOKIE);
  if (!token) return null;
  const row = await env.DB.prepare(
    "SELECT u.email, u.role FROM admin_sessions s JOIN admin_users u ON u.email = s.email WHERE s.tokenHash = ? AND s.expiresAt > datetime('now') AND u.passwordHash IS NOT NULL",
  ).bind(await sha256(token)).first<{ email: string; role: string }>();
  return row ? { email: row.email, role: row.role === "admin" ? "admin" : "editor" } : null;
}

async function failCounts(env: Env, key: string) {
  const r = await env.DB.prepare(
    "SELECT SUM(at > datetime('now',?)) AS recent, COUNT(*) AS day FROM login_failures WHERE key = ? AND at > datetime('now','-1 day')",
  ).bind(`-${FAIL_WINDOW_MIN} minutes`, key).first<{ recent: number | null; day: number }>();
  return { recent: r?.recent || 0, day: r?.day || 0 };
}
async function lockMessage(env: Env, email: string, ip: string): Promise<string | null> {
  const [e, i] = await Promise.all([failCounts(env, `e:${email}`), failCounts(env, `i:${ip}`)]);
  if (e.day >= MAX_FAILS_DAY || i.day >= IP_FAILS_DAY)
    return "Acesso bloqueado por excesso de tentativas falhadas. Peça a um administrador para desbloquear, ou tente amanhã.";
  if (e.recent >= MAX_FAILS || i.recent >= IP_FAILS)
    return `Demasiadas tentativas falhadas. Tente novamente daqui a ${FAIL_WINDOW_MIN} minutos.`;
  return null;
}
async function recordFailure(env: Env, keys: string[]) {
  await env.DB.batch([
    ...keys.map((k) => env.DB.prepare("INSERT INTO login_failures (key) VALUES (?)").bind(k)),
    env.DB.prepare("DELETE FROM login_failures WHERE at < datetime('now','-1 day')"),
  ]);
}
async function logAccess(env: Env, email: string, ip: string, event: string, req: Request) {
  const ua = (req.headers.get("User-Agent") || "").slice(0, 200);
  const country = (req as Request & { cf?: { country?: string } }).cf?.country || null;
  await env.DB.batch([
    env.DB.prepare("INSERT INTO access_log (email, ip, country, event, userAgent) VALUES (?,?,?,?,?)").bind(email.slice(0, 254), ip, country, event, ua),
    env.DB.prepare("DELETE FROM access_log WHERE at < datetime('now','-90 days')"),
  ]);
}

async function authApi(req: Request, env: Env, path: string): Promise<Response | null> {
  if (!path.startsWith("/api/auth/")) return null;
  const m = req.method;
  const ip = req.headers.get("CF-Connecting-IP") || "?";

  if (path === "/api/auth/login" && m === "POST") {
    const b = await readJson(req);
    const email = String(b.email || "").trim().toLowerCase().slice(0, 254);
    const password = String(b.password || "").slice(0, 200);
    const keyE = `e:${email}`, keyI = `i:${ip}`;
    const locked = await lockMessage(env, email, ip);
    if (locked) {
      await logAccess(env, email, ip, "bloqueado", req);
      return fail(locked, 429);
    }
    const u = await env.DB.prepare("SELECT email, passwordHash FROM admin_users WHERE email = ?").bind(email).first<{ email: string; passwordHash: string | null }>();
    if (!(await verifyPassword(password, u?.passwordHash ?? null))) {
      await recordFailure(env, [keyE, keyI]);
      await logAccess(env, email, ip, u ? "password errada" : "email desconhecido", req);
      const after = await lockMessage(env, email, ip);
      return fail(after || "Email ou password incorretos", after ? 429 : 401);
    }
    await env.DB.prepare("DELETE FROM login_failures WHERE key = ?").bind(keyE).run();
    await logAccess(env, u!.email, ip, "entrou", req);
    const token = await createSession(env, u!.email);
    return json({ ok: true }, 200, { "Set-Cookie": cookieHeader(token, SESSION_HOURS * 3600) });
  }

  if (path === "/api/auth/logout" && m === "POST") {
    const token = readCookie(req, SESSION_COOKIE);
    if (token) await env.DB.prepare("DELETE FROM admin_sessions WHERE tokenHash = ?").bind(await sha256(token)).run();
    return json({ ok: true }, 200, { "Set-Cookie": cookieHeader("", 0) });
  }

  if (path === "/api/auth/invite" && m === "GET") {
    if ((await failCounts(env, `i:${ip}`)).recent >= IP_FAILS) return fail("Demasiadas tentativas. Tente mais tarde.", 429);
    const t = new URL(req.url).searchParams.get("t") || "";
    const u = /^[a-f0-9]{64}$/.test(t)
      ? await env.DB.prepare("SELECT email FROM admin_users WHERE inviteTokenHash = ? AND inviteExpiresAt > datetime('now')").bind(await sha256(t)).first<{ email: string }>()
      : null;
    if (!u) await recordFailure(env, [`i:${ip}`]);
    return u ? json({ email: u.email }) : fail("Este link expirou ou já foi usado. Peça um novo a um administrador.", 410);
  }

  if (path === "/api/auth/invite" && m === "POST") {
    const b = await readJson(req);
    if ((await failCounts(env, `i:${ip}`)).recent >= IP_FAILS) return fail("Demasiadas tentativas. Tente mais tarde.", 429);
    const t = String(b.token || "");
    const u = /^[a-f0-9]{64}$/.test(t)
      ? await env.DB.prepare("SELECT email FROM admin_users WHERE inviteTokenHash = ? AND inviteExpiresAt > datetime('now')").bind(await sha256(t)).first<{ email: string }>()
      : null;
    if (!u) { await recordFailure(env, [`i:${ip}`]); return fail("Este link expirou ou já foi usado. Peça um novo a um administrador.", 410); }
    const pw = checkPasswordStrength(b.password, u.email);
    await env.DB.batch([
      env.DB.prepare("UPDATE admin_users SET passwordHash = ?, inviteTokenHash = NULL, inviteExpiresAt = NULL WHERE email = ?").bind(await hashPassword(pw), u.email),
      env.DB.prepare("DELETE FROM admin_sessions WHERE email = ?").bind(u.email),
    ]);
    await env.DB.prepare("DELETE FROM login_failures WHERE key = ?").bind(`e:${u.email}`).run();
    await logAccess(env, u.email, ip, "definiu password", req);
    const token = await createSession(env, u.email);
    return json({ ok: true }, 200, { "Set-Cookie": cookieHeader(token, SESSION_HOURS * 3600) });
  }

  return fail("Não encontrado", 404);
}

/* ───────────── Helpers ───────────── */

const str = (v: unknown, max: number, fallback: string | null = null) => {
  if (v === null || v === undefined) return fallback;
  const s = String(v).trim();
  return s === "" ? fallback : s.slice(0, max);
};
const int = (v: unknown) => (Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : 0);
const date = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const url = (v: unknown) => {
  const s = str(v, 2000);
  if (!s) return null;
  if (s.startsWith("/media/")) return s;
  try { const u = new URL(s); return u.protocol === "https:" ? u.toString() : null; } catch { return null; }
};

function treatmentFields(b: Record<string, unknown>) {
  const name = str(b.name, 255);
  if (!name) throw new Error("O nome é obrigatório");
  return [name, str(b.description, 4000), str(b.price, 100, "Sob Consulta"), str(b.category, 50, "geral"), url(b.photoUrl), int(b.displayOrder), b.isActive === false ? 0 : 1];
}
function campaignFields(b: Record<string, unknown>) {
  const title = str(b.title, 255);
  if (!title) throw new Error("O título é obrigatório");
  return [title, str(b.subtitle, 255), str(b.description, 4000), url(b.imageUrl), str(b.ctaLabel, 60), url(b.ctaUrl), date(b.startsAt), date(b.endsAt), int(b.displayOrder), b.isActive === false ? 0 : 1];
}

async function readJson(req: Request): Promise<Record<string, unknown>> {
  try { return (await req.json()) as Record<string, unknown>; } catch { throw new Error("Pedido inválido"); }
}

/* ───────────── API ───────────── */

async function publicApi(env: Env) {
  const today = new Date().toISOString().slice(0, 10);
  const [t, c, s] = await env.DB.batch([
    env.DB.prepare("SELECT id,name,description,price,category,photoUrl,displayOrder FROM treatments WHERE isActive=1 ORDER BY displayOrder, id"),
    env.DB.prepare("SELECT id,title,subtitle,description,imageUrl,ctaLabel,ctaUrl,startsAt,endsAt,displayOrder FROM campaigns WHERE isActive=1 AND (startsAt IS NULL OR startsAt<=?1) AND (endsAt IS NULL OR endsAt>=?1) ORDER BY displayOrder, id").bind(today),
    env.DB.prepare("SELECT key,value FROM settings"),
  ]);
  const settings: Record<string, string> = {};
  for (const r of s.results as { key: string; value: string }[]) settings[r.key] = r.value;
  return json({ treatments: t.results, campaigns: c.results, settings }, 200, { "Cache-Control": "public, max-age=60" });
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function usersApi(req: Request, env: Env, path: string, user: AdminUser): Promise<Response | null> {
  if (!path.startsWith("/api/admin/users")) return null;
  if (user.role !== "admin") return fail("Só administradores podem gerir utilizadores", 403);
  const m = req.method;
  if (path === "/api/admin/users" && m === "GET") {
    return json((await env.DB.prepare(
      `SELECT u.email,u.role,u.createdAt,u.createdBy, u.passwordHash IS NOT NULL AS active, u.inviteExpiresAt,
        (SELECT COUNT(*) FROM login_failures f WHERE f.key = 'e:' || u.email AND f.at > datetime('now','-${FAIL_WINDOW_MIN} minutes')) >= ${MAX_FAILS}
        OR (SELECT COUNT(*) FROM login_failures f WHERE f.key = 'e:' || u.email AND f.at > datetime('now','-1 day')) >= ${MAX_FAILS_DAY} AS locked,
        (SELECT MAX(at) FROM access_log a WHERE a.email = u.email AND a.event = 'entrou') AS lastLogin
       FROM admin_users u ORDER BY u.role, u.email`).all()).results);
  }
  if (path === "/api/admin/users/log" && m === "GET") {
    return json((await env.DB.prepare("SELECT at,email,ip,country,event FROM access_log ORDER BY at DESC LIMIT 100").all()).results);
  }
  if (path === "/api/admin/users" && m === "POST") {
    const b = await readJson(req);
    const email = String(b.email || "").trim().toLowerCase();
    const role = b.role === "admin" ? "admin" : "editor";
    if (!EMAIL_RE.test(email) || email.length > 254) return fail("Email inválido");
    const exists = await env.DB.prepare("SELECT 1 FROM admin_users WHERE email=?").bind(email).first();
    if (exists) return fail("Este email já está na lista");
    const t = randomToken();
    await env.DB.prepare("INSERT INTO admin_users (email,role,createdBy,inviteTokenHash,inviteExpiresAt) VALUES (?,?,?,?,datetime('now',?))")
      .bind(email, role, user.email, await sha256(t), `+${INVITE_DAYS} days`).run();
    return json({ ok: true, inviteUrl: `${new URL(req.url).origin}/admin/convite?t=${t}` }, 201);
  }
  const unl = path.match(/^\/api\/admin\/users\/(.+)\/unlock$/);
  if (unl && m === "POST") {
    const email = decodeURIComponent(unl[1]).toLowerCase();
    await env.DB.prepare("DELETE FROM login_failures WHERE key = ?").bind(`e:${email}`).run();
    return json({ ok: true });
  }
  const inv = path.match(/^\/api\/admin\/users\/(.+)\/invite$/);
  if (inv && m === "POST") {
    const email = decodeURIComponent(inv[1]).toLowerCase();
    if (email === user.email) return fail("Use \"Alterar password\" para mudar a sua própria password");
    const t = randomToken();
    const r = await env.DB.prepare("UPDATE admin_users SET inviteTokenHash=?, inviteExpiresAt=datetime('now',?) WHERE email=?").bind(await sha256(t), `+${INVITE_DAYS} days`, email).run();
    if (!r.meta.changes) return fail("Utilizador não encontrado", 404);
    return json({ ok: true, inviteUrl: `${new URL(req.url).origin}/admin/convite?t=${t}` });
  }
  const mm = path.match(/^\/api\/admin\/users\/(.+)$/);
  if (mm && (m === "DELETE" || m === "PUT")) {
    const email = decodeURIComponent(mm[1]).toLowerCase();
    if (email === user.email) return fail("Não pode alterar ou remover o seu próprio acesso");
    if (m === "PUT") {
      const b = await readJson(req);
      await env.DB.prepare("UPDATE admin_users SET role=? WHERE email=?").bind(b.role === "admin" ? "admin" : "editor", email).run();
    } else {
      await env.DB.batch([
        env.DB.prepare("DELETE FROM admin_sessions WHERE email=?").bind(email),
        env.DB.prepare("DELETE FROM admin_users WHERE email=?").bind(email),
      ]);
    }
    return json({ ok: true });
  }
  return fail("Não encontrado", 404);
}

async function adminApi(req: Request, env: Env, path: string, user: AdminUser): Promise<Response> {
  const m = req.method;
  if (path === "/api/admin/me") return json(user);
  if (path === "/api/admin/password" && m === "POST") {
    const b = await readJson(req);
    const ip = req.headers.get("CF-Connecting-IP") || "?";
    const locked = await lockMessage(env, user.email, ip);
    if (locked) return fail(locked, 429);
    const row = await env.DB.prepare("SELECT passwordHash FROM admin_users WHERE email=?").bind(user.email).first<{ passwordHash: string }>();
    if (!(await verifyPassword(String(b.current || ""), row?.passwordHash ?? null))) {
      await recordFailure(env, [`e:${user.email}`, `i:${ip}`]);
      return fail("A password atual está incorreta", 403);
    }
    const pw = checkPasswordStrength(b.password, user.email);
    await logAccess(env, user.email, ip, "alterou password", req);
    const token = readCookie(req, SESSION_COOKIE)!;
    await env.DB.batch([
      env.DB.prepare("UPDATE admin_users SET passwordHash=? WHERE email=?").bind(await hashPassword(pw), user.email),
      env.DB.prepare("DELETE FROM admin_sessions WHERE email=? AND tokenHash<>?").bind(user.email, await sha256(token)),
    ]);
    return json({ ok: true });
  }
  const u = await usersApi(req, env, path, user);
  if (u) return u;

  // Treatments
  if (path === "/api/admin/treatments" && m === "GET")
    return json((await env.DB.prepare("SELECT * FROM treatments ORDER BY displayOrder, id").all()).results);
  if (path === "/api/admin/treatments" && m === "POST") {
    const f = treatmentFields(await readJson(req));
    await env.DB.prepare("INSERT INTO treatments (name,description,price,category,photoUrl,displayOrder,isActive) VALUES (?,?,?,?,?,?,?)").bind(...f).run();
    return json({ ok: true }, 201);
  }
  let mm = path.match(/^\/api\/admin\/treatments\/(\d+)$/);
  if (mm && m === "PUT") {
    const f = treatmentFields(await readJson(req));
    await env.DB.prepare("UPDATE treatments SET name=?,description=?,price=?,category=?,photoUrl=?,displayOrder=?,isActive=?,updatedAt=datetime('now') WHERE id=?").bind(...f, Number(mm[1])).run();
    return json({ ok: true });
  }
  if (mm && m === "DELETE") {
    await env.DB.prepare("DELETE FROM treatments WHERE id=?").bind(Number(mm[1])).run();
    return json({ ok: true });
  }

  // Campaigns
  if (path === "/api/admin/campaigns" && m === "GET")
    return json((await env.DB.prepare("SELECT * FROM campaigns ORDER BY displayOrder, id DESC").all()).results);
  if (path === "/api/admin/campaigns" && m === "POST") {
    const f = campaignFields(await readJson(req));
    await env.DB.prepare("INSERT INTO campaigns (title,subtitle,description,imageUrl,ctaLabel,ctaUrl,startsAt,endsAt,displayOrder,isActive) VALUES (?,?,?,?,?,?,?,?,?,?)").bind(...f).run();
    return json({ ok: true }, 201);
  }
  mm = path.match(/^\/api\/admin\/campaigns\/(\d+)$/);
  if (mm && m === "PUT") {
    const f = campaignFields(await readJson(req));
    await env.DB.prepare("UPDATE campaigns SET title=?,subtitle=?,description=?,imageUrl=?,ctaLabel=?,ctaUrl=?,startsAt=?,endsAt=?,displayOrder=?,isActive=?,updatedAt=datetime('now') WHERE id=?").bind(...f, Number(mm[1])).run();
    return json({ ok: true });
  }
  if (mm && m === "DELETE") {
    await env.DB.prepare("DELETE FROM campaigns WHERE id=?").bind(Number(mm[1])).run();
    return json({ ok: true });
  }

  // Settings
  if (path === "/api/admin/settings" && m === "GET") {
    const rows = (await env.DB.prepare("SELECT key,value FROM settings").all()).results as { key: string; value: string }[];
    return json(Object.fromEntries(rows.map((r) => [r.key, r.value])));
  }
  if (path === "/api/admin/settings" && m === "PUT") {
    const b = await readJson(req);
    const stmts = SETTING_KEYS.filter((k) => k in b).map((k) =>
      env.DB.prepare("INSERT INTO settings (key,value,updatedAt) VALUES (?,?,datetime('now')) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updatedAt=excluded.updatedAt").bind(k, str(b[k], 1000, "")),
    );
    if (stmts.length) await env.DB.batch(stmts);
    return json({ ok: true });
  }

  // Image upload → KV
  if (path === "/api/admin/upload" && m === "POST") {
    const fd = await req.formData();
    const file = fd.get("file");
    if (!(file instanceof File)) return fail("Ficheiro em falta");
    if (!/^image\/(webp|jpeg|png)$/.test(file.type)) return fail("Formato de imagem não suportado");
    if (file.size > 5 * 1024 * 1024) return fail("Imagem demasiado grande (máx. 5 MB)");
    const key = `${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}.${file.type.split("/")[1]}`;
    await env.MEDIA.put(key, await file.arrayBuffer(), { metadata: { type: file.type } });
    return json({ url: `/media/${key}` }, 201);
  }

  return fail("Não encontrado", 404);
}

async function media(env: Env, key: string) {
  if (!/^[a-z0-9-]+\.(webp|jpeg|png)$/.test(key)) return new Response("Not found", { status: 404 });
  const { value, metadata } = await env.MEDIA.getWithMetadata<{ type: string }>(key, "arrayBuffer");
  if (!value) return new Response("Not found", { status: 404 });
  return new Response(value, {
    headers: { "Content-Type": metadata?.type || "image/webp", "Cache-Control": "public, max-age=31536000, immutable", ...SECURITY_HEADERS },
  });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(req.url);
    try {
      if (pathname === "/api/public" && req.method === "GET") return await publicApi(env);
      if (pathname.startsWith("/media/")) return await media(env, pathname.slice(7));
      if (pathname.startsWith("/api/auth/") || pathname.startsWith("/api/admin/")) {
        if (req.method !== "GET") {
          const origin = req.headers.get("Origin");
          if (origin !== new URL(req.url).origin) return fail("Origem não permitida", 403);
        }
        const a = await authApi(req, env, pathname);
        if (a) return a;
        const user = await currentUser(req, env);
        if (!user) return fail("Sessão terminada. Entre novamente.", 401);
        return await adminApi(req, env, pathname, user);
      }
      if (pathname.startsWith("/api/")) return fail("Não encontrado", 404);
      return env.ASSETS.fetch(req);
    } catch (e) {
      return fail((e as Error).message || "Erro interno", 500);
    }
  },
} satisfies ExportedHandler<Env>;
