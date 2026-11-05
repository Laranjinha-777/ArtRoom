import { isSupabaseConfigured } from '../lib/supabase.js'
import { signOut } from '../api/auth.js'
import { useSession } from '../hooks/useSession.js'
import { useProfile } from '../hooks/useProfile.js'
import Skeleton from './Skeleton.jsx'

// Canto superior da TV, para quem está logado: "@usuario" (leva ao perfil),
// "Admin" para admins e Sair.
export default function AccountBar() {
  const session = useSession()
  const profile = useProfile(session)

  if (!isSupabaseConfigured || !session) return null

  return (
    <nav className="account-bar">
      <a href="/perfil" title="Seu perfil">
        {profile === undefined ? <Skeleton className="skeleton--small" width="80px" /> : `@${profile?.username ?? '?'}`}
      </a>
      {profile?.role === 'admin' && <a href="/admin">Admin</a>}
      <button onClick={() => signOut()}>Sair</button>
    </nav>
  )
}
