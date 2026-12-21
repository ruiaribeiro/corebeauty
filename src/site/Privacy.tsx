import { useEffect, useState } from "preact/hooks";
import { api, mergeSettings, type Settings } from "../lib/data";
import { Footer } from "./Home";

export default function Privacy() {
  const [s, setS] = useState<Settings>(mergeSettings(undefined));
  useEffect(() => {
    document.title = "Política de Privacidade — Core Beauty";
    api<{ settings: Settings }>("/api/public").then((d) => setS(mergeSettings(d.settings))).catch(() => {});
  }, []);
  const who = s.legal_name ? `${s.legal_name}${s.legal_nipc ? `, NIPC ${s.legal_nipc}` : ""}` : "a entidade que explora a marca Core Beauty";

  return (
    <div class="min-h-screen flex flex-col">
      <header class="border-b border-sand/30 bg-pearl">
        <div class="container h-20 flex items-center justify-between">
          <a href="/"><img src="/logo.webp" alt="Core Beauty" class="h-12 w-auto" /></a>
          <a href="/" class="text-sm font-semibold text-deep hover:underline">Voltar ao site</a>
        </div>
      </header>
      <main class="container max-w-3xl py-16 space-y-6 leading-relaxed flex-1">
        <h1 class="text-4xl font-light">Política de <span class="italic text-deep">Privacidade</span></h1>
        <p class="text-sm text-charcoal/70">Esta política explica como são tratados os dados pessoais enviados através deste site.</p>

        <h2 class="text-xl font-bold text-deep pt-4">1. Responsável pelo tratamento</h2>
        <p>O responsável pelo tratamento é {who}, com sede em {s.address_street}, {s.address_city}. Para questões de privacidade ou para exercer os seus direitos, contacte {s.contact_email}.</p>

        <h2 class="text-xl font-bold text-deep pt-4">2. Dados recolhidos e finalidade</h2>
        <p>Através do formulário de contacto recolhemos o nome, o e-mail, o telemóvel (opcional) e a mensagem, apenas para responder ao seu pedido e, se o solicitar, preparar uma marcação ou proposta. Pedimos que não inclua informação de saúde na mensagem.</p>

        <h2 class="text-xl font-bold text-deep pt-4">3. Fundamento jurídico</h2>
        <p>O tratamento assenta no seu consentimento, dado através da caixa de aceitação do formulário, e em diligências pré-contratuais a seu pedido.</p>

        <h2 class="text-xl font-bold text-deep pt-4">4. Destinatários</h2>
        <p>As mensagens são recebidas através do serviço Formspree, que pode tratar dados fora da União Europeia ao abrigo dos mecanismos legais aplicáveis. As marcações online são feitas na plataforma Zappy, que tem a sua própria política de privacidade. O site é alojado na Cloudflare.</p>

        <h2 class="text-xl font-bold text-deep pt-4">5. Conservação</h2>
        <p>Os dados de um pedido de contacto são conservados pelo tempo necessário para lhe responder e, não havendo relação posterior, por um máximo de 12 meses.</p>

        <h2 class="text-xl font-bold text-deep pt-4">6. Os seus direitos</h2>
        <p>Pode pedir acesso, retificação, apagamento, limitação ou oposição ao tratamento, e a portabilidade dos seus dados, bem como retirar o consentimento a qualquer momento, escrevendo para {s.contact_email}. Pode também apresentar reclamação à Comissão Nacional de Proteção de Dados (CNPD).</p>

        <h2 class="text-xl font-bold text-deep pt-4">7. Cookies</h2>
        <p>Este site não utiliza cookies de publicidade nem de rastreamento.</p>
      </main>
      <Footer s={s} />
    </div>
  );
}
