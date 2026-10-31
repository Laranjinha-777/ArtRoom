import { isSupabaseConfigured } from '../lib/supabase.js'
import { signOut } from '../api/auth.js'
import { useSession } from '../hooks/useSession.js'
import { useProfile } from '../hooks/useProfile.js'

// Canto superior da TV: "Entrar" ou "@usuario" (leva ao perfil) · Sair, e
// "Admin" para admins.
export default function AccountBar() {
  const session = useSession()
  const profile = useProfile(session)

  if (!isSupabaseConfigured || session === undefined) return null

  return (
    <nav className="account-bar">
      {session ? (
        <>
          <a href="/perfil" title="Seu perfil">@{profile?.username ?? '…'}</a>
          {profile?.role === 'admin' && <a href="/admin">Admin</a>}
          <button onClick={() => signOut()}>Sair</button>
        </>
      ) : (
        <>
          <a href="/entrar">Entrar</a>
          <a href="/entrar?modo=cadastro">Criar conta</a>
        </>
      )}
    </nav>
  )
}
