const pad = (n) => String(n).padStart(2, '0')

// Videocassete embaixo da TV: o visor mostra o canal e o que está tocando,
// e os botões trocam de canal e ligam/desligam o som.
export default function Vcr({ power, channel, total, nowPlaying, soundOn, note, onPrev, onNext, onToggleSound }) {
  const canZap = power && total > 1

  let track = 'SEM MÚSICA NESTE CANAL'
  if (nowPlaying && !soundOn) track = 'SOM DESLIGADO'
  else if (nowPlaying) track = `♪ ${nowPlaying.title}`

  return (
    <div className="vcr">
      <div className="vcr__brand" aria-hidden="true">
        <span className="vcr__logo">VHS</span>
        <span className="vcr__model">ArtRoom · HQ</span>
      </div>

      <div className="vcr__deck" aria-hidden="true">
        <div className="vcr__slot">
          <span className="vcr__flap" />
        </div>
      </div>

      <div className={`vcr__display ${power ? 'is-on' : ''}`} aria-live="polite">
        {power && total > 0 ? (
          <>
            <span className="vcr__ch">CH {pad(channel + 1)}</span>
            <span className="vcr__track">
              <span className={track.length > 22 ? 'vcr__marquee' : undefined}>{track}</span>
            </span>
          </>
        ) : (
          <span className="vcr__ch">{power ? '--:--' : ''}</span>
        )}
      </div>

      <div className="vcr__buttons">
        <button className="vcr__btn" onClick={onPrev} disabled={!canZap} aria-label="Canal anterior" title="Canal anterior">
          ◀◀
        </button>
        <button
          className={`vcr__btn vcr__btn--sound sound-control ${soundOn ? 'is-on' : ''}`}
          onClick={onToggleSound}
          disabled={!power}
          aria-pressed={soundOn}
          aria-label={soundOn ? 'Desligar som' : 'Ligar som'}
          title={soundOn ? 'Desligar som' : 'Ligar som'}
        >
          {soundOn ? 'SOM' : 'MUDO'}
        </button>
        <button className="vcr__btn" onClick={onNext} disabled={!canZap} aria-label="Próximo canal" title="Próximo canal">
          ▶▶
        </button>
      </div>

      {note && <p className="vcr__note">{note}</p>}
    </div>
  )
}
