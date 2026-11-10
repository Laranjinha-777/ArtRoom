import { useEffect, useId, useRef, useState } from 'react'
import { signOut } from '../api/auth.js'
import { accentVars } from '../lib/accent.js'
import { useProfile } from '../hooks/useProfile.js'
import { useSession } from '../hooks/useSession.js'
import Avatar from './Avatar.jsx'
import Skeleton from './Skeleton.jsx'
import Static from './Static.jsx'
import { GhostTape } from './VhsTapes.jsx'

// Moldura das páginas da conta (destaques, perfil e admin). À esquerda, uma
// estante de madeira: a TV com a marca, o menu em fitas VHS empilhadas e a
// foto da conta num porta-retrato. No celular a estante vira uma barra no topo.
// accent: cor do dono da página, que vale só nela (perfil de outra pessoa).
export default function AppShell({ active, title, subtitle, actions, crt = false, accent = null, children }) {
  const session = useSession()
  const profile = useProfile(session)
  const isAdmin = profile?.role === 'admin'

  const links = [
    { id: 'tv', href: '/', label: 'TV', tone: 'green' },
    { id: 'destaques', href: '/destaques', label: 'Destaques', tone: 'gold' },
    { id: 'perfil', href: '/perfil', label: 'Perfil', tone: 'red', needsLogin: true },
    { id: 'publicar', href: '/publicar', label: 'Publicar sala', tone: 'blue', needsLogin: true },
    { id: 'admin', href: '/admin', label: 'Admin', tone: 'purple', adminOnly: true },
  ].filter((link) => (!link.needsLogin || session) && (!link.adminOnly || isAdmin))
  // Fitas que ainda dependem de saber quem está logado.
  const ghostTapes = session === undefined ? 2 : session && profile === undefined ? 1 : 0

  return (
    <div className={`shell ${crt ? 'crt-room' : ''}`} style={accentVars(accent)}>
      <aside className="shelf">
        <div className="shelf__bay shelf__bay--tv">
          <a className="shelf__tv" href="/" aria-label="ArtRoom, voltar para a TV">
            <span className="shelf__crt" aria-hidden="true">
              <Static />
              <span className="shelf__logo">ArtRoom</span>
              <span className="tv__scanlines" />
            </span>
            <span className="shelf__tv-controls" aria-hidden="true">
              <span className="shelf__tv-knob" />
              <span className="shelf__tv-knob" />
              <span className="shelf__tv-vent" />
            </span>
          </a>
        </div>

        <nav className="shelf__bay shelf__bay--tapes" aria-label="Menu">
          {links.map((link) => (
            <a
              key={link.id}
              href={link.href}
              className={`tape tape--${link.tone} ${active === link.id ? 'is-active' : ''}`}
              aria-current={active === link.id ? 'page' : undefined}
            >
              <span className="tape__spine">
                <span className="tape__label">{link.label}</span>
              </span>
            </a>
          ))}
          {Array.from({ length: ghostTapes }, (_, i) => (
            <GhostTape key={i} />
          ))}
        </nav>

        <div className="shelf__bay shelf__bay--frame">
          {session === undefined && (
            <div className="shelf__account" aria-hidden="true">
              <span className="shelf__frame">
                <span className="shelf__photo skeleton" />
              </span>
            </div>
          )}
          {session && <AccountFrame profile={profile} isAdmin={isAdmin} />}
        </div>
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
        <footer className="shell__footer">
          <a href="/sobre">Sobre</a> · <a href="/termos">Termos</a> · <a href="/privacidade">Privacidade</a>
        </footer>
      </main>
    </div>
  )
}

// Porta-retrato com a foto da conta. O nome e o Sair só aparecem ao clicar.
function AccountFrame({ profile, isAdmin }) {
  const [open, setOpen] = useState(false)
  const wrapper = useRef(null)
  const button = useRef(null)
  const menuId = useId()

  useEffect(() => {
    if (!open) return
    const closeOutside = (event) => {
      if (!wrapper.current?.contains(event.target)) setOpen(false)
    }
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      button.current?.focus()
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  return (
    <div className="shelf__account" ref={wrapper}>
      <button
        ref={button}
        type="button"
        className="shelf__frame"
        aria-label={profile?.username ? `Menu da conta @${profile.username}` : 'Menu da conta'}
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
      >
        {profile === undefined ? (
          <span className="shelf__photo skeleton" />
        ) : (
          <Avatar className="shelf__photo" username={profile?.username} path={profile?.avatar_path} />
        )}
      </button>

      <div className="shelf__menu" id={menuId} hidden={!open}>
        {profile === undefined ? (
          <>
            <Skeleton className="skeleton--text" width="80%" />
            <Skeleton className="skeleton--small" width="55%" />
          </>
        ) : (
          <>
            <strong>@{profile?.username ?? '?'}</strong>
            <small>{isAdmin ? 'Administrador' : 'Artista'}</small>
          </>
        )}
        <button type="button" onClick={() => signOut().then(() => window.location.assign('/'))}>
          Sair
        </button>
      </div>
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
