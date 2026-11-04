import { useCallback, useEffect, useRef, useState } from 'react'
import { likeRoom, listLikedRooms, unlikeRoom } from '../api/likes.js'

const NOTICE_MS = 3000
const cacheKey = (userId) => `artroom:liked-rooms:${userId}`

function readCache(userId) {
  try {
    const saved = JSON.parse(localStorage.getItem(cacheKey(userId)))
    return Array.isArray(saved) ? saved : []
  } catch {
    return []
  }
}

function writeCache(userId, likedRooms) {
  try {
    localStorage.setItem(cacheKey(userId), JSON.stringify([...likedRooms]))
  } catch {
    // Sem storage (aba anônima etc.): o coração só espera a resposta do banco.
  }
}

// Curtidas de quem está logado, para a sala que está na TV. A lista completa
// vem do banco ao abrir o site, e uma cópia no navegador deixa o coração certo
// já na primeira imagem, ao voltar. Curtir atualiza a tela na hora e desfaz se
// o banco recusar. channel: canal atual (roomId, likes); session: a sessão.
export function useRoomLike(channel, session) {
  const userId = session?.user?.id
  const roomId = channel?.roomId
  const [likedRooms, setLikedRooms] = useState(() => new Set())
  const [countChanges, setCountChanges] = useState({}) // roomId → +1 ou -1 desta visita
  const [burst, setBurst] = useState(0)
  const [notice, setNotice] = useState(null) // null | 'login' | 'error'
  const pending = useRef(new Map()) // roomId → curtida pedida, ainda sem resposta
  const noticeTimer = useRef(null)

  const liked = Boolean(userId && likedRooms.has(roomId))
  const count = Math.max(0, (channel?.likes ?? 0) + (countChanges[roomId] ?? 0))

  useEffect(() => {
    setCountChanges({})
    if (!userId) return setLikedRooms(new Set())
    setLikedRooms(new Set(readCache(userId)))
    let active = true
    listLikedRooms(userId)
      .then((roomIds) => {
        if (!active) return
        // Curtidas ainda a caminho do banco valem mais que a lista.
        const next = new Set(roomIds)
        pending.current.forEach((value, id) => (value ? next.add(id) : next.delete(id)))
        setLikedRooms(next)
        writeCache(userId, next)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [userId])

  useEffect(() => () => clearTimeout(noticeTimer.current), [])

  const showNotice = (type) => {
    setNotice(type)
    clearTimeout(noticeTimer.current)
    noticeTimer.current = setTimeout(() => setNotice(null), NOTICE_MS)
  }

  const apply = (id, value, change) => {
    setLikedRooms((current) => {
      const next = new Set(current)
      if (value) next.add(id)
      else next.delete(id)
      writeCache(userId, next)
      return next
    })
    setCountChanges((current) => ({ ...current, [id]: (current[id] ?? 0) + change }))
  }

  const setLiked = useCallback(
    async (value) => {
      if (!roomId || pending.current.has(roomId)) return
      pending.current.set(roomId, value)
      apply(roomId, value, value ? 1 : -1)
      try {
        if (value) await likeRoom(roomId)
        else await unlikeRoom(roomId, userId)
      } catch {
        apply(roomId, !value, value ? -1 : 1)
        showNotice('error')
      } finally {
        pending.current.delete(roomId)
      }
    },
    [roomId, userId],
  )

  // Toque duplo: como no Instagram, só curte (nunca descurte).
  const like = useCallback(() => {
    if (session === undefined || !roomId) return
    if (!userId) return showNotice('login')
    setBurst((n) => n + 1)
    if (!liked) setLiked(true)
  }, [session, roomId, userId, liked, setLiked])

  // Toque no coração: curte ou descurte.
  const toggle = useCallback(() => {
    if (liked) return setLiked(false)
    like()
  }, [liked, like, setLiked])

  return { liked, count, burst, notice, like, toggle }
}
