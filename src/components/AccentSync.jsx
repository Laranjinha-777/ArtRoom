import { useEffect } from 'react'
import { useProfile } from '../hooks/useProfile.js'
import { useSession } from '../hooks/useSession.js'
import { applyAccent } from '../lib/accent.js'

// Mantém o site na cor escolhida por quem está logado. Sem conta, ou sem
// permissão de cor, volta para o verde.
export default function AccentSync() {
  const session = useSession()
  const profile = useProfile(session)

  useEffect(() => {
    if (session === undefined || (session && profile === undefined)) return
    const allowed = profile && profile.color_access !== 'none'
    applyAccent(allowed ? profile.accent_color : null)
  }, [session, profile])

  return null
}
