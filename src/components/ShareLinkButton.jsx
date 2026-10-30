import { useEffect, useState } from 'react'

// Link da TV já sintonizada numa sala: /tv/<slug>.
export const channelUrl = (slug) => `${window.location.origin}/tv/${slug}`

// No celular abre o menu de compartilhar do sistema; no computador copia.
export default function ShareLinkButton({ url, title, className = '', label = 'Compartilhar canal' }) {
  const [feedback, setFeedback] = useState('')

  useEffect(() => {
    if (!feedback) return
    const t = setTimeout(() => setFeedback(''), 2500)
    return () => clearTimeout(t)
  }, [feedback])

  const onClick = async () => {
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ title: `ArtRoom · ${title}`, url })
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

  return (
    <button type="button" className={className} onClick={onClick} aria-live="polite">
      {feedback || label}
    </button>
  )
}
