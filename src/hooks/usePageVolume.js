import { useCallback, useState } from 'react'

const KEY = 'artroom:volume'
const DEFAULT_VOLUME = 70

function readVolume() {
  try {
    const saved = Number(localStorage.getItem(KEY))
    return localStorage.getItem(KEY) !== null && saved >= 0 && saved <= 100 ? saved : DEFAULT_VOLUME
  } catch {
    return DEFAULT_VOLUME
  }
}

// Volume da página (0–100), lembrado neste navegador.
export function usePageVolume() {
  const [volume, setVolumeState] = useState(readVolume)

  const setVolume = useCallback((value) => {
    const next = Math.max(0, Math.min(100, Math.round(value)))
    setVolumeState(next)
    try {
      localStorage.setItem(KEY, String(next))
    } catch {
      // Sem storage (aba anônima etc.): o volume vale só nesta visita.
    }
  }, [])

  return [volume, setVolume]
}
