import { useMemo, useState } from 'react'
import { formatTime, parseTime, toEmbed } from '../lib/music.js'
import MusicEmbed from './MusicEmbed.jsx'

const FRAME_SIZE = {
  youtube: { width: 320, height: 180 },
  soundcloud: { width: 320, height: 166 },
}

// Escolha do trecho da música: o artista digita o início (1:30, 90, 1m30s)
// ou ouve a música aqui e marca o ponto que está tocando.
export default function MusicStartPicker({ url, value, onChange, disabled }) {
  const [previewing, setPreviewing] = useState(false)
  const [previewFrom, setPreviewFrom] = useState(0)
  const [position, setPosition] = useState(null)

  const seconds = parseTime(value)
  const embed = useMemo(() => (previewing ? toEmbed(url, previewFrom) : null), [previewing, url, previewFrom])
  const canPreview = Boolean(toEmbed(url)) && seconds !== null && !disabled

  const listen = () => {
    setPosition(null)
    setPreviewFrom(seconds ?? 0)
    setPreviewing(true)
  }

  const markHere = () => {
    if (position === null) return
    onChange(formatTime(position))
  }

  return (
    <div className="start-picker">
      <label className="form__field">
        <span>Começar a música em</span>
        <div className="start-picker__row">
          <input
            className="start-picker__input"
            inputMode="numeric"
            placeholder="0:00"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
            aria-describedby="start-picker-help"
          />
          <button type="button" className="btn btn--sm btn--ghost" onClick={listen} disabled={!canPreview}>
            ▶ Ouvir daqui
          </button>
          {previewing && (
            <>
              <button type="button" className="btn btn--sm btn--ghost" onClick={markHere} disabled={position === null}>
                ⏺ Marcar {position === null ? 'ponto atual' : formatTime(position)}
              </button>
              <button type="button" className="btn btn--sm btn--ghost" onClick={() => setPreviewing(false)}>
                Fechar
              </button>
            </>
          )}
        </div>
        {seconds === null ? (
          <small className="form__error">Use minutos:segundos, como 1:30 (ou só os segundos, como 90).</small>
        ) : (
          <small id="start-picker-help" className="form__note">
            {seconds > 0 ? `A música vai começar em ${formatTime(seconds)}.` : 'Vazio ou 0:00 toca do começo.'} Ouça e use
            "Marcar" para escolher o trecho exato.
          </small>
        )}
      </label>

      {embed && (
        <div className="start-picker__player skeleton">
          <MusicEmbed
            key={embed.src + previewFrom}
            embed={embed}
            title="Prévia da música"
            volume={70}
            {...FRAME_SIZE[embed.platform]}
            onProgress={setPosition}
          />
        </div>
      )}
    </div>
  )
}
