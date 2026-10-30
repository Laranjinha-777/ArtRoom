import Static from './Static.jsx'

const pad = (n) => String(n).padStart(2, '0')

export default function Television({
  arts,
  channel,
  power,
  switching,
  showOsd,
  status,
  onNext,
  onPrev,
  onTogglePower,
}) {
  const art = arts[channel]
  const noSignal =
    status === 'loading' ? 'SINTONIZANDO…' : status === 'error' ? 'SEM SINAL' : 'NENHUMA ARTE PUBLICADA'

  return (
    <div className="tv">
      <div className="tv__antenna" aria-hidden="true">
        <span className="tv__rod tv__rod--left" />
        <span className="tv__rod tv__rod--right" />
        <span className="tv__antenna-base" />
      </div>

      <div className="tv__cabinet">
        <div className="tv__bezel">
          <div className={`tv__screen ${power ? 'is-on' : 'is-off'}`}>
            {power && !art && (
              <>
                <Static />
                <div className="tv__no-signal">{noSignal}</div>
              </>
            )}
            {power && art && (
              <>
                {art.fileType === 'fbx' ? (
                  <a key={art.id} className="tv__art tv__model" href={`/r/${art.slug}`}>
                    <span>MODELO 3D</span>
                    <small>abrir sala ›</small>
                  </a>
                ) : (
                  <img
                    key={art.id}
                    className="tv__art"
                    src={art.src}
                    alt={`${art.title}, por ${art.author}`}
                    draggable="false"
                  />
                )}
                {switching && <Static />}
                {showOsd && !switching && (
                  <div className="tv__osd">
                    <span className="tv__osd-ch">CH {pad(channel + 1)}</span>
                    <span className="tv__osd-title">{art.title}</span>
                    <span className="tv__osd-author">por {art.author}</span>
                  </div>
                )}
              </>
            )}
            <div className="tv__scanlines" aria-hidden="true" />
            <div className="tv__glass" aria-hidden="true" />
          </div>
        </div>

        <div className="tv__panel">
          <div className="tv__grill" aria-hidden="true">
            {Array.from({ length: 6 }, (_, i) => (
              <span key={i} />
            ))}
          </div>

          <div className="tv__controls">
            <button className="tv__knob" onClick={onPrev} disabled={!power || arts.length < 2} aria-label="Canal anterior">
              <span>CH −</span>
            </button>
            <button className="tv__knob" onClick={onNext} disabled={!power || arts.length < 2} aria-label="Próximo canal">
              <span>CH +</span>
            </button>
            <div className="tv__power">
              <span className={`tv__led ${power ? 'is-on' : ''}`} />
              <button className="tv__btn tv__btn--power" onClick={onTogglePower} aria-label="Ligar ou desligar">
                ⏻
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="tv__feet" aria-hidden="true">
        <span />
        <span />
      </div>
    </div>
  )
}
