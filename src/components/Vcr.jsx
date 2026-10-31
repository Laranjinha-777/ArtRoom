const pad = (n) => String(n).padStart(2, '0')

// Videocassete de madeira embaixo da TV, no mesmo acabamento dela: frente
// de metal escovado com a portinhola da fita, o visor (canal e música) e
// teclas de piano que trocam de canal e ligam/desligam o som.
export default function Vcr({ power, channel, total, nowPlaying, soundOn, note, onPrev, onNext, onToggleSound }) {
  const canZap = power && total > 1

  let track = 'SEM MÚSICA NESTE CANAL'
  if (nowPlaying && !soundOn) track = 'SOM DESLIGADO'
  else if (nowPlaying) track = `♪ ${nowPlaying.title}`

  return (
    <div className="vcr">
      <div className="vcr__face">
        <div className="vcr__brand" aria-hidden="true">
          <span className="vcr__logo">VHS</span>
          <span className="vcr__model">ArtRoom</span>
          <span className="vcr__sub">VIDEO CASSETTE RECORDER</span>
        </div>

        <div className="vcr__door" aria-hidden="true">
          <span className="vcr__flap">
            <span className="vcr__emblem">VHS</span>
          </span>
        </div>

        <div className="vcr__panel">
          <div className={`vcr__display ${power ? 'is-on' : ''}`} aria-live="polite">
            {power && total > 0 ? (
              <>
                <span className="vcr__ch">CH {pad(channel + 1)}</span>
                <span className="vcr__track">
                  <span className={track.length > 20 ? 'vcr__marquee' : undefined}>{track}</span>
                </span>
              </>
            ) : (
              <span className="vcr__ch">{power ? '--:--' : ''}</span>
            )}
          </div>

          <div className="vcr__keys">
            <button className="vcr__key" onClick={onPrev} disabled={!canZap} aria-label="Canal anterior" title="Canal anterior">
              <span aria-hidden="true">◀◀</span>
              <small>CH −</small>
            </button>
            <button
              className={`vcr__key sound-control ${soundOn ? 'is-down' : ''}`}
              onClick={onToggleSound}
              disabled={!power}
              aria-pressed={soundOn}
              aria-label={soundOn ? 'Desligar som' : 'Ligar som'}
              title={soundOn ? 'Desligar som' : 'Ligar som'}
            >
              <span aria-hidden="true">{soundOn ? '▶' : '■'}</span>
              <small>{soundOn ? 'SOM' : 'MUDO'}</small>
            </button>
            <button className="vcr__key" onClick={onNext} disabled={!canZap} aria-label="Próximo canal" title="Próximo canal">
              <span aria-hidden="true">▶▶</span>
              <small>CH +</small>
            </button>
          </div>
        </div>

        <span className={`vcr__led ${power && soundOn && nowPlaying ? 'is-on' : ''}`} aria-hidden="true" />
      </div>

      <div className="vcr__feet" aria-hidden="true">
        <span />
        <span />
      </div>

      {note && <p className="vcr__note">{note}</p>}
    </div>
  )
}
