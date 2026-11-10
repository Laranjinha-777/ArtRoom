import { CONTACT_EMAIL, PRIVACY_UPDATED, TERMS_UPDATED } from '../lib/site.js'
import AppShell, { Panel } from './AppShell.jsx'

// Textos aprovados pelo dono do site em 07/11/2026. Mudar o conteúdo pede
// aprovação de novo.

const Contact = () => <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>

export function AboutPage() {
  return (
    <AppShell title="Sobre o ArtRoom">
      <Panel>
        <div className="prose">
          <p>
            O ArtRoom é uma galeria de arte em forma de TV antiga. Cada sala publicada vira um canal: uma imagem de
            quarto criada a partir do nosso modelo oficial, acompanhada de uma música escolhida pelo artista.
          </p>
          <p>
            Quem visita troca de canal, curte as salas favoritas e compartilha o link de cada uma. As salas mais
            curtidas da semana e do mês aparecem em <a href="/destaques">Destaques</a>.
          </p>
          <p>
            Qualquer pessoa pode criar uma conta, montar a própria sala e colocá-la no ar, seguindo as regras de
            publicação.
          </p>
          <p>
            Contato: <Contact />
          </p>
        </div>
      </Panel>
    </AppShell>
  )
}

// Texto aprovado pelo dono do site em 10/11/2026.
export function TermsPage() {
  return (
    <AppShell title="Termos de Uso" subtitle={`Última atualização: ${TERMS_UPDATED}`}>
      <Panel>
        <div className="prose">
          <h2>1. O que é o ArtRoom</h2>
          <p>
            O ArtRoom (artroom.com.br) é uma galeria de arte online em forma de TV antiga. Ao usar o site, você concorda
            com estes termos.
          </p>

          <h2>2. Sua conta</h2>
          <p>
            É preciso ter pelo menos 13 anos para criar uma conta, e menores de 18 anos precisam da autorização de um
            responsável. Você responde pelo que for feito na sua conta e deve manter sua senha em segredo.
          </p>

          <h2>3. O que você publica</h2>
          <p>
            Cada sala tem uma imagem feita a partir do modelo oficial do quarto e um link de música do YouTube ou do
            SoundCloud. Cada conta pode criar até 20 salas por dia.
          </p>

          <h2>4. O que não é permitido</h2>
          <p>
            Nudez ou conteúdo explícito; conteúdo ofensivo de forma gratuita, sem intenção artística; discurso de ódio;
            arte copiada de outra pessoa sem autorização; spam ou propaganda; e qualquer conteúdo ilegal.
          </p>

          <h2>5. Direitos sobre as obras</h2>
          <p>
            A arte continua sendo sua. Ao publicar, você declara que tem o direito de usá-la e autoriza o ArtRoom a
            exibi-la no site e nas miniaturas de links compartilhados, enquanto a sala estiver publicada.
          </p>

          <h2>6. Denúncias e moderação</h2>
          <p>
            Qualquer conta pode denunciar uma sala. A administração pode remover salas e suspender ou banir contas que
            descumpram estes termos ou as regras de publicação.
          </p>

          <h2>7. Doações</h2>
          <p>
            As doações são voluntárias, feitas pelo Ko-fi, e seguem as regras dele, inclusive para reembolsos. Elas podem
            render medalhas e cores no site. Esses benefícios podem mudar, e os que dependem de assinatura terminam
            quando ela acaba.
          </p>

          <h2>8. Anúncios e outros serviços</h2>
          <p>
            O site exibe anúncios do Google AdSense e usa serviços de terceiros, como YouTube, SoundCloud e Ko-fi, cada um
            com suas próprias regras.
          </p>

          <h2>9. Funcionamento do site</h2>
          <p>
            Fazemos o possível para manter o ArtRoom no ar, mas ele pode ficar indisponível ou mudar, e não garantimos que
            funcione sem interrupções. Guarde uma cópia das suas obras.
          </p>

          <h2>10. Excluir a conta</h2>
          <p>
            Você pode pedir a exclusão da sua conta pelo e-mail de contato. O que acontece com os seus dados está na{' '}
            <a href="/privacidade">Política de Privacidade</a>.
          </p>

          <h2>11. Mudanças e contato</h2>
          <p>
            Se estes termos mudarem, a data no topo será atualizada. Eles seguem as leis do Brasil. Dúvidas: <Contact />.
          </p>
        </div>
      </Panel>
    </AppShell>
  )
}

