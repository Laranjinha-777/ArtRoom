import { useEffect, useState } from 'react'
import { getChannels } from '../api/rooms.js'
import { isSupabaseConfigured } from '../lib/supabase.js'

// Artes publicadas que a TV sintoniza. status: 'loading' | 'ready' | 'error'.
export function useChannels() {
  const [channels, setChannels] = useState([])
  const [status, setStatus] = useState(isSupabaseConfigured ? 'loading' : 'ready')

  useEffect(() => {
    if (!isSupabaseConfigured) return
    let active = true
    getChannels()
      .then((list) => {
        if (!active) return
        setChannels(list)
        setStatus('ready')
      })
      .catch(() => active && setStatus('error'))
    return () => {
      active = false
    }
  }, [])

  return { channels, status }
}
