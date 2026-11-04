import { useEffect, useState } from 'react'
import { PROFILE_UPDATED_EVENT, getProfile } from '../api/auth.js'
import { isRejectedSession, recoverSession } from '../lib/supabase.js'

// Perfil (username, role, account_status, suspended_until, redes sociais)
// do usuário logado; null sem login. Se o Supabase recusar o login salvo,
// tenta renová-lo e, se não der, sai da conta neste navegador.
export function useProfile(session) {
  const [profile, setProfile] = useState(null)
  const userId = session?.user?.id

  useEffect(() => {
    if (!userId) return setProfile(null)
    let active = true
    const load = () =>
      getProfile(userId)
        .then((p) => active && setProfile(p))
        .catch((error) => {
          if (active) setProfile(null)
          if (isRejectedSession(error)) recoverSession()
        })
    load()
    window.addEventListener(PROFILE_UPDATED_EVENT, load)
    return () => {
      active = false
      window.removeEventListener(PROFILE_UPDATED_EVENT, load)
    }
  }, [userId])

  return profile
}
