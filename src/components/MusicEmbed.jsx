import { useEffect, useRef, useState } from 'react'

// Player embutido que o site controla por postMessage, sem carregar as
// bibliotecas de cada plataforma:
// - YouTube (IFrame API): pede eventos com "listening"; aceita playVideo
//   e setVolume (0–100).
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
    const func = { play: 'playVideo', pause: 'pauseVideo', volume: 'setVolume' }[command]
    target.postMessage(JSON.stringify({ event: 'command', func, args: value === undefined ? [] : [value] }), '*')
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
  const { platform } = embed

  useEffect(() => {
    setReady(false)
    const onMessage = (event) => {
      if (event.source !== frameRef.current?.contentWindow) return
      if (isReady(platform, parse(event.data))) setReady(true)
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
