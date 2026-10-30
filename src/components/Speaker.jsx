const PLATFORM_NAMES = { youtube: 'YouTube', spotify: 'Spotify', soundcloud: 'SoundCloud' }

// Caixa de som ao lado da TV: liga/desliga o som e controla o volume da
// página. Mostra o que está tocando no canal sintonizado.
export default function Speaker({ volume, onVolume, soundOn, onToggleSound, nowPlaying }) {
  const playing = soundOn && volume > 0 && Boolean(nowPlaying)

  let status = 'sem música neste canal'
  if (nowPlaying && !soundOn) status = 'som desligado'
  else if (nowPlaying) status = `♪ ${nowPlaying.title}`

  return (
    <aside className={`speaker ${playing ? 'is-playing' : ''}`} aria-label="Caixa de som">
      <div className="speaker__box">
        <span className="speaker__tweeter" aria-hidden="true" />
        <span className="speaker__woofer" aria-hidden="true">
          <span className="speaker__cone" />
        </span>

        <p className="speaker__now" title={nowPlaying ? `${nowPlaying.title} · ${PLATFORM_NAMES[nowPlaying.platform]}` : undefined}>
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
          <small className="speaker__note">Spotify: o volume é o do próprio player; em 0, pausa.</small>
        )}
      </div>
      <div className="speaker__feet" aria-hidden="true">
        <span />
        <span />
      </div>
    </aside>
  )
}
