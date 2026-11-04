import Knob from './Knob.jsx'
import ShareLinkButton, { channelUrl } from './ShareLinkButton.jsx'
import SocialLinks from './SocialLinks.jsx'
import Static from './Static.jsx'
import Vcr from './Vcr.jsx'
import VhsTapes from './VhsTapes.jsx'

const pad = (n) => String(n).padStart(2, '0')
const SLATS = 4

// TV de madeira com a tela à esquerda e a coluna de controles à direita
// (canal, volume, liga/desliga e o alto-falante), em cima de um
// videocassete que mostra o canal e a música.
export default function Television({
  arts,
  channel,
  power,
  switching,
  showOsd,
  status,
  onNext,
  onSelect,
  onTogglePower,
  volume,
  onVolume,
  volumeLocked,
  soundOn,
  onToggleSound,
  nowPlaying,
  soundNote,
  askForSound,
}) {
  const art = arts[channel]
  const total = arts.length
  const playing = power && soundOn && volume > 0 && Boolean(nowPlaying)
  const noSignal =
    status === 'loading' ? 'SINTONIZANDO…' : status === 'error' ? 'SEM SINAL' : 'NENHUMA ARTE PUBLICADA'

  return (
    <div className="tv">
      <VhsTapes />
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
            {power && askForSound && (
              <div className="tv__sound-hint" aria-live="polite">🔇 CLIQUE PARA LIGAR O SOM</div>
            )}
            {power && art && !switching && (
              <div className="tv__credit">
                <span>por {art.author}</span>
                <SocialLinks instagram={art.instagram} pinterest={art.pinterest} />
              </div>
            )}
            {power && art && !switching && (
              <ShareLinkButton className="tv__share" url={channelUrl(art.slug)} title={art.title} iconOnly />
            )}
          </div>
        </div>

        <div className="tv__side">
          <Knob
            label="CANAL"
            size="lg"
            value={channel}
            min={0}
            max={Math.max(total - 1, 1)}
            valueText={total ? `canal ${channel + 1} de ${total}` : 'sem canais'}
            display={`CH ${pad(channel + 1)}`}
            onChange={onSelect}
            onClick={onNext}
            disabled={!power || total < 2}
          />
          <Knob
            label="VOLUME"
            className="sound-control"
            value={volume}
            step={1}
            valueText={volumeLocked ? 'controlado pelo aparelho' : `${volume}%`}
            display={`${volume}`}
            onChange={onVolume}
            disabled={!power || volumeLocked}
          />

          <div className="tv__power">
            <button className="tv__power-btn" onClick={onTogglePower} aria-label={power ? 'Desligar a TV' : 'Ligar a TV'}>
              <span className={`tv__led ${power ? 'is-on' : ''}`} />
            </button>
            <span className="knob__label" aria-hidden="true">LIGA</span>
          </div>

          <button
            className={`tv__speaker sound-control ${playing ? 'is-playing' : ''}`}
            onClick={onToggleSound}
            disabled={!power}
            aria-pressed={soundOn}
            aria-label={soundOn ? 'Desligar som' : 'Ligar som'}
            title={soundOn ? 'Desligar som' : 'Ligar som'}
          >
            {Array.from({ length: SLATS }, (_, i) => (
              <span key={i} className="tv__slat" />
            ))}
            <span className="tv__waves" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </button>
        </div>
      </div>

      <Vcr
        power={power}
        channel={channel}
        total={total}
        nowPlaying={nowPlaying}
        soundOn={soundOn}
        note={power && nowPlaying ? soundNote : null}
      />
    </div>
  )
}
