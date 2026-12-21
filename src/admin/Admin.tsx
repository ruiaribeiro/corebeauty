import { useEffect, useState } from "preact/hooks";
import { api, CATEGORIES, DEFAULT_SETTINGS, formatDate, SETTINGS_SCHEMA, type Campaign, type Settings, type Treatment } from "../lib/data";

type Tab = "treatments" | "campaigns" | "settings" | "users";
type Me = { email: string; role: "admin" | "editor" };

export default function Admin() {
  if (location.pathname.startsWith("/admin/convite")) return <AcceptInvite />;
  return <AdminApp />;
}

function AdminApp() {
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState("");
  const [needLogin, setNeedLogin] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [tab, setTab] = useState<Tab>(() => (location.hash.slice(1) as Tab) || "treatments");
  const [flash, setFlash] = useState("");

  useEffect(() => {
    document.title = "Backoffice — Core Beauty";
    api<Me>("/api/admin/me").then(setMe).catch((e) => (String(e.message).startsWith("Sessão") ? setNeedLogin(true) : setError(e.message)));
  }, []);
  useEffect(() => { location.hash = tab; }, [tab]);
  const notify = (m: string) => { setFlash(m); setTimeout(() => setFlash(""), 3500); };

  if (needLogin) return <Login />;
  if (error) return <div class="p-10 text-center space-y-4"><h1 class="text-2xl">Erro no backoffice</h1><p class="text-sm">{error}</p><a class="underline" href="/admin">Tentar novamente</a></div>;
  if (!me) return <p class="p-10 text-center">A carregar…</p>;

  return (
    <div class="min-h-screen bg-pearl">
      <header class="bg-white border-b border-sand/40">
        <div class="container flex flex-wrap items-center justify-between gap-4 py-4">
          <div class="flex items-center gap-4">
            <img src="/logo.webp" alt="" class="h-10" />
            <span class="font-playfair text-xl text-deep">Backoffice</span>
          </div>
          <div class="flex items-center gap-4 text-sm">
            <span class="text-charcoal/70">{me.email} · {me.role === "admin" ? "Administrador" : "Editor"}</span>
            <a href="/" target="_blank" class="underline">Ver site</a>
            <button onClick={() => setPwOpen(true)} class="underline">Alterar password</button>
            <button onClick={logout} class="btn-outline px-4 py-1.5 text-xs">Sair</button>
          </div>
        </div>
        <nav class="container flex gap-2 pb-3">
          {([["treatments", "Tratamentos"], ["campaigns", "Campanhas"], ["settings", "Definições do site"], ...(me.role === "admin" ? [["users", "Utilizadores"]] : [])] as [Tab, string][]).map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} class={`px-4 py-2 rounded-full text-sm font-semibold ${tab === k ? "bg-deep text-white" : "text-deep hover:bg-sage/20"}`}>{l}</button>
          ))}
        </nav>
      </header>
      {pwOpen && <ChangePassword onClose={() => setPwOpen(false)} notify={notify} />}
      {flash && <div class="fixed bottom-6 right-6 bg-deep text-white px-5 py-3 rounded-xl shadow-lg text-sm z-50" role="status">{flash}</div>}
      <main class="container py-8">
        {tab === "treatments" && <Treatments notify={notify} />}
        {tab === "campaigns" && <Campaigns notify={notify} />}
        {tab === "settings" && <SettingsPage notify={notify} />}
        {tab === "users" && me.role === "admin" && <Users me={me} notify={notify} />}
      </main>
    </div>
  );
}

/* ───────────── Image upload (resized in the browser to keep files small) ───────────── */

async function resizeToWebp(file: File, max = 1600): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Falha ao converter imagem"))), "image/webp", 0.85));
}

