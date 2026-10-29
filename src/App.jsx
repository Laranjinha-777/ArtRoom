import { useCallback, useEffect, useRef, useState } from 'react'
import AccountBar from './components/AccountBar.jsx'
import Television from './components/Television.jsx'
import { arts } from './data/arts.js'

const STATIC_MS = 450
const OSD_MS = 2500

export default function App() {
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

  const next = useCallback(() => tuneTo((channel + 1) % arts.length), [channel, tuneTo])
  const prev = useCallback(() => tuneTo((channel - 1 + arts.length) % arts.length), [channel, tuneTo])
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

  // Atalhos: setas trocam de canal, números vão direto, P liga/desliga.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key.toLowerCase() === 'p') return togglePower()
      if (!power) return
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') next()
      else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') prev()
      else {
        const n = Number(e.key)
        if (n >= 1 && n <= arts.length) select(n - 1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [power, next, prev, select, togglePower])

  return (
    <main className="room">
      <AccountBar />
      <Television
        arts={arts}
        channel={channel}
        power={power}
        switching={switching}
        showOsd={showOsd}
        onNext={next}
        onPrev={prev}
        onSelect={select}
        onTogglePower={togglePower}
      />
      <p className="hint">← → trocam de canal · 1–{arts.length} vão direto · P liga/desliga</p>
      <a className="hint hint--link" href="/publicar">+ Publicar uma sala</a>
    </main>
  )
}
