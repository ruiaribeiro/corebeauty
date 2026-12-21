export type Treatment = {
  id: number;
  name: string;
  description: string | null;
  price: string;
  category: string;
  photoUrl: string | null;
  displayOrder: number;
  isActive: number | boolean;
};

export type Campaign = {
  id: number;
  title: string;
  subtitle: string | null;
  description: string | null;
  imageUrl: string | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
  startsAt: string | null;
  endsAt: string | null;
  displayOrder: number;
  isActive: number | boolean;
};

export type Settings = Record<string, string>;

export const CATEGORIES = [
  { id: "facial", label: "Estética Facial" },
  { id: "body", label: "Estética Corporal" },
  { id: "lashes", label: "Pestanas" },
  { id: "brows", label: "Sobrancelhas" },
  { id: "nails", label: "Unhas" },
  { id: "massage", label: "Massagens & Bem-Estar" },
  { id: "geral", label: "Geral" },
];

export const DEFAULT_SETTINGS: Settings = {
  address_street: "Rua Carlos Pires Felgueiras, nº 71, Loja 3",
  address_city: "4470-157 Maia, Portugal",
  contact_phone: "910 996 656",
  contact_email: "corebeautymaia@gmail.com",
  schedule_weekdays: "Seg a Sex: 10h - 19h",
  schedule_saturday: "Sáb: 9h - 18h",
  schedule_sunday: "",
  social_instagram: "https://www.instagram.com/corebeautymaia/",
  social_whatsapp: "https://wa.me/351910996656",
  social_facebook: "",
  social_tiktok: "",
  booking_url: "https://zappysoftware.com/m/corebeauty#find",
  legal_name: "",
  legal_nipc: "",
};

export const SETTINGS_SCHEMA = [
  {
    group: "Localização",
    fields: [
      { key: "address_street", label: "Rua / Morada" },
      { key: "address_city", label: "Código Postal e Cidade" },
    ],
  },
  {
    group: "Contactos",
    fields: [
      { key: "contact_phone", label: "Telemóvel" },
      { key: "contact_email", label: "E-mail" },
    ],
  },
  {
    group: "Horário",
    fields: [
      { key: "schedule_weekdays", label: "Segunda a Sexta" },
      { key: "schedule_saturday", label: "Sábado" },
      { key: "schedule_sunday", label: "Domingo (vazio = não mostrar)" },
    ],
  },
  {
    group: "Redes Sociais",
    fields: [
      { key: "social_instagram", label: "Instagram (URL)" },
      { key: "social_whatsapp", label: "WhatsApp (URL, ex.: https://wa.me/351910996656)" },
      { key: "social_facebook", label: "Facebook (URL)" },
      { key: "social_tiktok", label: "TikTok (URL)" },
    ],
  },
  {
    group: "Agendamento",
    fields: [{ key: "booking_url", label: "URL de agendamento (Zappy ou outro)" }],
  },
  {
    group: "Informação legal (rodapé e política de privacidade)",
    fields: [
      { key: "legal_name", label: "Denominação social (ex.: Core Beauty, Lda)" },
      { key: "legal_nipc", label: "NIPC" },
    ],
  },
];

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    credentials: "same-origin",
    headers: init?.body instanceof FormData ? init?.headers : { "Content-Type": "application/json", ...(init?.headers || {}) },
  });
  if (!res.ok) {
    let msg = `Erro ${res.status}`;
    try {
      const j = (await res.json()) as { error?: string };
      if (j.error) msg = j.error;
    } catch {}
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

export function mergeSettings(rows: Settings | undefined): Settings {
  const out: Settings = { ...DEFAULT_SETTINGS };
  if (rows) for (const [k, v] of Object.entries(rows)) if (v !== null && v !== undefined) out[k] = v;
  return out;
}

export function formatDate(d: string | null) {
  if (!d) return "";
  const [y, m, day] = d.slice(0, 10).split("-");
  return `${day}/${m}/${y}`;
}
