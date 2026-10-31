import { useEffect, useRef, useState } from 'react'

// Player embutido que o site controla por postMessage, sem carregar as
// bibliotecas de cada plataforma:
// - YouTube (IFrame API): pede eventos com "listening"; aceita playVideo,
//   pauseVideo, seekTo, setVolume (0–100) e mute/unMute. Alguns
//   navegadores (Safari) começam o vídeo mudo: por isso o unMute, e o
//   player é corrigido sempre que relata volume diferente do pedido.
// - SoundCloud (Widget API): avisa "ready"; aceita play, pause, seekTo (ms)
//   e setVolume (0–100).
// - Spotify (embed): avisa "ready"; aceita resume, pause e seek, mas não
//   tem volume. Volume 0 pausa; qualquer outro valor toca no volume dele.
//
// active: só o player ativo toca. Os inativos ficam carregados e calados
// (a TV deixa prontos os canais vizinhos); o YouTube e o SoundCloud ainda
// "aquecem": tocam mudos um instante e pausam, para o buffer já estar
// cheio. Na primeira vez que ativa, começa no início escolhido
// (embed.start, em segundos); se desativar e ativar de novo, continua de
// onde parou, como um canal ao vivo. Quando a música acaba, volta para o
// início escolhido.
//
// O play com som só vale depois de o visitante interagir com a página
// (regra de autoplay dos navegadores); quem monta este componente cuida
// disso.

function parse(data) {
  if (typeof data !== 'string') return data
  try {
    return JSON.parse(data)
  } catch {
    return null
  }
}

function isReady(platform, message) {
  if (!message) return false
  if (platform === 'youtube') return ['onReady', 'initialDelivery', 'infoDelivery'].includes(message.event)
  if (platform === 'soundcloud') return message.method === 'ready'
  return message.type === 'ready'
}

function isPlaying(platform, message) {
  if (platform === 'youtube') return message?.info?.playerState === 1
  if (platform === 'soundcloud') return message?.method === 'playProgress'
  return message?.type === 'playback_update' && message.payload?.isPaused === false
}

function send(frame, platform, command, value) {
  const target = frame?.contentWindow
  if (!target) return
  if (platform === 'youtube') {
    const post = (func, args = []) => target.postMessage(JSON.stringify({ event: 'command', func, args }), '*')
    if (command === 'volume') {
      post('setVolume', [value])
      post(value > 0 ? 'unMute' : 'mute')
    } else if (command === 'seek') {
      post('seekTo', [value, true])
    } else {
      post(command === 'play' ? 'playVideo' : 'pauseVideo')
    }
  } else if (platform === 'soundcloud') {
    const method = { play: 'play', pause: 'pause', volume: 'setVolume', seek: 'seekTo', listen: 'addEventListener' }[command]
    const payload = command === 'seek' ? value * 1000 : value
    target.postMessage(JSON.stringify({ method, value: payload }), 'https://w.soundcloud.com')
  } else if (command === 'seek') {
    target.postMessage({ command: 'seek', timestamp: value }, 'https://open.spotify.com')
  } else if (command !== 'volume' && command !== 'listen') {
    target.postMessage({ command: command === 'play' ? 'resume' : 'pause' }, 'https://open.spotify.com')
  }
}

