const PLATFORM_NAMES = { youtube: 'YouTube', spotify: 'Spotify', soundcloud: 'SoundCloud' }
const SLOTS = 7

// Abertura de som no painel da TV: grade do alto-falante (com ondas de
// som saindo enquanto toca), o que está tocando, mudo e volume da página.
export default function Speaker({ volume, onVolume, soundOn, onToggleSound, nowPlaying }) {
  const playing = soundOn && volume > 0 && Boolean(nowPlaying)

  let status = 'sem música neste canal'
  if (nowPlaying && !soundOn) status = 'som desligado'
  else if (nowPlaying) status = `♪ ${nowPlaying.title}`

  return (
    <div className={`speaker ${playing ? 'is-playing' : ''}`} role="group" aria-label="Som da TV">
      <div className="speaker__grill" aria-hidden="true">
        {Array.from({ length: SLOTS }, (_, i) => (
          <span key={i} className="speaker__slot" />
        ))}
        <span className="speaker__waves">
          <i />
          <i />
          <i />
        </span>
      </div>

      <div className="speaker__info">
        <p
          className="speaker__now"
          title={nowPlaying ? `${nowPlaying.title} · ${PLATFORM_NAMES[nowPlaying.platform]}` : undefined}
        >
          {status}
        </p>
        <div className="speaker__controls">
          <button
            className="speaker__mute"
            onClick={onToggleSound}
            aria-pressed={soundOn}
            aria-label={soundOn ? 'Desligar som' : 'Ligar som'}
            title={soundOn ? 'Desligar som' : 'Ligar som'}
          >
            {soundOn && volume > 0 ? '🔊' : '🔇'}
          </button>
          <input
            className="speaker__volume"
            type="range"
            min="0"
            max="100"
            step="5"
            value={volume}
            onChange={(e) => onVolume(Number(e.target.value))}
            aria-label="Volume"
          />
          <span className="speaker__level" aria-hidden="true">{volume}</span>
        </div>
        {nowPlaying?.platform === 'spotify' && soundOn && (
          <small className="speaker__note">Spotify: volume do próprio player; em 0, pausa.</small>
        )}
      </div>
    </div>
  )
}
