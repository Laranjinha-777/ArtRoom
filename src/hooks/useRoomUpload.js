import { useCallback, useState } from 'react'
import { publishRoom } from '../api/rooms.js'

// Estado do envio: idle → saving → done | error.
export function useRoomUpload() {
  const [status, setStatus] = useState('idle')
  const [progress, setProgress] = useState('')
  const [error, setError] = useState(null)
  const [room, setRoom] = useState(null)

  const submit = useCallback(async (input) => {
    setStatus('saving')
    setError(null)
    try {
      setRoom(await publishRoom(input, setProgress))
      setStatus('done')
    } catch (e) {
      setError(e.message)
      setStatus('error')
    }
  }, [])

  return { status, progress, error, room, submit }
}
