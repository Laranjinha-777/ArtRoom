import { isSupabaseConfigured } from '../lib/supabase.js'
import { signOut } from '../api/auth.js'
import { useSession } from '../hooks/useSession.js'
import { useProfile } from '../hooks/useProfile.js'

// Canto superior da TV, para quem está logado: "@usuario" (leva ao perfil),
// "Admin" para admins e Sair. Sem sessão, quem aparece são as fitas VhsTapes.
export default function AccountBar() {
  const session = useSession()
  const profile = useProfile(session)

  if (!isSupabaseConfigured || !session) return null

  return (
    <nav className="account-bar">
      <a href="/perfil" title="Seu perfil">@{profile?.username ?? '…'}</a>
      {profile?.role === 'admin' && <a href="/admin">Admin</a>}
      <button onClick={() => signOut()}>Sair</button>
    </nav>
  )
}
