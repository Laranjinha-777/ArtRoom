import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import AccountBar from './components/AccountBar.jsx'
import MusicEmbed from './components/MusicEmbed.jsx'
import ShareLinkButton, { channelUrl } from './components/ShareLinkButton.jsx'
import Television from './components/Television.jsx'
import { useChannels } from './hooks/useChannels.js'
import { usePageVolume } from './hooks/usePageVolume.js'
import { toEmbed } from './lib/music.js'

const STATIC_MS = 450
const OSD_MS = 2500

// No iPhone/iPad nenhum site muda o volume de áudio: vale o do aparelho.
const IS_IOS =
  /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

// initialSlug: sala pedida pelo link /tv/<slug>; a TV abre nela.
export default function App({ initialSlug = null }) {
  const { channels: arts, status } = useChannels()
  const [channel, setChannel] = useState(0)
  const [slugApplied, setSlugApplied] = useState(!initialSlug)
  const [missingSlug, setMissingSlug] = useState(false)
  const [power, setPower] = useState(true)
  const [switching, setSwitching] = useState(false)
  const [showOsd, setShowOsd] = useState(true)
  const timers = useRef([])
  const [volume, setVolume] = usePageVolume()
  // O navegador só deixa tocar som depois de uma interação com a página;
  // o primeiro clique ou tecla liga o som, a menos que o visitante tenha
  // desligado o som (ou mexido num controle de som, que decide sozinho).
  const [soundOn, setSoundOn] = useState(false)
  const mutedByUser = useRef(false)

  const clearTimers = () => {
    timers.current.forEach(clearTimeout)
    timers.current = []
  }

  // Chiado rápido, troca a arte e mostra o número do canal por alguns segundos.
  const tuneTo = useCallback((next) => {
    clearTimers()
    setSwitching(true)
    setShowOsd(true)
    setMissingSlug(false)
    timers.current.push(
      setTimeout(() => {
        setChannel(next)
        setSwitching(false)
      }, STATIC_MS),
      setTimeout(() => setShowOsd(false), STATIC_MS + OSD_MS),
    )
  }, [])

  const count = arts.length
  const next = useCallback(() => count > 1 && tuneTo((channel + 1) % count), [channel, count, tuneTo])
  const prev = useCallback(() => count > 1 && tuneTo((channel - 1 + count) % count), [channel, count, tuneTo])
  const select = useCallback((i) => i !== channel && tuneTo(i), [channel, tuneTo])

  const togglePower = useCallback(() => {
    if (power) clearTimers()
    else tuneTo(channel)
    setPower(!power)
  }, [power, channel, tuneTo])

  useEffect(() => {
    const t = setTimeout(() => setShowOsd(false), OSD_MS)
    return () => {
      clearTimeout(t)
      clearTimers()
    }
  }, [])

  useEffect(() => {
    const onFirstGesture = (e) => {
      if (e.target instanceof Element && e.target.closest('.sound-control')) return
      if (!mutedByUser.current) setSoundOn(true)
      window.removeEventListener('pointerdown', onFirstGesture)
      window.removeEventListener('keydown', onFirstGesture)
    }
    window.addEventListener('pointerdown', onFirstGesture)
    window.addEventListener('keydown', onFirstGesture)
    return () => {
      window.removeEventListener('pointerdown', onFirstGesture)
      window.removeEventListener('keydown', onFirstGesture)
    }
  }, [])

  const toggleSound = () => {
    mutedByUser.current = soundOn
    setSoundOn(!soundOn)
  }

  const changeVolume = (value) => {
    setVolume(value)
    if (value > 0 && !soundOn) {
      mutedByUser.current = false
      setSoundOn(true)
    }
  }

  // A lista pode encolher depois de carregada; não sintoniza além do fim.
  const tuned = Math.min(channel, Math.max(count - 1, 0))
  const current = arts[tuned]
  const musicUrl = current?.music?.url
  const musicStart = current?.music?.start_seconds ?? 0
  const embed = useMemo(() => (musicUrl ? toEmbed(musicUrl, musicStart) : null), [musicUrl, musicStart])
  const nowPlaying = embed && power ? { title: current.music.title, platform: embed.platform } : null
  let soundNote = null
  if (IS_IOS) soundNote = 'No iPhone/iPad o volume é o dos botões do aparelho.'
  else if (embed?.platform === 'spotify') soundNote = 'O Spotify não deixa o site mudar o volume: use o do computador.'

  useEffect(() => {
    if (slugApplied || status === 'loading') return
    const index = arts.findIndex((art) => art.slug === initialSlug)
    if (index >= 0) setChannel(index)
    setMissingSlug(index < 0)
    setSlugApplied(true)
  }, [slugApplied, status, arts, initialSlug])

  // Cada sala tem seu endereço: ao trocar de canal, a barra de endereço
  // passa a mostrar /tv/<slug> (sem encher o histórico do navegador).
  const currentSlug = slugApplied ? current?.slug : null
  useEffect(() => {
    if (!currentSlug) return
    const path = `/tv/${currentSlug}`
    if (window.location.pathname !== path) window.history.replaceState(null, '', path)
    document.title = `${current.title} · ArtRoom`
  }, [currentSlug, current?.title])

  // Atalhos: setas trocam de canal, P liga/desliga.
  useEffect(() => {
    const onKey = (e) => {
      if (e.target instanceof Element && e.target.closest('input, textarea, [role="slider"]')) return
      if (e.key.toLowerCase() === 'p') return togglePower()
      if (!power) return
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') next()
      else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') prev()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [power, next, prev, togglePower])

  return (
    <main className="room">
      <AccountBar />
      <div className="stage">
        {/* Laterais reservadas para anúncios. O nome não tem "ad" de
            propósito: bloqueadores de anúncio escondem essas classes. */}
        <aside className="stage__side" aria-hidden="true" />
        <Television
          arts={arts}
          status={status}
          channel={tuned}
          power={power}
          switching={switching}
          showOsd={showOsd}
          onNext={next}
          onSelect={select}
          onTogglePower={togglePower}
          volume={volume}
          onVolume={changeVolume}
          volumeLocked={IS_IOS}
          soundOn={soundOn}
          onToggleSound={toggleSound}
          nowPlaying={nowPlaying}
          soundNote={soundNote}
        />
        <aside className="stage__side" aria-hidden="true" />
      </div>
      {embed && power && soundOn && (
        <MusicEmbed key={embed.src} embed={embed} title={current.music.title} volume={volume} width={200} height={200} hidden />
      )}
      {/* Rodapé fora do fluxo, para a TV ficar no centro exato da tela. */}
      <footer className="room__footer">
        {missingSlug && <p className="hint hint--warn">Esse canal não está mais no ar. Sintonizamos outro.</p>}
        <p className="hint">
          ← → trocam de canal · P liga/desliga ·{' '}
          {currentSlug && (
            <>
              <ShareLinkButton className="hint--link hint--button" url={channelUrl(currentSlug)} title={current.title} /> ·{' '}
            </>
          )}
          <a className="hint--link" href="/publicar">+ Publicar uma sala</a>
        </p>
      </footer>
    </main>
  )
}