// onProgress(segundos): opcional, recebe a posição atual enquanto toca.
export default function MusicEmbed({
  embed,
  title,
  volume = 100,
  active = true,
  width,
  height,
  hidden = false,
  onProgress,
}) {
  const frameRef = useRef(null)
  const [ready, setReady] = useState(false)
  const volumeRef = useRef(volume)
  volumeRef.current = volume
  const activeRef = useRef(active)
  activeRef.current = active
  const progressRef = useRef(onProgress)
  progressRef.current = onProgress
  // 'cold' → 'warming' (tocando mudo) → 'warm' (pausado com buffer).
  const warmth = useRef('cold')
  const playedOnce = useRef(false)
  const { platform } = embed
  const start = embed.start ?? 0

  useEffect(() => {
    setReady(false)
    warmth.current = 'cold'
    let lastFix = 0
    const frame = () => frameRef.current

    const onMessage = (event) => {
      if (event.source !== frameRef.current?.contentWindow) return
      const message = parse(event.data)
      if (isReady(platform, message)) setReady(true)

      // Aquecimento terminou: pausa (mudo) com o buffer cheio, esperando.
      if (warmth.current === 'warming' && isPlaying(platform, message)) {
        warmth.current = 'warm'
        if (!activeRef.current) send(frame(), platform, 'pause')
      }

      if (!activeRef.current) return

      if (progressRef.current) {
        let seconds = null
        if (platform === 'youtube' && typeof message?.info?.currentTime === 'number') seconds = message.info.currentTime
        if (platform === 'soundcloud' && message?.method === 'playProgress') seconds = message.value.currentPosition / 1000
        if (platform === 'spotify' && message?.type === 'playback_update') seconds = message.payload.position / 1000
        if (seconds !== null) progressRef.current(Math.floor(seconds))
      }

      // Acabou: volta para o início escolhido e continua tocando.
      const ended =
        (platform === 'youtube' && message?.info?.playerState === 0) ||
        (platform === 'soundcloud' && message?.method === 'finish')
      if (ended && volumeRef.current > 0) {
        send(frame(), platform, 'seek', start)
        send(frame(), platform, 'play')
      }

      // O YouTube relata volume e mudo; se não bater com o pedido (vídeo
      // que começou mudo, loop que reiniciou), manda de novo.
      const info = platform === 'youtube' ? message?.info : null
      if (!info || (info.volume === undefined && info.muted === undefined)) return
      const wanted = volumeRef.current
      const wrongVolume = info.volume !== undefined && Math.abs(info.volume - wanted) > 1
      const wrongMute = info.muted !== undefined && info.muted !== (wanted === 0)
      if ((wrongVolume || wrongMute) && Date.now() - lastFix > 800) {
        lastFix = Date.now()
        send(frame(), platform, 'volume', wanted)
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [embed.src, platform, start])

  // Quando fica pronto, pede os avisos do SoundCloud.
  useEffect(() => {
    if (!ready || platform !== 'soundcloud') return
    send(frameRef.current, platform, 'listen', 'finish')
    send(frameRef.current, platform, 'listen', 'playProgress')
  }, [ready, platform])

  // Três momentos, cada um uma vez:
  // - pronto e ainda não é a vez dele: aquece mudo (o Spotify não tem
  //   mudo, então só espera);
  // - primeira ativação: pula para o início escolhido (o volume e o play
  //   vêm no efeito de baixo);
  // - desativado depois de tocar: pausa e fica mudo, sem mexer na posição.
  const wasActive = useRef(null)
  useEffect(() => {
    if (!ready) return
    const frame = frameRef.current
    const before = wasActive.current
    wasActive.current = active
    if (active && !playedOnce.current) {
      playedOnce.current = true
      send(frame, platform, 'seek', start)
    } else if (!active && before === true) {
      send(frame, platform, 'pause')
      if (platform !== 'spotify') send(frame, platform, 'volume', 0)
    } else if (!active && before === null && platform !== 'spotify') {
      warmth.current = 'warming'
      send(frame, platform, 'volume', 0)
      send(frame, platform, 'play')
    }
  }, [ready, active, platform, start])

  useEffect(() => {
    if (!ready || !active) return
    const frame = frameRef.current
    send(frame, platform, 'volume', volume)
    send(frame, platform, volume > 0 ? 'play' : 'pause')
  }, [ready, active, volume, platform])

  const onLoad = () => {
    if (platform === 'youtube') {
      frameRef.current?.contentWindow?.postMessage(JSON.stringify({ event: 'listening' }), '*')
    }
  }

  return (
    <iframe
      ref={frameRef}
      className={hidden ? 'music-embed--hidden' : undefined}
      title={`Player: ${title}`}
      src={embed.src}
      width={width}
      height={height}
      allow="autoplay; encrypted-media; clipboard-write"
      referrerPolicy="strict-origin-when-cross-origin"
      aria-hidden={hidden || undefined}
      tabIndex={hidden ? -1 : undefined}
      onLoad={onLoad}
    />
  )
}
