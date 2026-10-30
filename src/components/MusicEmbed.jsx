import { useEffect, useRef, useState } from 'react'

// Player embutido que o site controla por postMessage, sem carregar as
// bibliotecas de cada plataforma:
// - YouTube (IFrame API): pede eventos com "listening"; aceita playVideo,
//   setVolume (0–100) e mute/unMute. Alguns navegadores (Safari) começam
//   o vídeo mudo, e aí setVolume sozinho não faz som: por isso o unMute, e
//   o player é corrigido sempre que relata volume diferente do pedido.
// - SoundCloud (Widget API): avisa "ready"; aceita play e setVolume (0–100).
// - Spotify (embed): avisa "ready"; aceita resume e pause, mas não tem
//   volume. Volume 0 pausa; qualquer outro valor toca no volume dele.
//
// O play só vale depois de o visitante interagir com a página (regra de
// autoplay dos navegadores); quem monta este componente cuida disso.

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

function send(frame, platform, command, value) {
  const target = frame?.contentWindow
  if (!target) return
  if (platform === 'youtube') {
    const post = (func, args = []) => target.postMessage(JSON.stringify({ event: 'command', func, args }), '*')
    if (command === 'volume') {
      post('setVolume', [value])
      post(value > 0 ? 'unMute' : 'mute')
    } else {
      post(command === 'play' ? 'playVideo' : 'pauseVideo')
    }
  } else if (platform === 'soundcloud') {
    const method = { play: 'play', pause: 'pause', volume: 'setVolume' }[command]
    target.postMessage(JSON.stringify({ method, value }), 'https://w.soundcloud.com')
  } else if (command !== 'volume') {
    target.postMessage({ command: command === 'play' ? 'resume' : 'pause' }, 'https://open.spotify.com')
  }
}

export default function MusicEmbed({ embed, title, volume = 100, width, height, hidden = false }) {
  const frameRef = useRef(null)
  const [ready, setReady] = useState(false)
  const volumeRef = useRef(volume)
  volumeRef.current = volume
  const { platform } = embed

  useEffect(() => {
    setReady(false)
    let lastFix = 0
    const onMessage = (event) => {
      if (event.source !== frameRef.current?.contentWindow) return
      const message = parse(event.data)
      if (isReady(platform, message)) setReady(true)

      // O YouTube relata volume e mudo; se não bater com o pedido (vídeo
      // que começou mudo, loop que reiniciou), manda de novo.
      const info = platform === 'youtube' ? message?.info : null
      if (!info || (info.volume === undefined && info.muted === undefined)) return
      const wanted = volumeRef.current
      const wrongVolume = info.volume !== undefined && Math.abs(info.volume - wanted) > 1
      const wrongMute = info.muted !== undefined && info.muted !== (wanted === 0)
      if ((wrongVolume || wrongMute) && Date.now() - lastFix > 800) {
        lastFix = Date.now()
        send(frameRef.current, platform, 'volume', wanted)
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [embed.src, platform])

  useEffect(() => {
    if (!ready) return
    const frame = frameRef.current
    send(frame, platform, 'volume', volume)
    send(frame, platform, volume > 0 ? 'play' : 'pause')
  }, [ready, volume, platform])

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
