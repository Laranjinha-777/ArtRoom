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

const HIGHLIGHTS_TAPE = { href: '/destaques', label: 'Destaques', tone: 'gold' }

function Tape({ href, label, tone }) {
  return (
    <a className={`tape tape--${tone}`} href={href}>
      <span className="tape__spine">
        <span className="tape__label">{label}</span>
      </span>
    </a>
  )
}

// Fita sem etiqueta, enquanto ainda não se sabe se há alguém logado.
export function GhostTape() {
  return (
    <span className="tape tape--ghost" aria-hidden="true">
      <span className="tape__spine">
        <span className="tape__label skeleton" />
      </span>
    </span>
  )
}

// Fitas VHS deitadas em cima da TV. Visitante: entrar e registrar. Logado:
// as mesmas fitas viram perfil e publicar sala. Destaques fica por cima das
// duas, para todos.
export default function VhsTapes() {
  const session = useSession()
  if (!isSupabaseConfigured) return null

  return (
    <nav className="tapes" aria-label="Sua conta">
      <Tape {...HIGHLIGHTS_TAPE} />
      <div className="tapes__row">
        {session === undefined ? (
          <>
            <GhostTape />
            <GhostTape />
          </>
        ) : (
          (session ? MEMBER_TAPES : GUEST_TAPES).map((tape) => <Tape key={tape.href} {...tape} />)
        )}
      </div>
    </nav>
  )
}
