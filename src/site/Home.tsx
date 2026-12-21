import { useEffect, useMemo, useState } from "preact/hooks";
import { api, CATEGORIES, formatDate, mergeSettings, type Campaign, type Settings, type Treatment } from "../lib/data";
import { Award, Check, Chevron, Clock, Coffee, Facebook, Heart, Instagram, Mail, MapPin, Menu, Message, Phone, Shield, Sparkles, Tag, X } from "../lib/icons";

const CDN = "https://d2xsxph8kpxj0f.cloudfront.net/310419663031841480/SwXcujxwaMRqCjb7PKWzKj";
const HERO_IMG = `${CDN}/hero_bg-DBhUF2hTcHthkvEuCttRp7.webp`;
const ABOUT_IMG = `${CDN}/facial_treatment-SgagpKGAkAqNHYjmKC5MWw.webp`;
const FORMSPREE = "https://formspree.io/f/mbdbeern";

type PublicData = { treatments: Treatment[]; campaigns: Campaign[]; settings: Settings };

const NAV = [
  { id: "about", label: "Sobre Nós" },
  { id: "campaigns", label: "Campanhas" },
  { id: "services", label: "Serviços" },
  { id: "why-us", label: "Diferenciais" },
  { id: "testimonials", label: "Testemunhos" },
  { id: "contact", label: "Contactos" },
];

