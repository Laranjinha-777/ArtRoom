import { useCallback, useEffect, useRef, useState } from 'react'
import { isRoomLiked, likeRoom, unlikeRoom } from '../api/likes.js'

const NOTICE_MS = 3000

// Curtida da sala que está na TV. Atualiza a tela na hora e desfaz se o banco
// recusar. channel: canal atual (roomId, likes); session: sessão do usuário.
export function useRoomLike(channel, session) {
  const userId = session?.user?.id
  const roomId = channel?.roomId
  const [rooms, setRooms] = useState({}) // roomId → { liked, count }
  const [burst, setBurst] = useState(0)
  const [notice, setNotice] = useState(null) // null | 'login' | 'error'
  const pending = useRef(new Set())
  const noticeTimer = useRef(null)

  const known = rooms[roomId]
  const liked = Boolean(userId && known?.liked)
  const count = known?.count ?? channel?.likes ?? 0
  const baseCount = channel?.likes ?? 0

  useEffect(() => {
    if (!userId || !roomId) return
    let active = true
    isRoomLiked(roomId, userId)
      .then((value) => {
        if (!active || pending.current.has(roomId)) return
        setRooms((all) => (all[roomId] ? all : { ...all, [roomId]: { liked: value, count: baseCount } }))
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [roomId, userId, baseCount])

  useEffect(() => () => clearTimeout(noticeTimer.current), [])

  const showNotice = (type) => {
    setNotice(type)
    clearTimeout(noticeTimer.current)
    noticeTimer.current = setTimeout(() => setNotice(null), NOTICE_MS)
  }

  const setLiked = useCallback(
    async (next) => {
      if (!roomId || pending.current.has(roomId)) return
      const before = { liked, count }
      pending.current.add(roomId)
      setRooms((all) => ({ ...all, [roomId]: { liked: next, count: Math.max(0, count + (next ? 1 : -1)) } }))
      try {
        if (next) await likeRoom(roomId)
        else await unlikeRoom(roomId, userId)
      } catch {
        setRooms((all) => ({ ...all, [roomId]: before }))
        showNotice('error')
      } finally {
        pending.current.delete(roomId)
      }
    },
    [roomId, userId, liked, count],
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
