import { useEffect, useState } from 'react'
import { SITE_URL } from '../lib/site.js'

// Link da TV já sintonizada numa sala, sempre no domínio oficial, que é o que
// gera a miniatura no WhatsApp e nos outros apps (api/room-preview.js).
export const channelUrl = (slug) => `${SITE_URL}/tv/${slug}`

// No celular abre o menu de compartilhar do sistema; no computador copia.
// Vai só o link: o nome e a imagem da sala já aparecem na miniatura.
// iconOnly: só o ícone, com o rótulo para leitor de tela e o aviso de
// "copiado" num balão ao lado.
export default function ShareLinkButton({ url, className = '', label = 'Compartilhar canal', iconOnly = false }) {
  const [feedback, setFeedback] = useState('')

  useEffect(() => {
    if (!feedback) return
    const t = setTimeout(() => setFeedback(''), 2500)
    return () => clearTimeout(t)
  }, [feedback])

  const onClick = async () => {
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ url })
        return
      }
      await navigator.clipboard.writeText(url)
      setFeedback('Link copiado!')
    } catch (error) {
      if (error?.name === 'AbortError') return
      // Sem permissão de área de transferência: mostra o link para copiar à mão.
      window.prompt('Copie o link:', url)
    }
  }

  if (iconOnly) {
    return (
      <button type="button" className={className} onClick={onClick} aria-label={label} title={label}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="18" cy="5" r="3" />
          <circle cx="6" cy="12" r="3" />
          <circle cx="18" cy="19" r="3" />
          <path d="M8.6 10.5l6.8-4M8.6 13.5l6.8 4" />
        </svg>
        <span className="share-feedback" aria-live="polite">{feedback}</span>
      </button>
    )
  }

  return (
    <button type="button" className={className} onClick={onClick} aria-live="polite">
      {feedback || label}
    </button>
  )
}
