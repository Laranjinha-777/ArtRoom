import { useEffect, useState } from 'react'
import { PROFILE_UPDATED_EVENT, getProfile } from '../api/auth.js'
import { isRejectedSession, recoverSession } from '../lib/supabase.js'

// Perfil (username, role, account_status, suspended_until, redes sociais)
// do usuário logado. undefined: ainda carregando; null: sem login ou não deu
// para ler. Se o Supabase recusar o login salvo, tenta renová-lo e, se não
// der, sai da conta neste navegador.
export function useProfile(session) {
  const [loaded, setLoaded] = useState({ userId: null, profile: null })
  const userId = session?.user?.id

  useEffect(() => {
    if (!userId) return
    let active = true
    const load = () =>
      getProfile(userId)
        .then((profile) => active && setLoaded({ userId, profile }))
        .catch((error) => {
          if (active) setLoaded({ userId, profile: null })
          if (isRejectedSession(error)) recoverSession()
        })
    load()
    window.addEventListener(PROFILE_UPDATED_EVENT, load)
    return () => {
      active = false
      window.removeEventListener(PROFILE_UPDATED_EVENT, load)
    }
  }, [userId])

  if (session === undefined) return undefined
  if (!userId) return null
  return loaded.userId === userId ? loaded.profile : undefined
}