function ImageField({ value, onChange }: { value: string | null; onChange: (url: string | null) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const pick = async (e: Event) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    setBusy(true); setErr("");
    try {
      const blob = await resizeToWebp(file);
      const fd = new FormData();
      fd.append("file", blob, file.name.replace(/\.[^.]+$/, "") + ".webp");
      const r = await api<{ url: string }>("/api/admin/upload", { method: "POST", body: fd });
      onChange(r.url);
    } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  return (
    <div class="space-y-2">
      <span class="label">Imagem</span>
      {value && <img src={value} alt="" class="h-32 rounded-lg object-cover" />}
      <div class="flex items-center gap-3">
        <input type="file" accept="image/*" onChange={pick} disabled={busy} class="text-sm" />
        {value && <button type="button" class="text-xs underline text-red-700" onClick={() => onChange(null)}>Remover</button>}
      </div>
      {busy && <p class="text-xs">A enviar…</p>}
      {err && <p class="text-xs text-red-700">{err}</p>}
    </div>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label class="flex items-center gap-2 text-sm font-semibold">
      <input type="checkbox" checked={checked} onChange={(e) => onChange((e.target as HTMLInputElement).checked)} class="accent-deep w-4 h-4" /> {label}
    </label>
  );
}

function Modal({ title, children, onClose }: { title: string; children: preact.ComponentChildren; onClose: () => void }) {
  return (
    <div class="fixed inset-0 bg-black/40 z-40 flex items-start justify-center overflow-y-auto p-4" onClick={onClose}>
      <div class="bg-white rounded-2xl shadow-2xl w-full max-w-2xl my-8 p-8 space-y-5" onClick={(e) => e.stopPropagation()}>
        <h2 class="text-2xl text-deep">{title}</h2>
        {children}
      </div>
    </div>
  );
}

/* ───────────── Treatments ───────────── */

type TForm = Omit<Treatment, "id" | "isActive"> & { isActive: boolean };
const emptyT: TForm = { name: "", description: "", price: "Sob Consulta", category: "facial", photoUrl: null, displayOrder: 0, isActive: true };

function Treatments({ notify }: { notify: (m: string) => void }) {
  const [rows, setRows] = useState<Treatment[] | null>(null);
  const [edit, setEdit] = useState<{ id?: number; f: TForm } | null>(null);
  const load = () => api<Treatment[]>("/api/admin/treatments").then(setRows);
  useEffect(() => { load(); }, []);

  const save = async () => {
    if (!edit) return;
    const body = JSON.stringify(edit.f);
    if (edit.id) await api(`/api/admin/treatments/${edit.id}`, { method: "PUT", body });
    else await api("/api/admin/treatments", { method: "POST", body });
    setEdit(null); notify("Tratamento guardado"); load();
  };
  const del = async (t: Treatment) => {
    if (!confirm(`Eliminar "${t.name}"? Esta ação não pode ser desfeita.`)) return;
    await api(`/api/admin/treatments/${t.id}`, { method: "DELETE" });
    notify("Tratamento eliminado"); load();
  };
  const toggle = async (t: Treatment) => {
    await api(`/api/admin/treatments/${t.id}`, { method: "PUT", body: JSON.stringify({ ...t, isActive: !t.isActive }) });
    load();
  };

  return (
    <section class="space-y-6">
      <div class="flex items-center justify-between">
        <div>
          <h1 class="text-3xl text-deep">Tratamentos</h1>
          <p class="text-sm text-charcoal/70">Os tratamentos ativos aparecem no site, por categoria e pela ordem indicada.</p>
        </div>
        <button class="btn-primary px-5 py-2.5" onClick={() => setEdit({ f: { ...emptyT } })}>+ Novo tratamento</button>
      </div>
      {!rows ? <p>A carregar…</p> : (
        <div class="card overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="text-left text-xs uppercase text-deep border-b border-sand/40">
              <tr><th class="p-3">Ordem</th><th class="p-3">Nome</th><th class="p-3">Categoria</th><th class="p-3">Preço</th><th class="p-3">Visível</th><th class="p-3"></th></tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.id} class="border-b border-sand/20 last:border-0">
                  <td class="p-3">{t.displayOrder}</td>
                  <td class="p-3 font-semibold">{t.name}</td>
                  <td class="p-3">{CATEGORIES.find((c) => c.id === t.category)?.label ?? t.category}</td>
                  <td class="p-3">{t.price}</td>
                  <td class="p-3"><button onClick={() => toggle(t)} class={`text-xs font-bold px-2 py-1 rounded ${t.isActive ? "bg-sage/40 text-deep" : "bg-sand/40"}`}>{t.isActive ? "Sim" : "Não"}</button></td>
                  <td class="p-3 text-right whitespace-nowrap">
                    <button class="underline mr-4" onClick={() => setEdit({ id: t.id, f: { name: t.name, description: t.description ?? "", price: t.price, category: t.category, photoUrl: t.photoUrl, displayOrder: t.displayOrder, isActive: !!t.isActive } })}>Editar</button>
                    <button class="underline text-red-700" onClick={() => del(t)}>Eliminar</button>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={6} class="p-6 text-center text-charcoal/60">Ainda não há tratamentos.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {edit && (
        <Modal title={edit.id ? "Editar tratamento" : "Novo tratamento"} onClose={() => setEdit(null)}>
          <form class="space-y-4" onSubmit={(e) => { e.preventDefault(); save().catch((x) => alert(x.message)); }}>
            <label class="block space-y-1"><span class="label">Nome *</span><input required class="field" value={edit.f.name} onInput={(e) => setEdit({ ...edit, f: { ...edit.f, name: (e.target as HTMLInputElement).value } })} /></label>
            <label class="block space-y-1"><span class="label">Descrição</span><textarea rows={3} class="field" value={edit.f.description ?? ""} onInput={(e) => setEdit({ ...edit, f: { ...edit.f, description: (e.target as HTMLTextAreaElement).value } })} /></label>
            <div class="grid sm:grid-cols-3 gap-4">
              <label class="block space-y-1"><span class="label">Preço</span><input class="field" value={edit.f.price} onInput={(e) => setEdit({ ...edit, f: { ...edit.f, price: (e.target as HTMLInputElement).value } })} /></label>
              <label class="block space-y-1"><span class="label">Categoria</span>
                <select class="field" value={edit.f.category} onChange={(e) => setEdit({ ...edit, f: { ...edit.f, category: (e.target as HTMLSelectElement).value } })}>
                  {CATEGORIES.map((c) => <option value={c.id}>{c.label}</option>)}
                </select>
              </label>
              <label class="block space-y-1"><span class="label">Ordem</span><input type="number" class="field" value={edit.f.displayOrder} onInput={(e) => setEdit({ ...edit, f: { ...edit.f, displayOrder: Number((e.target as HTMLInputElement).value) || 0 } })} /></label>
            </div>
            <ImageField value={edit.f.photoUrl} onChange={(u) => setEdit({ ...edit, f: { ...edit.f, photoUrl: u } })} />
            <Toggle checked={edit.f.isActive} onChange={(v) => setEdit({ ...edit, f: { ...edit.f, isActive: v } })} label="Visível no site" />
            <div class="flex justify-end gap-3 pt-2">
              <button type="button" class="btn-outline px-5 py-2" onClick={() => setEdit(null)}>Cancelar</button>
              <button type="submit" class="btn-primary px-5 py-2">Guardar</button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}

/* ───────────── Campaigns ───────────── */

type CForm = Omit<Campaign, "id" | "isActive"> & { isActive: boolean };
const emptyC: CForm = { title: "", subtitle: "", description: "", imageUrl: null, ctaLabel: "Marcar agora", ctaUrl: "", startsAt: null, endsAt: null, displayOrder: 0, isActive: true };

function campaignStatus(c: Campaign) {
  const today = new Date().toISOString().slice(0, 10);
  if (!c.isActive) return { label: "Desativada", cls: "bg-sand/40" };
  if (c.startsAt && c.startsAt > today) return { label: `Agendada (${formatDate(c.startsAt)})`, cls: "bg-gold/20 text-charcoal" };
  if (c.endsAt && c.endsAt < today) return { label: "Terminada", cls: "bg-sand/40" };
  return { label: "No site", cls: "bg-sage/40 text-deep" };
}

function Campaigns({ notify }: { notify: (m: string) => void }) {
  const [rows, setRows] = useState<Campaign[] | null>(null);
  const [edit, setEdit] = useState<{ id?: number; f: CForm } | null>(null);
  const load = () => api<Campaign[]>("/api/admin/campaigns").then(setRows);
  useEffect(() => { load(); }, []);
  const upd = (p: Partial<CForm>) => edit && setEdit({ ...edit, f: { ...edit.f, ...p } });

  const save = async () => {
    if (!edit) return;
    const body = JSON.stringify(edit.f);
    if (edit.id) await api(`/api/admin/campaigns/${edit.id}`, { method: "PUT", body });
    else await api("/api/admin/campaigns", { method: "POST", body });
    setEdit(null); notify("Campanha guardada"); load();
  };
  const del = async (c: Campaign) => {
    if (!confirm(`Eliminar a campanha "${c.title}"? Esta ação não pode ser desfeita.`)) return;
    await api(`/api/admin/campaigns/${c.id}`, { method: "DELETE" });
    notify("Campanha eliminada"); load();
  };

  return (
    <section class="space-y-6">
      <div class="flex items-center justify-between">
        <div>
          <h1 class="text-3xl text-deep">Campanhas</h1>
          <p class="text-sm text-charcoal/70">Uma campanha aparece no site entre a data de início e a de fim (se as definires) e enquanto estiver ativa.</p>
        </div>
        <button class="btn-primary px-5 py-2.5" onClick={() => setEdit({ f: { ...emptyC } })}>+ Nova campanha</button>
      </div>
      {!rows ? <p>A carregar…</p> : (
        <div class="grid md:grid-cols-2 gap-6">
          {rows.map((c) => {
            const st = campaignStatus(c);
            return (
              <div key={c.id} class="card overflow-hidden">
                {c.imageUrl && <img src={c.imageUrl} alt="" class="w-full h-40 object-cover" />}
                <div class="p-5 space-y-2">
                  <span class={`text-xs font-bold px-2 py-1 rounded ${st.cls}`}>{st.label}</span>
                  <h2 class="text-xl font-bold text-deep">{c.title}</h2>
                  <p class="text-xs text-charcoal/70">{c.startsAt ? `De ${formatDate(c.startsAt)} ` : ""}{c.endsAt ? `até ${formatDate(c.endsAt)}` : c.startsAt ? "" : "Sem datas definidas"}</p>
                  <div class="flex gap-4 pt-2 text-sm">
                    <button class="underline" onClick={() => setEdit({ id: c.id, f: { title: c.title, subtitle: c.subtitle ?? "", description: c.description ?? "", imageUrl: c.imageUrl, ctaLabel: c.ctaLabel ?? "", ctaUrl: c.ctaUrl ?? "", startsAt: c.startsAt, endsAt: c.endsAt, displayOrder: c.displayOrder, isActive: !!c.isActive } })}>Editar</button>
                    <button class="underline text-red-700" onClick={() => del(c)}>Eliminar</button>
                  </div>
                </div>
              </div>
            );
          })}
          {rows.length === 0 && <p class="text-charcoal/60">Ainda não há campanhas. A secção "Campanhas" só aparece no site quando houver pelo menos uma ativa.</p>}
        </div>
      )}
      {edit && (
        <Modal title={edit.id ? "Editar campanha" : "Nova campanha"} onClose={() => setEdit(null)}>
          <form class="space-y-4" onSubmit={(e) => { e.preventDefault(); save().catch((x) => alert(x.message)); }}>
            <label class="block space-y-1"><span class="label">Título *</span><input required class="field" value={edit.f.title} onInput={(e) => upd({ title: (e.target as HTMLInputElement).value })} /></label>
            <label class="block space-y-1"><span class="label">Subtítulo (ex.: -20% em limpezas de pele)</span><input class="field" value={edit.f.subtitle ?? ""} onInput={(e) => upd({ subtitle: (e.target as HTMLInputElement).value })} /></label>
            <label class="block space-y-1"><span class="label">Descrição e condições</span><textarea rows={4} class="field" value={edit.f.description ?? ""} onInput={(e) => upd({ description: (e.target as HTMLTextAreaElement).value })} /></label>
            <div class="grid sm:grid-cols-2 gap-4">
              <label class="block space-y-1"><span class="label">Início</span><input type="date" class="field" value={edit.f.startsAt ?? ""} onInput={(e) => upd({ startsAt: (e.target as HTMLInputElement).value || null })} /></label>
              <label class="block space-y-1"><span class="label">Fim</span><input type="date" class="field" value={edit.f.endsAt ?? ""} onInput={(e) => upd({ endsAt: (e.target as HTMLInputElement).value || null })} /></label>
              <label class="block space-y-1"><span class="label">Texto do botão</span><input class="field" value={edit.f.ctaLabel ?? ""} onInput={(e) => upd({ ctaLabel: (e.target as HTMLInputElement).value })} /></label>
              <label class="block space-y-1"><span class="label">Link do botão (vazio = agendamento)</span><input type="url" class="field" value={edit.f.ctaUrl ?? ""} onInput={(e) => upd({ ctaUrl: (e.target as HTMLInputElement).value })} /></label>
              <label class="block space-y-1"><span class="label">Ordem</span><input type="number" class="field" value={edit.f.displayOrder} onInput={(e) => upd({ displayOrder: Number((e.target as HTMLInputElement).value) || 0 })} /></label>
            </div>
            <ImageField value={edit.f.imageUrl} onChange={(u) => upd({ imageUrl: u })} />
            <Toggle checked={edit.f.isActive} onChange={(v) => upd({ isActive: v })} label="Ativa" />
            <div class="flex justify-end gap-3 pt-2">
              <button type="button" class="btn-outline px-5 py-2" onClick={() => setEdit(null)}>Cancelar</button>
              <button type="submit" class="btn-primary px-5 py-2">Guardar</button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}

/* ───────────── Settings ───────────── */

function SettingsPage({ notify }: { notify: (m: string) => void }) {
  const [vals, setVals] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { api<Settings>("/api/admin/settings").then((s) => setVals({ ...DEFAULT_SETTINGS, ...s })); }, []);
  if (!vals) return <p>A carregar…</p>;
  const save = async (e: Event) => {
    e.preventDefault(); setSaving(true);
    try { await api("/api/admin/settings", { method: "PUT", body: JSON.stringify(vals) }); notify("Definições guardadas"); }
    catch (x) { alert((x as Error).message); } finally { setSaving(false); }
  };
  return (
    <form class="space-y-8 max-w-3xl" onSubmit={save}>
      <div>
        <h1 class="text-3xl text-deep">Definições do site</h1>
        <p class="text-sm text-charcoal/70">Morada, contactos, horário, redes sociais e informação legal mostrados no site.</p>
      </div>
      {SETTINGS_SCHEMA.map((g) => (
        <fieldset class="card p-6 space-y-4">
          <legend class="px-2 font-bold text-deep">{g.group}</legend>
          {g.fields.map((f) => (
            <label class="block space-y-1"><span class="label">{f.label}</span>
              <input class="field" value={vals[f.key] ?? ""} onInput={(e) => setVals({ ...vals, [f.key]: (e.target as HTMLInputElement).value })} />
            </label>
          ))}
        </fieldset>
      ))}
      <button type="submit" disabled={saving} class="btn-primary px-8 py-3">{saving ? "A guardar…" : "Guardar definições"}</button>
    </form>
  );
}

/* ───────────── Utilizadores ───────────── */

type AdminUserRow = { email: string; role: "admin" | "editor"; createdAt: string; createdBy: string | null; active: number; inviteExpiresAt: string | null; locked: number; lastLogin: string | null };
type LogRow = { at: string; email: string; ip: string; country: string | null; event: string };

function Users({ me, notify }: { me: Me; notify: (m: string) => void }) {
  const [rows, setRows] = useState<AdminUserRow[] | null>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"admin" | "editor">("editor");
  const [err, setErr] = useState("");
  const [invite, setInvite] = useState<{ email: string; url: string } | null>(null);
  const [log, setLog] = useState<LogRow[] | null>(null);
  const load = () => {
    api<AdminUserRow[]>("/api/admin/users").then(setRows).catch((e) => setErr(e.message));
    api<LogRow[]>("/api/admin/users/log").then(setLog).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  const add = async (e: Event) => {
    e.preventDefault(); setErr("");
    try {
      const r = await api<{ inviteUrl: string }>("/api/admin/users", { method: "POST", body: JSON.stringify({ email, role }) });
      setInvite({ email: email.trim().toLowerCase(), url: r.inviteUrl });
      setEmail(""); setRole("editor"); notify("Utilizador adicionado"); load();
    } catch (x) { setErr((x as Error).message); }
  };
  const changeRole = async (u: AdminUserRow, r: "admin" | "editor") => {
    try { await api(`/api/admin/users/${encodeURIComponent(u.email)}`, { method: "PUT", body: JSON.stringify({ role: r }), headers: { "Content-Type": "application/json" } }); notify("Perfil atualizado"); load(); }
    catch (x) { setErr((x as Error).message); }
  };
  const newLink = async (u: AdminUserRow) => {
    try { const r = await api<{ inviteUrl: string }>(`/api/admin/users/${encodeURIComponent(u.email)}/invite`, { method: "POST" }); setInvite({ email: u.email, url: r.inviteUrl }); load(); }
    catch (x) { setErr((x as Error).message); }
  };
  const unlock = async (u: AdminUserRow) => {
    try { await api(`/api/admin/users/${encodeURIComponent(u.email)}/unlock`, { method: "POST" }); notify("Utilizador desbloqueado"); load(); }
    catch (x) { setErr((x as Error).message); }
  };
  const remove = async (u: AdminUserRow) => {
    if (!confirm(`Remover o acesso de ${u.email}?`)) return;
    try { await api(`/api/admin/users/${encodeURIComponent(u.email)}`, { method: "DELETE" }); notify("Acesso removido"); load(); }
    catch (x) { setErr((x as Error).message); }
  };

  return (
    <div class="space-y-6 max-w-3xl">
      <div>
        <h2 class="font-playfair text-2xl text-deep">Utilizadores</h2>
        <p class="text-sm text-charcoal/70 mt-1">Ao adicionar um email, recebe um link de convite (válido 7 dias) para enviar à pessoa por WhatsApp ou email. Com esse link, ela define a sua password e passa a entrar em corebeauty.pt/admin. Se alguém se esquecer da password, use "Novo link". <b>Administrador</b> gere conteúdos e utilizadores; <b>Editor</b> gere tratamentos, campanhas e definições.</p>
      </div>
      <form onSubmit={add} class="card flex flex-wrap items-end gap-3">
        <label class="flex-1 min-w-[220px]"><span class="label">Email</span><input class="field" type="email" required value={email} onInput={(e) => setEmail((e.target as HTMLInputElement).value)} placeholder="nome@exemplo.pt" /></label>
        <label><span class="label">Perfil</span><select class="field" value={role} onChange={(e) => setRole((e.target as HTMLSelectElement).value as "admin" | "editor")}><option value="editor">Editor</option><option value="admin">Administrador</option></select></label>
        <button class="btn-primary" type="submit">Adicionar</button>
      </form>
      {err && <p class="text-sm text-red-700" role="alert">{err}</p>}
      {invite && (
        <div class="card border-2 border-gold/60 space-y-2" role="status">
          <p class="text-sm">Link de convite para <b>{invite.email}</b>. Envie-o à pessoa; só funciona uma vez e expira em 7 dias.</p>
          <div class="flex gap-2"><input class="field flex-1 text-xs" readOnly value={invite.url} onFocus={(e) => (e.target as HTMLInputElement).select()} />
            <button class="btn-primary text-xs" onClick={() => navigator.clipboard.writeText(invite.url).then(() => notify("Link copiado"))}>Copiar</button></div>
          <button class="text-xs underline" onClick={() => setInvite(null)}>Fechar</button>
        </div>
      )}
      {!rows ? <p>A carregar…</p> : (
        <div class="card p-0 overflow-hidden">
          <table class="w-full text-sm">
            <thead class="bg-sage/15 text-left"><tr><th class="p-3">Email</th><th class="p-3">Perfil</th><th class="p-3 hidden sm:table-cell">Estado</th><th class="p-3"></th></tr></thead>
            <tbody>
              {rows.map((u) => (
                <tr key={u.email} class="border-t border-sand/30">
                  <td class="p-3">{u.email}{u.email === me.email && <span class="text-charcoal/50"> (você)</span>}</td>
                  <td class="p-3">{u.email === me.email ? (u.role === "admin" ? "Administrador" : "Editor") : (
                    <select class="field py-1" value={u.role} onChange={(e) => changeRole(u, (e.target as HTMLSelectElement).value as "admin" | "editor")}><option value="editor">Editor</option><option value="admin">Administrador</option></select>
                  )}</td>
                  <td class="p-3 hidden sm:table-cell text-charcoal/60">{u.locked ? <span class="text-red-700 font-semibold">Bloqueado</span> : u.active ? "Ativo" : u.inviteExpiresAt ? "Convite pendente" : "Sem password"}
                    {u.lastLogin && <span class="block text-xs">Última entrada: {fmtDateTime(u.lastLogin)}</span>}</td>
                  <td class="p-3 text-right whitespace-nowrap space-x-3">{!!u.locked && <button class="underline text-deep font-semibold" onClick={() => unlock(u)}>Desbloquear</button>}{u.email !== me.email && <><button class="underline" onClick={() => newLink(u)}>Novo link</button><button class="text-red-700 underline" onClick={() => remove(u)}>Remover</button></>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div class="space-y-2">
        <h3 class="font-playfair text-xl text-deep">Histórico de acessos</h3>
        <p class="text-sm text-charcoal/70">Últimas 100 tentativas de entrada (guardadas 90 dias). Depois de 5 passwords erradas, o email fica bloqueado 15 minutos; depois de 10 no mesmo dia, fica bloqueado até um administrador desbloquear.</p>
        {!log ? <p class="text-sm">A carregar…</p> : log.length === 0 ? <p class="text-sm text-charcoal/60">Ainda sem registos.</p> : (
          <div class="card p-0 overflow-x-auto max-h-96">
            <table class="w-full text-xs">
              <thead class="bg-sage/15 text-left sticky top-0"><tr><th class="p-2">Data</th><th class="p-2">Email</th><th class="p-2">Resultado</th><th class="p-2">IP</th></tr></thead>
              <tbody>
                {log.map((l, i) => (
                  <tr key={i} class="border-t border-sand/30">
                    <td class="p-2 whitespace-nowrap">{fmtDateTime(l.at)}</td>
                    <td class="p-2">{l.email}</td>
                    <td class={`p-2 ${l.event === "entrou" || l.event.includes("password") && !l.event.includes("errada") ? "" : "text-red-700"}`}>{l.event}</td>
                    <td class="p-2 text-charcoal/60">{l.ip}{l.country ? ` (${l.country})` : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function fmtDateTime(utc: string) {
  const d = new Date(utc.replace(" ", "T") + "Z");
  return d.toLocaleString("pt-PT", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Lisbon" });
}

/* ───────────── Login, convite, password ───────────── */

async function logout() {
  try { await api("/api/auth/logout", { method: "POST" }); } catch {}
  location.href = "/admin";
}

function AuthShell({ title, children }: { title: string; children: preact.ComponentChildren }) {
  useEffect(() => { document.title = `${title} — Core Beauty`; }, [title]);
  return (
    <div class="min-h-screen bg-pearl flex items-center justify-center p-6">
      <div class="card w-full max-w-sm space-y-5">
        <div class="text-center space-y-3"><img src="/logo.webp" alt="Core Beauty" class="h-14 mx-auto" /><h1 class="font-playfair text-2xl text-deep">{title}</h1></div>
        {children}
      </div>
    </div>
  );
}

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: Event) => {
    e.preventDefault(); setErr(""); setBusy(true);
    try { await api("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }); location.reload(); }
    catch (x) { setErr((x as Error).message); setBusy(false); }
  };
  return (
    <AuthShell title="Backoffice">
      <form onSubmit={submit} class="space-y-4">
        <label class="block"><span class="label">Email</span><input class="field" type="email" autoComplete="username" required value={email} onInput={(e) => setEmail((e.target as HTMLInputElement).value)} /></label>
        <label class="block"><span class="label">Password</span><input class="field" type="password" autoComplete="current-password" required value={password} onInput={(e) => setPassword((e.target as HTMLInputElement).value)} /></label>
        {err && <p class="text-sm text-red-700" role="alert">{err}</p>}
        <button class="btn-primary w-full" disabled={busy}>{busy ? "A entrar…" : "Entrar"}</button>
        <p class="text-xs text-charcoal/60 text-center">Esqueceu-se da password? Peça um novo link a um administrador.</p>
      </form>
    </AuthShell>
  );
}

function AcceptInvite() {
  // Lido uma só vez: depois tiramos o código da barra de endereço.
  const [token] = useState(() => new URLSearchParams(location.search).get("t") || "");
  const [email, setEmail] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<{ email: string }>(`/api/auth/invite?t=${encodeURIComponent(token)}`).then((r) => setEmail(r.email)).catch((e) => setErr(e.message));
    history.replaceState(null, "", "/admin/convite"); // tira o código da barra de endereço
  }, []);
  const submit = async (e: Event) => {
    e.preventDefault(); setErr("");
    if (pw !== pw2) return setErr("As passwords não coincidem");
    setBusy(true);
    try { await api("/api/auth/invite", { method: "POST", body: JSON.stringify({ token, password: pw }) }); location.href = "/admin"; }
    catch (x) { setErr((x as Error).message); setBusy(false); }
  };
  return (
    <AuthShell title="Definir password">
      {!email && !err && <p class="text-center text-sm">A verificar o convite…</p>}
      {!email && err && <><p class="text-sm text-red-700 text-center" role="alert">{err}</p><a class="block text-center underline text-sm" href="/admin">Ir para o login</a></>}
      {email && (
        <form onSubmit={submit} class="space-y-4">
          <p class="text-sm text-center">Acesso ao backoffice para <b>{email}</b>.</p>
          <input type="email" value={email} autoComplete="username" readOnly hidden />
          <label class="block"><span class="label">Nova password (mín. 10 caracteres, letras e números ou símbolos)</span><input class="field" type="password" autoComplete="new-password" minLength={10} required value={pw} onInput={(e) => setPw((e.target as HTMLInputElement).value)} /></label>
          <label class="block"><span class="label">Repetir password</span><input class="field" type="password" autoComplete="new-password" minLength={10} required value={pw2} onInput={(e) => setPw2((e.target as HTMLInputElement).value)} /></label>
          {err && <p class="text-sm text-red-700" role="alert">{err}</p>}
          <button class="btn-primary w-full" disabled={busy}>{busy ? "A guardar…" : "Guardar e entrar"}</button>
        </form>
      )}
    </AuthShell>
  );
}

function ChangePassword({ onClose, notify }: { onClose: () => void; notify: (m: string) => void }) {
  const [cur, setCur] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState("");
  const submit = async (e: Event) => {
    e.preventDefault(); setErr("");
    if (pw !== pw2) return setErr("As passwords não coincidem");
    try { await api("/api/admin/password", { method: "POST", body: JSON.stringify({ current: cur, password: pw }) }); notify("Password alterada"); onClose(); }
    catch (x) { setErr((x as Error).message); }
  };
  return (
    <div class="fixed inset-0 bg-black/40 z-40 flex items-center justify-center p-4" onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} class="card bg-white w-full max-w-sm space-y-4">
        <h2 class="font-playfair text-xl text-deep">Alterar password</h2>
        <label class="block"><span class="label">Password atual</span><input class="field" type="password" autoComplete="current-password" required value={cur} onInput={(e) => setCur((e.target as HTMLInputElement).value)} /></label>
        <label class="block"><span class="label">Nova password (mín. 10 caracteres, letras e números ou símbolos)</span><input class="field" type="password" autoComplete="new-password" minLength={10} required value={pw} onInput={(e) => setPw((e.target as HTMLInputElement).value)} /></label>
        <label class="block"><span class="label">Repetir nova password</span><input class="field" type="password" autoComplete="new-password" minLength={10} required value={pw2} onInput={(e) => setPw2((e.target as HTMLInputElement).value)} /></label>
        {err && <p class="text-sm text-red-700" role="alert">{err}</p>}
        <div class="flex justify-end gap-2"><button type="button" class="btn-outline" onClick={onClose}>Cancelar</button><button class="btn-primary">Guardar</button></div>
      </form>
    </div>
  );
}
