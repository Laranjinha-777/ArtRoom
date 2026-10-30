import { useEffect, useState } from 'react'
import { getProfile } from '../api/auth.js'

// Perfil (username, display_name, role, account_status, suspended_until)
// do usuário logado; null sem login.
export function useProfile(session) {
  const [profile, setProfile] = useState(null)
  const userId = session?.user?.id

  useEffect(() => {
    if (!userId) return setProfile(null)
    let active = true
    getProfile(userId)
      .then((p) => active && setProfile(p))
      .catch(() => active && setProfile(null))
    return () => {
      active = false
    }
  }, [userId])

  return profile
}
