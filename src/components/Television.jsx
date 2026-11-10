import { useRef, useState } from 'react'
import HeartIcon from './HeartIcon.jsx'
import Knob from './Knob.jsx'
import ReportRoomButton from './ReportRoomButton.jsx'
import ShareLinkButton, { channelUrl } from './ShareLinkButton.jsx'
import { ArtistCredit } from './SocialLinks.jsx'
import Static from './Static.jsx'
import Vcr from './Vcr.jsx'
import { accentVars } from '../lib/accent.js'
import VhsTapes from './VhsTapes.jsx'

const pad = (n) => String(n).padStart(2, '0')
const SLATS = 4
// Dois toques na tela contam como curtida dentro deste tempo e distância.
const DOUBLE_TAP_MS = 300
const DOUBLE_TAP_PX = 30

// TV de madeira com a tela à esquerda e a coluna de controles à direita
// (canal, volume, liga/desliga e o alto-falante), em cima de um
// videocassete que mostra o canal e a música. preview: a mesma TV na tela de
// publicar, sem som, curtidas, compartilhar nem fitas.
export default function Television({
  preview = false,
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
  like,
}) {
  const art = arts[channel]
  const total = arts.length
  const lastTap = useRef(null)
  // Arte cujo arquivo já chegou; até lá, o chiado segura o lugar dela.
  const [loadedArt, setLoadedArt] = useState(null)

  const onScreenTap = (e) => {
    // Toques nos links e botões da tela não contam.
    if (preview || !power || !art || switching || e.target.closest('a, button')) return
    const previous = lastTap.current
    const isDouble =
      previous &&
      e.timeStamp - previous.time < DOUBLE_TAP_MS &&
      Math.hypot(e.clientX - previous.x, e.clientY - previous.y) < DOUBLE_TAP_PX
    lastTap.current = isDouble ? null : { time: e.timeStamp, x: e.clientX, y: e.clientY }
    if (isDouble) like.onLike()
  }
  const playing = !preview && power && soundOn && volume > 0 && Boolean(nowPlaying)
  const noSignal = preview
    ? 'ESCOLHA UMA ARTE'
    : status === 'loading'
      ? 'SINTONIZANDO…'
      : status === 'error'
        ? 'SEM SINAL'
        : 'NENHUMA ARTE PUBLICADA'

  return (
    <div className="tv" style={accentVars(art?.textColor)}>
      {!preview && <VhsTapes />}
      <div className="tv__cabinet">
        <div className="tv__bezel">
          <div className={`tv__screen ${power ? 'is-on' : 'is-off'}`} onPointerUp={onScreenTap}>
            {power && !art && (
              <>
                <Static />
                <div className="tv__no-signal">{noSignal}</div>
              </>
            )}
            {power && art && (
              <>
                {loadedArt !== art.id && <Static />}
                <img
                  key={art.id}
                  className="tv__art"
                  src={art.src}
                  alt={`${art.title}, por ${art.author}`}
                  draggable="false"
                  onLoad={() => setLoadedArt(art.id)}
                  onError={() => setLoadedArt(art.id)}
                />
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
            {power && like.burst > 0 && <HeartIcon key={like.burst} filled className="tv__like-burst" />}
            <div className="tv__scanlines" aria-hidden="true" />
            <div className="tv__glass" aria-hidden="true" />
            {power && askForSound && (
              <div className="tv__sound-hint" aria-live="polite">🔇 CLIQUE PARA LIGAR O SOM</div>
            )}
            {power && art && !switching && (
              <ArtistCredit author={art.author} username={art.username} instagram={art.instagram} pinterest={art.pinterest} />
            )}
            {!preview && power && art && !switching && (
              <div className="tv__actions">
                <button
                  type="button"
                  className={`tv__action tv__like ${like.liked ? 'is-liked' : ''}`}
                  onClick={like.onToggle}
                  aria-pressed={like.liked}
                  aria-label={like.liked ? 'Descurtir sala' : 'Curtir sala'}
                  title={like.liked ? 'Descurtir' : 'Curtir'}
                >
                  <HeartIcon filled={like.liked} />
                  {like.count > 0 && <span className="tv__like-count">{like.count}</span>}
                </button>
                <ShareLinkButton className="tv__action" url={channelUrl(art.slug)} title={art.title} iconOnly />
                <ReportRoomButton className="tv__action" roomId={art.roomId} slug={art.slug} owner={art.username} iconOnly />
              </div>
            )}
            {power && art && like.notice === 'login' && (
              <a className="tv__like-notice" href={`/entrar?next=/tv/${art.slug}`}>ENTRE PARA CURTIR ›</a>
            )}
            {power && art && like.notice === 'error' && (
              <div className="tv__like-notice" role="alert">NÃO FOI POSSÍVEL CURTIR</div>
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
            <span className="knob__label" aria-hidden="true">LIGAR</span>
          </div>

          <button
            className={`tv__speaker sound-control ${playing ? 'is-playing' : ''}`}
            onClick={onToggleSound}
            disabled={!power || preview}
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
