import { useEffect, useRef, useState } from 'react'

const KOFI_URL = 'https://ko-fi.com/artroomm'
const KOFI_SCRIPT = 'https://storage.ko-fi.com/cdn/widget/Widget_2.js'

// Botão oficial do Ko-fi. O draw() do código deles usa document.writeln, que
// apagaria a página depois de carregada; por isso o HTML entra por getHTML().
function KofiButton() {
  const box = useRef(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let active = true
    const draw = () => {
      if (!active || !box.current) return
      window.kofiwidget2.init('Nos dê Suporte com Doações!', '#000000', 'J3C32A4GY2')
      box.current.innerHTML = window.kofiwidget2.getHTML()
    }
    const fail = () => active && setFailed(true)

    if (window.kofiwidget2) {
      draw()
    } else {
      let script = document.querySelector(`script[src="${KOFI_SCRIPT}"]`)
      if (!script) {
        script = document.createElement('script')
        script.src = KOFI_SCRIPT
        script.async = true
        document.head.appendChild(script)
      }
      script.addEventListener('load', draw)
      script.addEventListener('error', fail)
      return () => {
        active = false
        script.removeEventListener('load', draw)
        script.removeEventListener('error', fail)
      }
    }
    return () => {
      active = false
    }
  }, [])

  // Sem o código do Ko-fi (bloqueador, sem rede), fica um link simples.
  if (failed) {
    return (
      <a className="channel-info__button" href={KOFI_URL} target="_blank" rel="noreferrer">
        Nos dê Suporte com Doações!
      </a>
    )
  }
  return <div ref={box} className="channel-info__kofi-widget" />
}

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
        <KofiButton />
      </div>
    </section>
  )
}
