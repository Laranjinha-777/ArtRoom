import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import AccountBar from './components/AccountBar.jsx'
import ChannelInfo from './components/ChannelInfo.jsx'
import MusicEmbed from './components/MusicEmbed.jsx'
import Television from './components/Television.jsx'
import { useChannels } from './hooks/useChannels.js'
import { useRoomLike } from './hooks/useRoomLike.js'
import { useSession } from './hooks/useSession.js'
import { usePageVolume } from './hooks/usePageVolume.js'
import { loadAdsense } from './lib/adsense.js'
import { markRoomSeen } from './lib/channelOrder.js'
import { toEmbed } from './lib/music.js'

// Chiado entre canais. A música do canal novo começa no clique e, se já
// estava carregada (ver preloadEmbeds), toca junto com a arte ao fim dele.
const STATIC_MS = 280
const OSD_MS = 2500
// Imagens de canais próximos baixadas e decodificadas de antemão.
const IMAGE_PRELOAD_AROUND = 2
// Faltando estes canais para o fim do que já veio, busca o próximo lote.
const LOAD_AHEAD = 3

// No iPhone/iPad nenhum site muda o volume de áudio: vale o do aparelho.
const IS_IOS =
  /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

const embedFor = (art) => (art?.music?.url ? toEmbed(art.music.url, art.music.start_seconds ?? 0) : null)

