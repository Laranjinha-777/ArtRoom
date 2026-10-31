import { useMemo, useState } from 'react'
import { toEmbed } from '../lib/music.js'
import { usePageVolume } from '../hooks/usePageVolume.js'
import MusicEmbed from './MusicEmbed.jsx'

const PLATFORM_NAMES = { youtube: 'YouTube', spotify: 'Spotify', soundcloud: 'SoundCloud' }
const FRAME_SIZE = {
  youtube: { width: 280, height: 158 },
  spotify: { width: 300, height: 152 },
  soundcloud: { width: 300, height: 166 },
}

// Navegadores bloqueiam áudio automático até o visitante interagir com a
// página. Por isso, ao abrir a sala, mostramos um aviso com "Entrar com
// som": o clique conta como interação e o player é montado já pedindo o
// play (inclusive no Spotify) e no volume escolhido na caixa de som da TV.
// Quem entra sem som pode ligar a música depois pelo botão ♪.
export default function RoomMusicPlayer({ url, title, start = 0 }) {
  const embed = useMemo(() => toEmbed(url, start), [url, start])
  const [choice, setChoice] = useState(null) // null | 'sound' | 'muted'
  const [volume] = usePageVolume()

  if (!embed) return null
  const platform = PLATFORM_NAMES[embed.platform]

  if (choice === null) {
    return (
      <div className="music-gate" role="dialog" aria-modal="true" aria-labelledby="music-gate-title">
        <div className="music-gate__card">
          <p className="music-gate__eyebrow">Esta sala tem música</p>
          <p id="music-gate-title" className="music-gate__title">♪ {title}</p>
          <p className="music-gate__platform">via {platform}</p>
          <div className="music-gate__actions">
            <button className="music-gate__primary" onClick={() => setChoice('sound')} autoFocus>
              ▶ Entrar com som
            </button>
            <button className="music-gate__secondary" onClick={() => setChoice('muted')}>
              Entrar sem som
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (choice === 'muted') {
    return (
      <button className="music-toggle" onClick={() => setChoice('sound')}>
        ♪ Tocar música
      </button>
    )
  }

  const { width, height } = FRAME_SIZE[embed.platform]
  return (
    <aside className="music-player" aria-label={`Música: ${title}`}>
      <div className="music-player__head">
        <span>♪ {title}</span>
        <button onClick={() => setChoice('muted')} aria-label="Parar música">✕</button>
      </div>
      <MusicEmbed embed={embed} title={`${platform}: ${title}`} volume={volume || 70} width={width} height={height} />
    </aside>
  )
}
