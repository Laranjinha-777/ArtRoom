const pad = (n) => String(n).padStart(2, '0')

// Videocassete de madeira embaixo da TV, no mesmo acabamento dela: frente
// de metal escovado com a portinhola da fita e o visor (canal e música).
// Os controles de canal e som ficam só na TV.
export default function Vcr({ power, channel, total, nowPlaying, soundOn, note }) {
  let track = 'SEM MÚSICA NESTE CANAL'
  if (nowPlaying && !soundOn) track = 'SOM DESLIGADO'
  else if (nowPlaying) track = `♪ ${nowPlaying.title}`

  return (
    <div className="vcr">
      <div className="vcr__face">
        <div className="vcr__brand" aria-hidden="true">
          <span className="vcr__logo">VHS</span>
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
