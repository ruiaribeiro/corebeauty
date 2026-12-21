CREATE TABLE IF NOT EXISTS treatments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT,
  price TEXT NOT NULL DEFAULT 'Sob Consulta',
  category TEXT NOT NULL DEFAULT 'geral',
  photoUrl TEXT,
  displayOrder INTEGER NOT NULL DEFAULT 0,
  isActive INTEGER NOT NULL DEFAULT 1,
  createdAt TEXT NOT NULL DEFAULT (datetime('now')),
  updatedAt TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS campaigns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  subtitle TEXT,
  description TEXT,
  imageUrl TEXT,
  ctaLabel TEXT,
  ctaUrl TEXT,
  startsAt TEXT,
  endsAt TEXT,
  displayOrder INTEGER NOT NULL DEFAULT 0,
  isActive INTEGER NOT NULL DEFAULT 1,
  createdAt TEXT NOT NULL DEFAULT (datetime('now')),
  updatedAt TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT,
  updatedAt TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO treatments (name, description, price, category, displayOrder) VALUES
('Limpeza de Pele Profunda', 'Tratamento completo para desintoxicar, extrair impurezas e devolver a luminosidade natural à sua pele.', 'Sob Consulta', 'facial', 1),
('Microagulhamento & Peelings', 'Estimulação de colagénio e renovação celular profunda para tratar rugas, manchas e cicatrizes de acne.', 'Sob Consulta', 'facial', 2),
('Skinboosters & Radiofrequência', 'Hidratação profunda e efeito lifting imediato através de tecnologia de ponta e ativos premium.', 'Sob Consulta', 'facial', 3),
('Lipo Não Invasiva & Cavitação', 'Redução de gordura localizada e modelação corporal com tecnologia avançada de ultrassom.', 'Sob Consulta', 'body', 4),
('Radiofrequência Corporal', 'Combate à flacidez e celulite, promovendo a firmeza da pele e estimulando a elastina.', 'Sob Consulta', 'body', 5),
('Mesoterapia & Vacuoterapia', 'Tratamentos localizados para melhorar a circulação, reduzir a retenção de líquidos e celulite.', 'Sob Consulta', 'body', 6),
('Extensão de Pestanas (Clássico / Volume)', 'Técnicas diferenciadas para um olhar marcante, natural e sem esforço diário com rímel.', 'Sob Consulta', 'lashes', 7),
('Lash Lifting', 'Curvatura e nutrição das suas pestanas naturais, realçando o olhar de forma elegante e duradoura.', 'Sob Consulta', 'lashes', 8),
('Design de Sobrancelhas & Threading', 'Depilação com linha facial e desenho preciso para harmonizar e emoldurar o seu rosto.', 'Sob Consulta', 'brows', 9),
('Brow Lamination', 'Alinhamento e preenchimento visual das sobrancelhas para um efeito moderno, cheio e sofisticado.', 'Sob Consulta', 'brows', 10),
('Mãos e Pés (Unhas de Gel / Gelinho)', 'Nail design personalizado em gel ou verniz gel, pedicure estética e spa, e tratamentos de hidratação profunda.', 'Sob Consulta', 'nails', 11),
('Extensão de Unhas', 'Alongamento sofisticado com técnicas modernas que preservam a saúde das suas unhas naturais.', 'Sob Consulta', 'nails', 12),
('Massagens & Rituais Corporais', 'Massagem relaxante, drenagem linfática, massagem modeladora ou terapêutica com aromaterapia.', 'Sob Consulta', 'massage', 13),
('Pressoterapia', 'Desintoxicação corporal que estimula a drenagem linfática, reduzindo o cansaço e o inchaço das pernas.', 'Sob Consulta', 'massage', 14);

INSERT INTO settings (key, value) VALUES
('address_street', 'Rua Carlos Pires Felgueiras, nº 71, Loja 3'),
('address_city', '4470-157 Maia, Portugal'),
('contact_phone', '910 996 656'),
('contact_email', 'corebeautymaia@gmail.com'),
('schedule_weekdays', 'Seg a Sex: 10h - 19h'),
('schedule_saturday', 'Sáb: 9h - 18h'),
('schedule_sunday', ''),
('social_instagram', 'https://www.instagram.com/corebeautymaia/'),
('social_whatsapp', 'https://wa.me/351910996656'),
('social_facebook', ''),
('social_tiktok', ''),
('booking_url', 'https://zappysoftware.com/m/corebeauty#find'),
('legal_name', ''),
('legal_nipc', '');
CREATE TABLE IF NOT EXISTS admin_users (
  email TEXT PRIMARY KEY,
  role TEXT NOT NULL DEFAULT 'editor' CHECK (role IN ('admin','editor')),
  createdAt TEXT NOT NULL DEFAULT (datetime('now')),
  createdBy TEXT,
  passwordHash TEXT,
  inviteTokenHash TEXT,
  inviteExpiresAt TEXT
);
INSERT OR IGNORE INTO admin_users (email, role, createdBy) VALUES ('ruiribeiro@liberal.pt', 'admin', 'setup');
CREATE TABLE IF NOT EXISTS admin_sessions (
  tokenHash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  createdAt TEXT NOT NULL DEFAULT (datetime('now')),
  expiresAt TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_email ON admin_sessions(email);
CREATE TABLE IF NOT EXISTS login_failures (
  key TEXT NOT NULL,
  at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_failures_key ON login_failures(key, at);
CREATE TABLE IF NOT EXISTS access_log (
  at TEXT NOT NULL DEFAULT (datetime('now')),
  email TEXT,
  ip TEXT,
  country TEXT,
  event TEXT NOT NULL,
  userAgent TEXT
);
CREATE INDEX IF NOT EXISTS idx_access_log_at ON access_log(at);
CREATE INDEX IF NOT EXISTS idx_access_log_email ON access_log(email, event);
