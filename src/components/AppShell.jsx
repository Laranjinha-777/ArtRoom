import { signOut } from '../api/auth.js'
import { useProfile } from '../hooks/useProfile.js'
import { useSession } from '../hooks/useSession.js'
import Static from './Static.jsx'

// Moldura das páginas da conta (/perfil e /admin), no mesmo estilo do
// login: coluna de madeira com a telinha da marca e o menu, e o conteúdo
// à direita. No celular a coluna vira uma barra no topo.
export default function AppShell({ active, title, subtitle, actions, children }) {
  const session = useSession()
  const profile = useProfile(session)
  const isAdmin = profile?.role === 'admin'

  const links = [
    { id: 'tv', href: '/', icon: '📺', label: 'TV' },
    { id: 'destaques', href: '/destaques', icon: '★', label: 'Destaques' },
    { id: 'perfil', href: '/perfil', icon: '👤', label: 'Perfil', needsLogin: true },
    { id: 'publicar', href: '/publicar', icon: '＋', label: 'Publicar sala', needsLogin: true },
    { id: 'admin', href: '/admin', icon: '🛡', label: 'Admin', adminOnly: true },
  ].filter((link) => (!link.needsLogin || session) && (!link.adminOnly || isAdmin))

  return (
    <div className="shell">
      <aside className="shell__side">
        <a className="shell__brand" href="/" aria-label="ArtRoom, voltar para a TV">
          <span className="shell__crt" aria-hidden="true">
            <Static />
            <span className="shell__logo">ArtRoom</span>
            <span className="tv__scanlines" />
          </span>
        </a>

        <nav className="shell__nav" aria-label="Menu">
          {links.map((link) => (
            <a
              key={link.id}
              href={link.href}
              className={`shell__link ${active === link.id ? 'is-active' : ''}`}
              aria-current={active === link.id ? 'page' : undefined}
            >
              <span className="shell__icon" aria-hidden="true">{link.icon}</span>
              {link.label}
            </a>
          ))}
        </nav>

        {session && (
          <div className="shell__account">
            <span className="shell__avatar" aria-hidden="true">
              {(profile?.username ?? '?').charAt(0).toUpperCase()}
            </span>
            <span className="shell__who">
              <strong>@{profile?.username ?? '…'}</strong>
              <small>{isAdmin ? 'Administrador' : 'Artista'}</small>
            </span>
            <button className="shell__signout" onClick={() => signOut().then(() => window.location.assign('/'))}>
              Sair
            </button>
          </div>
        )}
      </aside>

      <main className="shell__main">
        <header className="shell__head">
          <div>
            <h1 className="shell__title">{title}</h1>
            {subtitle && <p className="shell__subtitle">{subtitle}</p>}
          </div>
          {actions && <div className="shell__actions">{actions}</div>}
        </header>
        {children}
      </main>
    </div>
  )
}

// Cartão de conteúdo dentro do AppShell.
export function Panel({ title, description, aside, children, className = '' }) {
  return (
    <section className={`panel ${className}`}>
      {(title || aside) && (
        <header className="panel__head">
          <div>
            {title && <h2 className="panel__title">{title}</h2>}
            {description && <p className="panel__description">{description}</p>}
          </div>
          {aside}
        </header>
      )}
      {children}
    </section>
  )
}
