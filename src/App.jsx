import { useCallback, useEffect, useRef, useState } from 'react'
import AccountBar from './components/AccountBar.jsx'
import Television from './components/Television.jsx'
import { useChannels } from './hooks/useChannels.js'

const STATIC_MS = 450
const OSD_MS = 2500

export default function App() {
  const { channels: arts, status } = useChannels()
  const [channel, setChannel] = useState(0)
  const [power, setPower] = useState(true)
  const [switching, setSwitching] = useState(false)
  const [showOsd, setShowOsd] = useState(true)
  const timers = useRef([])

  const clearTimers = () => {
    timers.current.forEach(clearTimeout)
    timers.current = []
  }

  // Chiado rápido, troca a arte e mostra o número do canal por alguns segundos.
  const tuneTo = useCallback((next) => {
    clearTimers()
    setSwitching(true)
    setShowOsd(true)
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

  // Atalhos: setas trocam de canal, P liga/desliga.
  useEffect(() => {
    const onKey = (e) => {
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
      <Television
        arts={arts}
        status={status}
        channel={Math.min(channel, Math.max(count - 1, 0))}
        power={power}
        switching={switching}
        showOsd={showOsd}
        onNext={next}
        onPrev={prev}
        onTogglePower={togglePower}
      />
      <p className="hint">← → trocam de canal · P liga/desliga</p>
      <a className="hint hint--link" href="/publicar">+ Publicar uma sala</a>
    </main>
  )
}