export default function Home() {
  const [data, setData] = useState<PublicData | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [category, setCategory] = useState("all");

  useEffect(() => {
    api<PublicData>("/api/public").then(setData).catch(() => setData({ treatments: [], campaigns: [], settings: {} }));
  }, []);

  const s = useMemo(() => mergeSettings(data?.settings), [data]);
  const treatments = data?.treatments ?? [];
  const campaigns = data?.campaigns ?? [];
  const usedCategories = useMemo(() => CATEGORIES.filter((c) => treatments.some((t) => t.category === c.id)), [treatments]);
  const filtered = category === "all" ? treatments : treatments.filter((t) => t.category === category);
  const schedule = [s.schedule_weekdays, s.schedule_saturday, s.schedule_sunday].filter(Boolean).join(" | ");
  const nav = NAV.filter((n) => n.id !== "campaigns" || campaigns.length > 0);

  const go = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
    setMenuOpen(false);
  };
  const book = () => window.open(s.booking_url, "_blank", "noopener");

  return (
    <div class="min-h-screen flex flex-col bg-pearl">
      {/* HEADER */}
      <header class="sticky top-0 z-50 bg-pearl/90 backdrop-blur-md border-b border-sand/30">
        <div class="container flex items-center justify-between h-16 md:h-20">
          <button onClick={() => go("hero")} aria-label="Início">
            <img src="/logo.webp" alt="Core Beauty" class="h-11 md:h-14 w-auto object-contain" width={240} height={56} />
          </button>
          <nav class="hidden md:flex items-center gap-8">
            {nav.map((n) => (
              <button key={n.id} onClick={() => go(n.id)} class="text-sm font-medium hover:text-deep transition-colors">{n.label}</button>
            ))}
          </nav>
          <button onClick={book} class="hidden md:inline-flex btn-primary px-6 py-2.5">Marcar Avaliação</button>
          <button class="md:hidden p-3 -mr-3" onClick={() => setMenuOpen(!menuOpen)} aria-label="Menu" aria-expanded={menuOpen}>{menuOpen ? <X /> : <Menu />}</button>
        </div>
        {menuOpen && (
          <div class="md:hidden bg-pearl border-b border-sand/30 py-4 px-6 absolute top-16 left-0 w-full shadow-lg max-h-[calc(100dvh-4rem)] overflow-y-auto">
            <div class="flex flex-col gap-2">
              {nav.map((n) => (
                <button key={n.id} onClick={() => go(n.id)} class="text-left text-lg py-3 border-b border-sand/20">{n.label}</button>
              ))}
              <button onClick={book} class="btn-primary w-full mt-4 py-3">Marcar Avaliação</button>
            </div>
          </div>
        )}
      </header>

      {/* HERO */}
      <section id="hero" class="relative md:min-h-[85vh] flex items-center pt-8 pb-12 md:pt-10 md:pb-20 overflow-hidden">
        <div class="absolute inset-0">
          <img src={HERO_IMG} alt="" class="w-full h-full object-cover object-center" fetchpriority="high" />
          <div class="absolute inset-0 bg-gradient-to-r from-pearl/95 via-pearl/90 to-pearl/75 md:via-pearl/80 md:to-pearl/20" />
        </div>
        <div class="container relative z-10">
          <div class="space-y-6 md:space-y-8 max-w-2xl">
            <div class="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-sage/20 border border-sage/30 text-xs font-semibold tracking-wider uppercase">
              <Sparkles size={14} class="text-gold" /> Estética & Bem-Estar Premium
            </div>
            <div class="space-y-4">
              <h1 class="text-[2.6rem] md:text-7xl font-light tracking-tight leading-[1.1]">
                Beauty Meets <br /><span class="italic text-gold">Energy</span>
              </h1>
              <p class="text-lg md:text-2xl font-playfair italic text-charcoal/80">"A beleza começa no centro de quem somos."</p>
            </div>
            <p class="text-base md:text-lg text-charcoal/80 leading-relaxed">
              Descubra tratamentos personalizados que valorizam a sua beleza natural e promovem o seu bem-estar. Na Core Beauty, a transformação positiva acontece quando se sente bem por dentro e por fora.
            </p>
            <div class="flex flex-col sm:flex-row gap-3 md:gap-4">
              <button onClick={book} class="btn-primary text-base px-8 py-3.5 md:py-4">Marcar Avaliação</button>
              <button onClick={() => go("services")} class="btn-outline text-base px-8 py-3.5 md:py-4">Conhecer Serviços</button>
            </div>
          </div>
        </div>
      </section>

      {/* QUICK INFO */}
      <section class="border-y-2 border-sand py-5 md:py-8">
        <div class="container grid grid-cols-1 md:grid-cols-3 gap-3 md:gap-6">
          {[
            { icon: <Clock />, title: "Horário de Abertura", text: schedule, href: "" },
            { icon: <MapPin />, title: "Onde Estamos", text: `${s.address_street} — ${s.address_city.split(",")[0]}`, href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${s.address_street}, ${s.address_city}`)}` },
            { icon: <Phone />, title: "Contacto Direto", text: `${s.contact_phone} (chamada para rede móvel nacional)`, href: telHref(s.contact_phone) },
          ].map((i) => {
            const inner = (
              <>
                <div class="p-3 md:p-3.5 rounded-full bg-deep/10 text-deep shrink-0">{i.icon}</div>
                <div>
                  <h2 class="font-bold text-base md:text-lg text-deep">{i.title}</h2>
                  <p class="text-sm font-semibold mt-0.5 md:mt-1">{i.text}</p>
                </div>
              </>
            );
            return i.href
              ? <a href={i.href} target={i.href.startsWith("http") ? "_blank" : undefined} rel="noopener" class="flex items-center gap-4 card p-4 md:p-5 hover:border-deep transition-colors">{inner}</a>
              : <div class="flex items-center gap-4 card p-4 md:p-5">{inner}</div>;
          })}
        </div>
      </section>

      {/* ABOUT */}
      <section id="about" class="py-14 md:py-24 bg-white">
        <div class="container grid md:grid-cols-12 gap-8 md:gap-16 items-center">
          <div class="md:col-span-5">
            <div class="rounded-2xl overflow-hidden shadow-xl aspect-[4/3] md:aspect-[4/5]">
              <img src={ABOUT_IMG} alt="Tratamento facial na Core Beauty" class="w-full h-full object-cover" loading="lazy" />
            </div>
          </div>
          <div class="md:col-span-7 space-y-6 md:space-y-8">
            <div class="space-y-3">
              <span class="eyebrow">A Nossa Essência</span>
              <h2 class="text-3xl md:text-5xl font-light">Sobre a <span class="italic text-deep">Core Beauty</span></h2>
            </div>
            <div class="space-y-5 md:space-y-6 text-base md:text-lg leading-relaxed">
              <p>Na <strong class="text-deep">Core Beauty</strong>, unimos estética, bem-estar e sofisticação num espaço pensado exclusivamente para cuidar de si. Oferecemos tratamentos personalizados de rosto e corpo, com foco em resultados visíveis e uma experiência profundamente relaxante.</p>
              <p>Trabalhamos com tecnologia de ponta, produtos de elevada qualidade e um atendimento atencioso, num ambiente calmo e elegante — porque cada corpo é único, e cada pele tem a sua história.</p>
              <blockquote class="border-l-4 border-deep pl-4 py-2 font-playfair italic text-deep text-lg md:text-xl bg-sage/10 rounded-r-lg">"Permita-se sentir, cuidar e transformar. A sua beleza começa aqui."</blockquote>
            </div>
            <button onClick={() => go("services")} class="btn-primary px-8 py-3.5 md:py-4 w-full sm:w-auto">Explorar Tratamentos</button>
          </div>
        </div>
      </section>

      {/* CAMPAIGNS */}
      {campaigns.length > 0 && (
        <section id="campaigns" class="py-14 md:py-24 bg-deep text-white">
          <div class="container space-y-8 md:space-y-12">
            <div class="text-center max-w-3xl mx-auto space-y-4">
              <span class="eyebrow">Oportunidades</span>
              <h2 class="text-3xl md:text-5xl font-light">Campanhas <span class="italic text-gold">em Curso</span></h2>
            </div>
            <div class={`grid gap-5 md:gap-8 ${campaigns.length === 1 ? "max-w-3xl mx-auto" : "md:grid-cols-2"}`}>
              {campaigns.map((c) => (
                <article key={c.id} class="bg-white text-charcoal rounded-2xl overflow-hidden shadow-xl flex flex-col">
                  {c.imageUrl && <img src={c.imageUrl} alt={c.title} class="w-full h-44 md:h-56 object-cover" loading="lazy" />}
                  <div class="p-5 md:p-8 flex flex-col gap-3 md:gap-4 flex-1">
                    <div class="flex items-center gap-2 text-gold text-xs font-bold uppercase tracking-wider"><Tag size={14} /> Campanha{c.endsAt ? ` · até ${formatDate(c.endsAt)}` : ""}</div>
                    <h3 class="text-2xl font-bold text-deep">{c.title}</h3>
                    {c.subtitle && <p class="font-playfair italic text-lg text-gold">{c.subtitle}</p>}
                    {c.description && <p class="text-sm leading-relaxed whitespace-pre-line">{c.description}</p>}
                    <div class="mt-auto pt-2">
                      <a href={c.ctaUrl || s.booking_url} target="_blank" rel="noopener" class="btn-primary px-6 py-3 w-full sm:w-auto">{c.ctaLabel || "Aproveitar"}</a>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* SERVICES */}
      <section id="services" class="py-14 md:py-24">
        <div class="container space-y-8 md:space-y-12">
          <div class="text-center max-w-3xl mx-auto space-y-4">
            <span class="eyebrow">Menu de Tratamentos</span>
            <h2 class="text-3xl md:text-5xl font-light">Os Nossos <span class="italic text-deep">Serviços</span></h2>
            <p class="text-base md:text-lg text-charcoal/80">Tratamentos de estética facial, corporal e terapias de bem-estar focadas nas suas necessidades individuais.</p>
          </div>
          {usedCategories.length > 1 && (
            <div class="flex md:flex-wrap md:justify-center gap-2 md:gap-3 max-w-4xl mx-auto overflow-x-auto no-scrollbar -mx-6 px-6 md:mx-auto md:px-0 snap-x">
              {[{ id: "all", label: "Todos os Serviços" }, ...usedCategories].map((c) => (
                <button key={c.id} onClick={() => setCategory(c.id)} class={`shrink-0 snap-start px-5 py-2.5 rounded-full text-sm font-semibold whitespace-nowrap transition-all ${category === c.id ? "bg-deep text-white" : "bg-white text-deep border-2 border-sage/40 hover:bg-sage/20"}`}>{c.label}</button>
              ))}
            </div>
          )}
          <div class="grid md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-8">
            {filtered.map((t) => (
              <article key={t.id} class="card overflow-hidden flex flex-col group hover:border-deep hover:shadow-xl transition-all">
                {t.photoUrl && <div class="h-48 overflow-hidden"><img src={t.photoUrl} alt={t.name} class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" loading="lazy" /></div>}
                <div class="p-5 md:p-8 flex flex-col gap-3 md:gap-4 flex-1">
                  <div class="flex items-center gap-3 md:block md:space-y-4">
                    <div class="p-2.5 md:p-3 rounded-xl bg-deep/10 text-deep w-fit shrink-0"><Sparkles /></div>
                    <h3 class="text-lg md:text-xl font-bold text-deep leading-snug">{t.name}</h3>
                  </div>
                  {t.description && <p class="text-sm leading-relaxed">{t.description}</p>}
                  <div class="mt-auto pt-3 md:pt-4 border-t-2 border-sand/40 flex items-center justify-between gap-3">
                    <span class="text-sm font-bold tracking-wider text-gold uppercase bg-gold/10 px-2.5 py-1 rounded-md">{t.price}</span>
                    <button onClick={book} class="text-sm md:text-xs font-bold text-deep hover:text-gold flex items-center gap-1 min-h-11 px-3 -mr-3">Reservar <Chevron /></button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* WHY US */}
      <section id="why-us" class="py-14 md:py-24 bg-sand/30 border-y-2 border-sand/40">
        <div class="container space-y-8 md:space-y-12">
          <div class="text-center max-w-3xl mx-auto space-y-4">
            <span class="eyebrow">Os Nossos Valores</span>
            <h2 class="text-3xl md:text-5xl font-light">Porque Escolher a <span class="italic text-deep">Core Beauty</span></h2>
          </div>
          <div class="grid md:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-8">
            {[
              { icon: <Heart />, title: "Atendimento Personalizado", desc: "Cada cliente é único. Desenhamos tratamentos à medida para realçar a sua beleza natural." },
              { icon: <Award />, title: "Profissionais Certificadas", desc: "A nossa equipa conta com formação contínua nas mais modernas técnicas estéticas." },
              { icon: <Shield />, title: "Tecnologia Avançada", desc: "Equipamentos de última geração, com segurança, conforto e eficácia." },
              { icon: <Coffee />, title: "Ambiente Acolhedor", desc: "Um espaço boutique pensado para relaxar e recarregar energias." },
              { icon: <Sparkles size={26} />, title: "Resultados Naturais", desc: "O nosso foco é realçar a sua beleza autêntica e saudável." },
              { icon: <Check />, title: "Bem-Estar Integral", desc: "Estética e bem-estar caminham juntos na construção da autoestima." },
            ].map((i) => (
              <div class="card p-4 md:p-8 flex gap-4 md:block md:space-y-4 hover:border-deep transition-all">
                <div class="p-2.5 md:p-3 rounded-xl bg-deep/10 text-deep w-fit h-fit shrink-0">{i.icon}</div>
                <div class="space-y-1 md:space-y-4">
                  <h3 class="text-base md:text-xl font-bold text-deep">{i.title}</h3>
                  <p class="text-sm leading-relaxed">{i.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* TESTIMONIALS */}
      <section id="testimonials" class="py-14 md:py-24 bg-sand/20 border-t-2 border-sand/40">
        <div class="container space-y-8 md:space-y-12">
          <div class="text-center max-w-3xl mx-auto space-y-4">
            <span class="eyebrow">Opiniões de Clientes</span>
            <h2 class="text-3xl md:text-5xl font-light">Testemunhos de <span class="italic text-deep">Confiança</span></h2>
            <p class="text-base md:text-lg text-charcoal/80">A maior satisfação da nossa equipa é ver a felicidade e a autoconfiança renovada em cada pessoa que nos visita.</p>
          </div>
          <div class="flex md:grid md:grid-cols-3 gap-4 md:gap-8 overflow-x-auto no-scrollbar snap-x snap-mandatory -mx-6 px-6 md:mx-0 md:px-0 pb-2">
            {[
              { text: "O atendimento na Core Beauty é simplesmente excecional. As profissionais são muito atenciosas e o espaço é super acolhedor. Faço a extensão de pestanas e os tratamentos faciais e recomendo a 100%!", author: "Mariana Silva", role: "Cliente regular" },
              { text: "Uma clínica maravilhosa! Fiz um tratamento facial personalizado para as minhas manchas e os resultados foram surpreendentes. É o meu local de eleição para relaxar e cuidar de mim.", author: "Beatriz Santos", role: "Cliente de Estética Facial" },
              { text: "Excelente serviço de unhas e sobrancelhas. O profissionalismo, a simpatia e a higiene do espaço são impecáveis. Sentimo-nos verdadeiramente especiais desde que entramos até à saída.", author: "Carolina Costa", role: "Cliente de Unhas e Design" },
            ].map((t) => (
              <figure class="card p-6 md:p-8 flex flex-col justify-between shrink-0 w-[85%] sm:w-[60%] md:w-auto snap-center">
                <blockquote class="space-y-4">
                  <div class="text-gold tracking-widest" aria-label="5 estrelas">★★★★★</div>
                  <p class="text-sm md:text-base italic leading-relaxed">"{t.text}"</p>
                </blockquote>
                <figcaption class="pt-6 border-t-2 border-sand/30 mt-6 flex items-center gap-3">
                  <div class="w-10 h-10 rounded-full bg-deep/15 flex items-center justify-center text-xs font-bold text-deep">{t.author.charAt(0)}</div>
                  <div>
                    <p class="font-bold text-sm text-deep">{t.author}</p>
                    <p class="text-xs text-charcoal/70 font-semibold">{t.role}</p>
                  </div>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section class="py-14 md:py-24 bg-deep text-center">
        <div class="container max-w-3xl space-y-6 md:space-y-8">
          <h2 class="text-3xl md:text-6xl font-light text-white leading-tight">Está pronta para descobrir a <br class="hidden sm:inline" /> <span class="italic text-gold">sua melhor versão?</span></h2>
          <p class="text-base md:text-lg text-white/90 max-w-xl mx-auto">Marque a sua avaliação personalizada e comece hoje a sua jornada de beleza natural e bem-estar.</p>
          <button onClick={book} class="btn-gold text-base font-bold px-10 py-4 md:py-5 w-full sm:w-auto">Agendar Online</button>
        </div>
      </section>

      {/* CONTACT */}
      <section id="contact" class="py-14 md:py-24 bg-white">
        <div class="container grid lg:grid-cols-12 gap-10 lg:gap-16">
          <div class="lg:col-span-5 space-y-6 md:space-y-8">
            <div class="space-y-3">
              <span class="eyebrow">Fale Connosco</span>
              <h2 class="text-3xl md:text-4xl font-light">Estamos <span class="italic text-deep">Disponíveis</span></h2>
              <p class="text-charcoal/80">Tem dúvidas sobre algum tratamento ou quer marcar uma avaliação? Entre em contacto connosco.</p>
            </div>
            <ContactLine icon={<MapPin size={22} />} title="Morada" text={<>{s.address_street}<br />{s.address_city}</>} />
            <ContactLine icon={<Phone size={22} />} title="Telemóvel" text={<><a href={telHref(s.contact_phone)} class="hover:text-deep underline-offset-2 hover:underline">{s.contact_phone}</a><br /><span class="text-xs text-charcoal/70">(chamada para a rede móvel nacional)</span></>} />
            <ContactLine icon={<Mail />} title="E-mail" text={<a href={`mailto:${s.contact_email}`} class="hover:text-deep">{s.contact_email}</a>} />
            <div class="flex gap-3">
              {s.social_instagram && <Social href={s.social_instagram} label="Instagram"><Instagram /></Social>}
              {s.social_whatsapp && <Social href={s.social_whatsapp} label="WhatsApp"><Message /></Social>}
              {s.social_facebook && <Social href={s.social_facebook} label="Facebook"><Facebook /></Social>}
            </div>
          </div>
          <div class="lg:col-span-7 card p-5 md:p-10">
            <ContactForm />
          </div>
        </div>
      </section>

      {/* MAP */}
      <section class="h-[280px] md:h-[420px] border-t border-sand/30">
        <iframe
          src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3000.7412852033783!2d-8.623101423405086!3d41.22638897132103!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0xd246506307137a7%3A0x673966a3d90610f!2sR.%20Carlos%20Pires%20Felgueiras%2071%2C%20Maia!5e0!3m2!1spt-PT!2spt!4v1717163800000!5m2!1spt-PT!2spt"
          width="100%" height="100%" style={{ border: 0 }} loading="lazy" referrerpolicy="no-referrer-when-downgrade" title="Mapa — Core Beauty"
        />
      </section>

      <Footer s={s} go={go} nav={nav} />

      {/* Barra fixa no telemóvel: ligar e marcar sempre à mão */}
      <div class="md:hidden fixed bottom-0 inset-x-0 z-40 bg-pearl/95 backdrop-blur-md border-t border-sand/40 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] flex gap-3">
        <a href={telHref(s.contact_phone)} class="btn-outline flex-1 py-3 text-sm"><Phone size={18} /> Ligar</a>
        <button onClick={book} class="btn-primary flex-[2] py-3 text-sm">Marcar Avaliação</button>
      </div>
    </div>
  );
}

function telHref(phone: string) {
  const digits = (phone || "").replace(/[^\d+]/g, "");
  return digits ? `tel:${digits.startsWith("+") ? digits : `+351${digits}`}` : "#contact";
}

function ContactLine({ icon, title, text }: { icon: preact.ComponentChildren; title: string; text: preact.ComponentChildren }) {
  return (
    <div class="flex items-start gap-4">
      <div class="p-3 rounded-xl bg-pearl text-deep border-2 border-sage/40">{icon}</div>
      <div>
        <h3 class="font-bold text-deep">{title}</h3>
        <p class="text-sm mt-0.5 leading-relaxed">{text}</p>
      </div>
    </div>
  );
}

function Social({ href, label, children }: { href: string; label: string; children: preact.ComponentChildren }) {
  return <a href={href} target="_blank" rel="noopener" aria-label={label} title={label} class="p-3 rounded-full bg-pearl hover:bg-sage/20 border border-sand/40 transition-all">{children}</a>;
}

function ContactForm() {
  const [f, setF] = useState({ name: "", email: "", phone: "", message: "", consent: false });
  const [state, setState] = useState<"idle" | "sending" | "ok" | "error">("idle");
  const submit = async (e: Event) => {
    e.preventDefault();
    setState("sending");
    try {
      const r = await fetch(FORMSPREE, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ name: f.name, email: f.email, phone: f.phone, message: f.message, _subject: `Novo contacto do site — ${f.name}` }),
      });
      if (!r.ok) throw new Error();
      setState("ok");
      setF({ name: "", email: "", phone: "", message: "", consent: false });
    } catch {
      setState("error");
    }
  };
  const set = (k: keyof typeof f) => (e: Event) => setF({ ...f, [k]: (e.target as HTMLInputElement).value });
  return (
    <form onSubmit={submit} class="space-y-5 md:space-y-6">
      <h3 class="text-xl md:text-2xl font-bold text-deep">Envie-nos uma Mensagem</h3>
      <div class="grid md:grid-cols-2 gap-5 md:gap-6">
        <label class="space-y-2 block"><span class="label">Nome *</span><input required class="field" value={f.name} onInput={set("name")} autocomplete="name" /></label>
        <label class="space-y-2 block"><span class="label">E-mail *</span><input required type="email" class="field" value={f.email} onInput={set("email")} autocomplete="email" /></label>
      </div>
      <label class="space-y-2 block"><span class="label">Telemóvel (opcional)</span><input type="tel" class="field" value={f.phone} onInput={set("phone")} autocomplete="tel" /></label>
      <label class="space-y-2 block"><span class="label">Mensagem *</span><textarea required rows={4} class="field resize-none" value={f.message} onInput={set("message")} placeholder="Como podemos ajudar? Não inclua informação de saúde." /></label>
      <label class="flex items-start gap-3 text-sm">
        <input type="checkbox" required checked={f.consent} onChange={(e) => setF({ ...f, consent: (e.target as HTMLInputElement).checked })} class="mt-0.5 w-5 h-5 shrink-0 accent-deep" />
        <span>Li a <a href="/politica-de-privacidade" class="underline text-deep">Política de Privacidade</a> e aceito que os meus dados sejam usados para responder ao meu pedido.</span>
      </label>
      <button type="submit" disabled={state === "sending"} class="btn-primary w-full py-4 rounded-xl">{state === "sending" ? "A enviar..." : "Enviar Mensagem"}</button>
      {state === "ok" && <p class="text-sm font-semibold text-deep" role="status">Mensagem enviada. Entraremos em contacto brevemente.</p>}
      {state === "error" && <p class="text-sm font-semibold text-red-700" role="alert">Não foi possível enviar. Tente novamente ou contacte-nos por telefone.</p>}
    </form>
  );
}

export function Footer({ s, go, nav = NAV.filter((n) => n.id !== "campaigns") }: { s: Settings; go?: (id: string) => void; nav?: typeof NAV }) {
  return (
    <footer class="bg-[#3B3B3B] text-pearl/80 pt-10 pb-28 md:py-16">
      <div class="container grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-12">
        <div class="space-y-4">
          <p class="font-playfair text-xl font-semibold tracking-wider text-white">CORE<span class="text-gold">BEAUTY</span></p>
          <p class="text-xs text-pearl/60 leading-relaxed">Espaço boutique dedicado à sua beleza natural, autoestima e bem-estar na Maia.</p>
        </div>
        <div>
          <h4 class="text-white font-medium text-sm mb-4">Navegação</h4>
          <ul class="grid grid-cols-2 md:grid-cols-1 gap-x-4 md:space-y-2 text-sm md:text-xs">
            {go ? (
              nav.map((n) => <li key={n.id}><button onClick={() => go(n.id)} class="hover:text-sage py-1.5 md:py-0 text-left">{n.label}</button></li>)
            ) : (
              <li><a href="/" class="hover:text-sage">Página inicial</a></li>
            )}
          </ul>
        </div>
        <div class="space-y-3 text-xs">
          <h4 class="text-white font-medium text-sm mb-4">Informação Legal</h4>
          {s.legal_name && <p>{s.legal_name}{s.legal_nipc ? ` · NIPC ${s.legal_nipc}` : ""}</p>}
          <p>{s.address_street}, {s.address_city}</p>
          <p><a href="/politica-de-privacidade" class="underline hover:text-white">Política de Privacidade</a></p>
          <p><a href="https://www.livroreclamacoes.pt" target="_blank" rel="noopener" class="underline hover:text-white">Livro de Reclamações Eletrónico</a></p>
        </div>
      </div>
      <div class="container border-t border-pearl/10 mt-8 md:mt-12 pt-6 md:pt-8 text-xs text-pearl/40">© {new Date().getFullYear()} Core Beauty. Todos os direitos reservados.</div>
    </footer>
  );
}
