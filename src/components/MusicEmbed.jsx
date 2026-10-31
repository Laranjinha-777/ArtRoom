import { useEffect, useRef, useState } from 'react'

// Player embutido que o site controla por postMessage, sem carregar as
// bibliotecas de cada plataforma:
// - YouTube (IFrame API): pede eventos com "listening"; aceita playVideo,
//   pauseVideo, seekTo, setVolume (0–100) e mute/unMute. Alguns
//   navegadores (Safari) começam o vídeo mudo: por isso o unMute, e o
//   player é corrigido sempre que relata volume diferente do pedido.
// - SoundCloud (Widget API): avisa "ready"; aceita play, pause, seekTo (ms)
//   e setVolume (0–100).
//
// active: só o player ativo toca. Os inativos ficam carregados e calados
// (a TV deixa prontos os canais vizinhos) e ainda "aquecem": tocam mudos
// um instante e pausam, para o buffer já estar cheio. Toda vez que ativa,
// começa no trecho escolhido (embed.start, em segundos); quando a música
// acaba, volta para ele.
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
  return message.method === 'ready'
}

function isPlaying(platform, message) {
  if (platform === 'youtube') return message?.info?.playerState === 1
  return message?.method === 'playProgress'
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
  } else {
    const method = { play: 'play', pause: 'pause', volume: 'setVolume', seek: 'seekTo', listen: 'addEventListener' }[command]
    const payload = command === 'seek' ? value * 1000 : value
    target.postMessage(JSON.stringify({ method, value: payload }), 'https://w.soundcloud.com')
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
  // O que o player contou por último: tocando? em que segundo? (O YouTube
  // só avisa o estado quando muda; o SoundCloud manda playProgress sem
  // parar enquanto toca.)
  const ytPlaying = useRef(false)
  const playingAt = useRef(0)
  const position = useRef(null)
  const { platform } = embed
  const start = embed.start ?? 0

  useEffect(() => {
    setReady(false)
    warmth.current = 'cold'
    ytPlaying.current = false
    playingAt.current = 0
    position.current = null
    let lastFix = 0
    const frame = () => frameRef.current

    const onMessage = (event) => {
      if (event.source !== frameRef.current?.contentWindow) return
      const message = parse(event.data)
      if (isReady(platform, message)) setReady(true)

      const info = platform === 'youtube' ? message?.info : null
      if (typeof info?.playerState === 'number') ytPlaying.current = info.playerState === 1
      if (isPlaying(platform, message)) playingAt.current = Date.now()
      if (typeof info?.currentTime === 'number') position.current = info.currentTime
      if (platform === 'soundcloud' && message?.method === 'playProgress') position.current = message.value.currentPosition / 1000

      // Aquecimento terminou: pausa (mudo) com o buffer cheio, esperando.
      if (warmth.current === 'warming' && isPlaying(platform, message)) {
        warmth.current = 'warm'
        if (!activeRef.current) send(frame(), platform, 'pause')
      }

      if (!activeRef.current) return

      if (progressRef.current && position.current !== null) progressRef.current(Math.floor(position.current))

      // Acabou: volta para o início escolhido e continua tocando.
      const ended = info?.playerState === 0 || (platform === 'soundcloud' && message?.method === 'finish')
      if (ended && volumeRef.current > 0) {
        send(frame(), platform, 'seek', start)
        send(frame(), platform, 'play')
      }

      // O YouTube relata volume e mudo; se não bater com o pedido (vídeo
      // que começou mudo, loop que reiniciou), manda de novo.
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

  // Pronto e ainda não é a vez dele: aquece mudo uma vez. Desativado:
  // pausa e fica mudo.
  const wasActive = useRef(null)
  useEffect(() => {
    if (!ready) return
    const frame = frameRef.current
    const before = wasActive.current
    wasActive.current = active
    if (!active && before === true) {
      send(frame, platform, 'pause')
      send(frame, platform, 'volume', 0)
    } else if (!active && before === null) {
      warmth.current = 'warming'
      send(frame, platform, 'volume', 0)
      send(frame, platform, 'play')
    }
  }, [ready, active, platform])

  // Ativado: toda vez começa no trecho escolhido. Se o player já está
  // parado nele (o aquecimento deixa assim), não pula: pular e tocar logo
  // em seguida às vezes deixa o YouTube travado em "carregando". Um vigia
  // confere se começou a tocar e insiste algumas vezes se não.
  useEffect(() => {
    if (!ready || !active) return
    const frame = frameRef.current
    const at = position.current
    const nearStart = at !== null && at >= start - 0.5 && at <= start + 2
    if (!nearStart) send(frame, platform, 'seek', start)

    let tries = 0
    const watchdog = setInterval(() => {
      if (!activeRef.current || volumeRef.current === 0) return
      const playing = platform === 'youtube' ? ytPlaying.current : Date.now() - playingAt.current < 1500
      if (playing) return
      tries += 1
      if (tries > 5) return clearInterval(watchdog)
      // Destrava: pausa e toca de novo; na terceira tentativa pula outra vez.
      send(frame, platform, 'pause')
      if (tries === 3) send(frame, platform, 'seek', start)
      send(frame, platform, 'volume', volumeRef.current)
      send(frame, platform, 'play')
    }, 1200)
    return () => clearInterval(watchdog)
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
