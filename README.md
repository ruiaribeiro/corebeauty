# Core Beauty — corebeauty.pt

Site público e backoffice (tratamentos, campanhas, definições) da Core Beauty, alojados no Cloudflare Workers.

- `src/` — site e backoffice (Preact + Tailwind, Vite)
- `worker/index.ts` — API (`/api/public`, `/api/admin/*`) e imagens (`/media/*`)
- `schema.sql` — estrutura e dados iniciais da base de dados D1 `corebeauty`
- `wrangler.jsonc` — configuração do Worker (D1, KV, Access, domínios)

Cada commit no ramo `main` é publicado automaticamente pelo Cloudflare Workers Builds.

O backoffice (`/admin`) está protegido pelo Cloudflare Access; a API valida o token do Access em cada pedido.