// initialSlug: sala pedida pelo link /tv/<slug>; a TV abre nela.
export default function App({ initialSlug = null }) {
  const { channels: arts, status, hasMore, loadMore } = useChannels(initialSlug)
  const session = useSession()
  const [channel, setChannel] = useState(0)
  // Canal pedido: muda no clique; channel (o que está na tela) muda depois
  // do chiado.
  const [target, setTarget] = useState(0)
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
    setTarget(next)
    timers.current.push(
      setTimeout(() => {
        setChannel(next)
        setSwitching(false)
      }, STATIC_MS),
      setTimeout(() => setShowOsd(false), STATIC_MS + OSD_MS),
    )
  }, [])

  const count = arts.length
  // No fim dos canais carregados, busca mais antes de voltar ao primeiro.
  const next = useCallback(async () => {
    if (target + 1 < count) return tuneTo(target + 1)
    const added = hasMore ? await loadMore().catch(() => 0) : 0
    if (added) tuneTo(target + 1)
    else if (count > 1) tuneTo(0)
  }, [target, count, hasMore, loadMore, tuneTo])
  const prev = useCallback(() => count > 1 && tuneTo((target - 1 + count) % count), [target, count, tuneTo])
  const select = useCallback((i) => i !== target && tuneTo(i), [target, tuneTo])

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
  const clampIndex = (i) => Math.min(i, Math.max(count - 1, 0))
  const tuned = clampIndex(channel)
  const current = arts[tuned]
  const roomLike = useRoomLike(current, session)
  // A música segue o canal pedido, não o da tela: começa já no clique.
  const tunedTarget = clampIndex(target)
  const playing = arts[tunedTarget]
  const embed = useMemo(() => embedFor(playing), [playing])
  const nowPlaying = embed && power ? { title: playing.music.title, platform: embed.platform } : null

  // Players montados: o do canal pedido e o do próximo (carregado e calado,
  // para "canal +" tocar na hora). Só dois: com três ou mais players do
  // YouTube na página, os novos travavam em "carregando" e os canais
  // ficavam sem música (testado). Quem sai do conjunto é desmontado e libera
  // a conexão. A chave é o src, então o próximo vira o atual sem recarregar.
  const preloadEmbeds = useMemo(() => {
    if (!count) return []
    const seen = new Map()
    for (const index of [tunedTarget, (tunedTarget + 1) % count]) {
      const art = arts[index]
      const e = embedFor(art)
      if (e && !seen.has(e.src)) seen.set(e.src, { embed: e, title: art.music.title })
    }
    // Ordem fixa (pelo src): o navegador recarrega um iframe que muda de
    // lugar na página, e aí a música perderia o que já tinha carregado.
    return [...seen.values()].sort((a, b) => (a.embed.src < b.embed.src ? -1 : 1))
  }, [arts, count, tunedTarget])

  // Um player que tocou com som e saiu de cena é recriado do zero (nova
  // chave) em vez de ficar pausado montado: deixado assim, ele travava os
  // outros players do YouTube em "carregando".
  const activeSrc = power && soundOn ? (embed?.src ?? null) : null
  const [generations, setGenerations] = useState({})
  const previousActive = useRef(null)
  useEffect(() => {
    const before = previousActive.current
    previousActive.current = activeSrc
    if (before && before !== activeSrc) setGenerations((g) => ({ ...g, [before]: (g[before] ?? 0) + 1 }))
  }, [activeSrc])

  // Perto do fim dos canais carregados, já traz as próximas salas.
  useEffect(() => {
    if (hasMore && count - tunedTarget <= LOAD_AHEAD) loadMore().catch(() => {})
  }, [hasMore, count, tunedTarget, loadMore])

  // Imagens dos canais próximos já baixadas e decodificadas.
  const imageCache = useRef(new Map())
  useEffect(() => {
    if (!count) return
    for (let d = -IMAGE_PRELOAD_AROUND; d <= IMAGE_PRELOAD_AROUND; d++) {
      const art = arts[(tunedTarget + d + count) % count]
      if (!art || imageCache.current.has(art.src)) continue
      const img = new Image()
      img.decoding = 'async'
      img.src = art.src
      img.decode?.().catch(() => {})
      imageCache.current.set(art.src, img)
    }
  }, [arts, count, tunedTarget])
  const soundNote = IS_IOS ? 'No iPhone/iPad o volume é o dos botões do aparelho.' : null

  useEffect(() => {
    if (slugApplied || status === 'loading') return
    const index = arts.findIndex((art) => art.slug === initialSlug)
    if (index >= 0) {
      setChannel(index)
      setTarget(index)
    }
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
    markRoomSeen(currentSlug)
    document.title = `${current.title} · ArtRoom`
  }, [currentSlug, current?.title])

  // Anúncios só depois que uma sala de verdade está na tela.
  const hasContent = Boolean(currentSlug)
  useEffect(() => {
    if (hasContent) loadAdsense()
  }, [hasContent])

  // Atalhos: setas trocam de canal, P liga/desliga.
  useEffect(() => {
    const onKey = (e) => {
      if (e.target instanceof Element && e.target.closest('input, textarea, [role="slider"]')) return
      if (e.key.toLowerCase() === 'p') return togglePower()
      if (!power) return
      // A página agora rola (texto embaixo da TV): a seta troca de canal sem rolar.
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
        e.preventDefault()
        next()
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
        e.preventDefault()
        prev()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [power, next, prev, togglePower])

  return (
    <>
    <main className={`room room--glow ${power ? '' : 'is-off'}`}>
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
          askForSound={!soundOn && !mutedByUser.current && Boolean(embed)}
          like={{
            liked: roomLike.liked,
            count: roomLike.count,
            burst: roomLike.burst,
            notice: roomLike.notice,
            onLike: roomLike.like,
            onToggle: roomLike.toggle,
          }}
        />
        <aside className="stage__side" aria-hidden="true" />
      </div>
      {power &&
        preloadEmbeds.map(({ embed: e, title }) => (
          <MusicEmbed
            key={`${e.src}#${generations[e.src] ?? 0}`}
            embed={e}
            title={title}
            volume={volume}
            active={e.src === activeSrc}
            width={200}
            height={200}
            hidden
          />
        ))}
      {/* Rodapé fora do fluxo, para a TV ficar no centro exato da tela. */}
      <footer className="room__footer">
        {missingSlug && <p className="hint hint--warn">Esse canal não está mais no ar. Sintonizamos outro.</p>}
        <p className="hint">← → trocam de canal · P liga/desliga</p>
        <p className="hint hint--links">
          <a href="/sobre">Sobre</a> · <a href="/privacidade">Privacidade</a>
        </p>
      </footer>
    </main>
    <ChannelInfo />
    </>
  )
}
