/// <reference types="@cloudflare/workers-types" />

interface Env {
  DB: D1Database;
  MEDIA: KVNamespace;
  ASSETS: Fetcher;
  ACCESS_TEAM_DOMAIN: string; // e.g. https://iniciativa.cloudflareaccess.com
  ACCESS_AUD: string; // Access application AUD tag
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

const SETTING_KEYS = [
  "address_street", "address_city", "contact_phone", "contact_email",
  "schedule_weekdays", "schedule_saturday", "schedule_sunday",
  "social_instagram", "social_whatsapp", "social_facebook", "social_tiktok",
  "booking_url", "legal_name", "legal_nipc",
];

/* ───────────── Cloudflare Access JWT verification ───────────── */

let jwksCache: { at: number; keys: JsonWebKey[] } | null = null;

function b64urlToBytes(s: string): Uint8Array {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  const pad = s.length % 4 ? 4 - (s.length % 4) : 0;
  const bin = atob(s + "=".repeat(pad));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function verifyAccess(req: Request, env: Env): Promise<{ email: string } | null> {
  const token = req.headers.get("Cf-Access-Jwt-Assertion");
  if (!token || !env.ACCESS_AUD || !env.ACCESS_TEAM_DOMAIN) return null;
  const [h, p, sig] = token.split(".");
  if (!h || !p || !sig) return null;
  const header = JSON.parse(new TextDecoder().decode(b64urlToBytes(h)));
  const payload = JSON.parse(new TextDecoder().decode(b64urlToBytes(p)));

  if (!jwksCache || Date.now() - jwksCache.at > 3600_000) {
    const r = await fetch(`${env.ACCESS_TEAM_DOMAIN}/cdn-cgi/access/certs`);
    if (!r.ok) return null;
    jwksCache = { at: Date.now(), keys: ((await r.json()) as { keys: JsonWebKey[] }).keys };
  }
  const jwk = jwksCache.keys.find((k) => (k as JsonWebKey & { kid?: string }).kid === header.kid);
  if (!jwk || header.alg !== "RS256") return null;
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlToBytes(sig) as BufferSource, new TextEncoder().encode(`${h}.${p}`));
  if (!ok) return null;

  const now = Math.floor(Date.now() / 1000);
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!aud.includes(env.ACCESS_AUD)) return null;
  if (payload.iss !== env.ACCESS_TEAM_DOMAIN) return null;
  if (typeof payload.exp !== "number" || payload.exp < now) return null;
  if (typeof payload.nbf === "number" && payload.nbf > now + 60) return null;
  return { email: String(payload.email || "") };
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

type AdminUser = { email: string; role: "admin" | "editor" };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function usersApi(req: Request, env: Env, path: string, user: AdminUser): Promise<Response | null> {
  if (!path.startsWith("/api/admin/users")) return null;
  if (user.role !== "admin") return fail("Só administradores podem gerir utilizadores", 403);
  const m = req.method;
  if (path === "/api/admin/users" && m === "GET")
    return json((await env.DB.prepare("SELECT email,role,createdAt,createdBy FROM admin_users ORDER BY role, email").all()).results);
  if (path === "/api/admin/users" && m === "POST") {
    const b = await readJson(req);
    const email = String(b.email || "").trim().toLowerCase();
    const role = b.role === "admin" ? "admin" : "editor";
    if (!EMAIL_RE.test(email) || email.length > 254) return fail("Email inválido");
    await env.DB.prepare("INSERT INTO admin_users (email,role,createdBy) VALUES (?,?,?) ON CONFLICT(email) DO UPDATE SET role=excluded.role").bind(email, role, user.email).run();
    return json({ ok: true }, 201);
  }
  const mm = path.match(/^\/api\/admin\/users\/(.+)$/);
  if (mm && (m === "DELETE" || m === "PUT")) {
    const email = decodeURIComponent(mm[1]).toLowerCase();
    if (email === user.email) return fail("Não pode alterar ou remover o seu próprio acesso");
    if (m === "PUT") {
      const b = await readJson(req);
      await env.DB.prepare("UPDATE admin_users SET role=? WHERE email=?").bind(b.role === "admin" ? "admin" : "editor", email).run();
    } else {
      await env.DB.prepare("DELETE FROM admin_users WHERE email=?").bind(email).run();
    }
    return json({ ok: true });
  }
  return fail("Não encontrado", 404);
}

async function adminApi(req: Request, env: Env, path: string, user: AdminUser): Promise<Response> {
  const m = req.method;
  if (path === "/api/admin/me") return json(user);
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
      if (pathname.startsWith("/api/admin/")) {
        const user = await verifyAccess(req, env);
        if (!user) return fail("Sessão inválida. Entre novamente em /admin.", 401);
        if (req.method !== "GET") {
          const origin = req.headers.get("Origin");
          if (origin && origin !== new URL(req.url).origin) return fail("Origem não permitida", 403);
        }
        const email = user.email.trim().toLowerCase();
        const row = email ? await env.DB.prepare("SELECT role FROM admin_users WHERE email=?").bind(email).first<{ role: string }>() : null;
        if (!row) return json({ error: "Este email não tem acesso ao backoffice.", email, notAuthorized: true }, 403);
        return await adminApi(req, env, pathname, { email, role: row.role === "admin" ? "admin" : "editor" });
      }
      if (pathname.startsWith("/api/")) return fail("Não encontrado", 404);
      return env.ASSETS.fetch(req);
    } catch (e) {
      return fail((e as Error).message || "Erro interno", 500);
    }
  },
} satisfies ExportedHandler<Env>;
