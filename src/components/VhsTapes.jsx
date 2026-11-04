import { useSession } from '../hooks/useSession.js'
import { isSupabaseConfigured } from '../lib/supabase.js'

const GUEST_TAPES = [
  { href: '/entrar', label: 'Entrar', tone: 'red' },
  { href: '/entrar?modo=cadastro', label: 'Registrar', tone: 'blue' },
]

const MEMBER_TAPES = [
  { href: '/perfil', label: 'Perfil', tone: 'red' },
  { href: '/publicar', label: 'Publicar sala', tone: 'blue' },
]

// Fitas VHS deitadas em cima da TV. Visitante: entrar e registrar. Logado:
// as mesmas fitas viram perfil e publicar sala.
export default function VhsTapes() {
  const session = useSession()
  if (!isSupabaseConfigured || session === undefined) return null

  return (
    <nav className="tapes" aria-label="Sua conta">
      {(session ? MEMBER_TAPES : GUEST_TAPES).map(({ href, label, tone }) => (
        <a key={href} className={`tape tape--${tone}`} href={href}>
          <span className="tape__spine">
            <span className="tape__label">{label}</span>
          </span>
        </a>
      ))}
    </nav>
  )
}