export function PrivacyPage() {
  return (
    <AppShell title="Política de Privacidade" subtitle={`Última atualização: ${PRIVACY_UPDATED}`}>
      <Panel>
        <div className="prose">
          <h2>1. Quem somos</h2>
          <p>
            O ArtRoom (artroom.com.br) é uma galeria de arte online. Esta política explica quais dados coletamos e como
            usamos. Dúvidas: <Contact />.
          </p>

          <h2>2. Dados que coletamos</h2>
          <ul>
            <li>
              <strong>Conta:</strong> e-mail, senha (guardada de forma protegida, sem que possamos lê-la), nome de
              usuário e, se você informar, Instagram, Pinterest e foto de perfil.
            </li>
            <li>
              <strong>Conteúdo publicado:</strong> as imagens das salas, títulos, descrições e os links das músicas.
            </li>
            <li>
              <strong>Curtidas:</strong> quais salas você curtiu.
            </li>
            <li>
              <strong>Doações:</strong> nome informado no Ko-fi, valor, moeda, data, mensagem e a conta ligada à doação.
              Não guardamos o e-mail de quem doa.
            </li>
            <li>
              <strong>Denúncias:</strong> a conta que denunciou, a sala, o motivo e a data. Só a administração vê.
            </li>
            <li>
              <strong>Dados técnicos:</strong> endereço IP, navegador e horários de acesso, registrados
              automaticamente pelos serviços que hospedam o site.
            </li>
          </ul>

          <h2>3. Para que usamos</h2>
          <p>
            Para criar e manter sua conta, exibir suas salas na TV e no seu perfil, montar os Destaques, proteger o site
            contra abusos e exibir anúncios. Para dar as medalhas e cores de quem apoia o site.
          </p>

          <h2>4. O que fica público</h2>
          <p>
            Seu nome de usuário, foto, tags, redes sociais informadas e salas publicadas podem ser vistos por qualquer
            pessoa. Seu e-mail não aparece no site e só é visto pela administração.
          </p>

          <h2>5. Cookies e armazenamento no navegador</h2>
          <p>
            Usamos o armazenamento do navegador para manter você conectado e lembrar quais salas você já viu. Serviços
            de terceiros também podem usar cookies, como descrito abaixo.
          </p>

          <h2>6. Anúncios (Google AdSense)</h2>
          <p>
            Exibimos anúncios do Google AdSense. O Google e seus parceiros usam cookies para mostrar anúncios com base
            nas suas visitas a este e a outros sites. Você pode desativar os anúncios personalizados em{' '}
            <a href="https://adssettings.google.com" target="_blank" rel="noreferrer">adssettings.google.com</a> e saber
            mais em{' '}
            <a href="https://policies.google.com/technologies/ads" target="_blank" rel="noreferrer">
              policies.google.com/technologies/ads
            </a>
            .
          </p>

          <h2>7. Outros serviços usados</h2>
          <ul>
            <li>
              <strong>Supabase:</strong> guarda as contas e os arquivos.
            </li>
            <li>
              <strong>Vercel:</strong> hospeda o site.
            </li>
            <li>
              <strong>YouTube e SoundCloud:</strong> tocam as músicas e podem usar cookies próprios.
            </li>
            <li>
              <strong>Google Fonts:</strong> carrega as fontes do site.
            </li>
            <li>
              <strong>Ko-fi:</strong> recebe as doações e carrega o botão de apoio.
            </li>
          </ul>

          <h2>8. Seus direitos (LGPD)</h2>
          <p>
            Você pode pedir acesso, correção ou exclusão dos seus dados pelo e-mail <Contact />. Também pode mudar seu
            nome, redes e foto a qualquer momento no seu perfil.
          </p>

          <h2>9. Por quanto tempo guardamos</h2>
          <p>
            Os dados ficam guardados enquanto a conta existir. Ao excluir a conta, apagamos o perfil, as salas, as
            imagens, a foto, as curtidas e as denúncias feitas por ela. Ao excluir a conta, a doação deixa de ficar ligada a ela, mas o registro com
            nome, valor e data é mantido para controle financeiro.
          </p>

          <h2>10. Mudanças nesta política</h2>
          <p>Se esta política mudar, a data no topo será atualizada.</p>
        </div>
      </Panel>
    </AppShell>
  )
}
