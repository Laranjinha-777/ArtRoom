const KOFI_URL = 'https://ko-fi.com/artroomm'

// Rodapé embaixo da TV, logo abaixo da primeira tela: o que é o ArtRoom à
// esquerda e o apoio pelo Ko-fi à direita. Dá conteúdo à página para quem lê (e
// para o Google, que não mostra anúncios em telas sem conteúdo).
export default function ChannelInfo() {
  return (
    <section className="channel-info" aria-label="Sobre o ArtRoom">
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

      <div className="channel-info__kofi">
        <h2 className="channel-info__title">Apoie o ArtRoom</h2>
        <p>Gostou do projeto? Você pode apoiar o site com uma doação pelo Ko-fi.</p>
        <a className="channel-info__button" href={KOFI_URL} target="_blank" rel="noreferrer">
          Apoiar no Ko-fi
        </a>
      </div>
    </section>
  )
}
