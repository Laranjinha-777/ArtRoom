import { useSession } from '../hooks/useSession.js'
import { isSupabaseConfigured } from '../lib/supabase.js'

const TAPES = [
  { href: '/entrar', label: 'Entrar', tone: 'red' },
  { href: '/entrar?modo=cadastro', label: 'Registrar', tone: 'blue' },
]

// Fitas VHS deitadas em cima da TV: são os links de entrar e registrar de
// quem ainda não tem sessão. Logado, a barra de conta assume esse papel.
export default function VhsTapes() {
  const session = useSession()
  if (!isSupabaseConfigured || session !== null) return null

  return (
    <nav className="tapes" aria-label="Sua conta">
      {TAPES.map(({ href, label, tone }) => (
        <a key={href} className={`tape tape--${tone}`} href={href}>
          <span className="tape__top" aria-hidden="true" />
          <span className="tape__spine">
            <span className="tape__label">{label}</span>
          </span>
        </a>
      ))}
    </nav>
  )
}
