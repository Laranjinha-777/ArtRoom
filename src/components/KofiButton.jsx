import { useEffect, useRef, useState } from 'react'

const KOFI_URL = 'https://ko-fi.com/artroomm'
const KOFI_SCRIPT = 'https://storage.ko-fi.com/cdn/widget/Widget_2.js'
const LABEL = 'Nos dê Suporte com Doações!'

// Botão oficial do Ko-fi. O draw() do código deles usa document.writeln, que
// apagaria a página depois de carregada; por isso o HTML entra por getHTML().
export default function KofiButton() {
  const box = useRef(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let active = true
    const draw = () => {
      if (!active || !box.current) return
      window.kofiwidget2.init(LABEL, '#000000', 'J3C32A4GY2')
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
      <a className="kofi-fallback" href={KOFI_URL} target="_blank" rel="noreferrer">
        {LABEL}
      </a>
    )
  }
  return <div ref={box} className="kofi-widget" />
}
