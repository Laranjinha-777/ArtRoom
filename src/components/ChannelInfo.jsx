import { profileUrl } from '../lib/username.js'

// Texto embaixo da TV, logo abaixo da primeira tela: a sala que está no canal e
// o que é o ArtRoom. Dá conteúdo à página para quem lê (e para o Google, que
// não mostra anúncios em telas sem conteúdo).
export default function ChannelInfo({ art }) {
  return (
    <section className="channel-info" aria-label="Sobre o canal">
      {art && (
        <article className="channel-info__room">
          <p className="channel-info__eyebrow">Agora no canal</p>
          <h2 className="channel-info__title">{art.title}</h2>
          <p className="channel-info__meta">
            por{' '}
            {art.username ? <a href={profileUrl(art.username)}>{art.author}</a> : art.author}
            {art.music?.title && <> · ♪ {art.music.title}</>}
          </p>
          {art.description && <p className="channel-info__description">{art.description}</p>}
          <a className="channel-info__link" href={`/r/${art.slug}`}>Ver a página da sala</a>
        </article>
      )}

      <div className="channel-info__about">
        <h2 className="channel-info__title">O que é o ArtRoom</h2>
        <p>
          O ArtRoom é uma galeria de arte em forma de TV antiga. Cada sala publicada vira um canal: uma imagem de quarto
          criada a partir do nosso modelo oficial, acompanhada de uma música escolhida pelo artista.
        </p>
        <p>
          Quem visita troca de canal, curte as salas favoritas e compartilha o link de cada uma. As salas mais curtidas
          da semana e do mês aparecem em <a href="/destaques">Destaques</a>.
        </p>
        <p>
          <a href="/sobre">Saiba mais</a> · <a href="/privacidade">Privacidade</a>
        </p>
      </div>
    </section>
  )
}
