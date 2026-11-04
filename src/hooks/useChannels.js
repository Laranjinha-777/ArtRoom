import { useCallback, useEffect, useRef, useState } from 'react'
import { getChannelsForRooms, listPublishedRooms } from '../api/rooms.js'
import { orderRooms } from '../lib/channelOrder.js'
import { isSupabaseConfigured } from '../lib/supabase.js'

// Salas carregadas de cada vez: a TV só baixa os dados de uma sala quando
// ela está para entrar na fila de canais.
const BATCH_SIZE = 6

// Canais da TV, montados aos poucos. Primeiro vem a lista de todas as salas
// publicadas, já na ordem aleatória; os dados de cada uma chegam em lotes,
// conforme se troca de canal (loadMore). initialSlug: sala que vem primeiro.
// status: 'loading' | 'ready' | 'error'.
export function useChannels(initialSlug = null) {
  const [channels, setChannels] = useState([])
  const [status, setStatus] = useState(isSupabaseConfigured ? 'loading' : 'ready')
  const [hasMore, setHasMore] = useState(false)
  const queue = useRef([])
  const inFlight = useRef(null)
  const started = useRef(false)

  // Devolve quantos canais entraram. Um lote que falhar volta para a fila.
  const loadMore = useCallback(() => {
    if (inFlight.current) return inFlight.current
    inFlight.current = (async () => {
      let added = 0
      while (!added && queue.current.length) {
        const batch = queue.current.splice(0, BATCH_SIZE)
        try {
          const list = await getChannelsForRooms(batch)
          added = list.length
          if (added) setChannels((current) => [...current, ...list])
        } catch (error) {
          queue.current.unshift(...batch)
          throw error
        }
      }
      setHasMore(queue.current.length > 0)
      return added
    })().finally(() => {
      inFlight.current = null
    })
    return inFlight.current
  }, [])

  useEffect(() => {
    if (!isSupabaseConfigured || started.current) return
    started.current = true
    listPublishedRooms()
      .then((rooms) => {
        const ordered = orderRooms(rooms).map((room) => room.slug)
        const first = ordered.indexOf(initialSlug)
        if (first > 0) ordered.unshift(ordered.splice(first, 1)[0])
        queue.current = ordered
        return loadMore()
      })
      .then(() => setStatus('ready'))
      .catch(() => setStatus('error'))
  }, [initialSlug, loadMore])

  return { channels, status, hasMore, loadMore }
}
