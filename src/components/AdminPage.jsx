import { useCallback, useEffect, useMemo, useState } from 'react'
import { deleteRoom, listAllRooms, listUsers, setAccountStatus } from '../api/admin.js'
import { useProfile } from '../hooks/useProfile.js'
import { useSession } from '../hooks/useSession.js'
import { isSupabaseConfigured } from '../lib/supabase.js'

const SUSPENSION_DAYS = [1, 7, 30]
const ROOM_FILTERS = {
  all: 'Todas',
  published: 'Publicadas',
  draft: 'Rascunhos',
  banned: 'Banidas',
  inactive: 'De contas suspensas/banidas',
}

const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—'

// Suspensão vencida vale como conta ativa (o banco pensa igual).
function effectiveStatus(account) {
  if (account?.account_status === 'suspended' && new Date(account.suspended_until) <= new Date()) return 'active'
  return account?.account_status ?? 'active'
}

export default function AdminPage() {
  const session = useSession()
  const profile = useProfile(session)
  const [tab, setTab] = useState('rooms')

  if (!isSupabaseConfigured) return <Shell><p className="form__error">Supabase não configurado.</p></Shell>
  if (session === undefined || (session && !profile)) return <Shell><p className="form__note">Carregando…</p></Shell>
  if (!session) {
    return (
      <Shell>
        <p className="form__note">Entre com uma conta de administrador.</p>
        <a className="form__submit" href="/entrar?next=/admin">Entrar</a>
      </Shell>
    )
  }
  if (profile.role !== 'admin') return <Shell><p className="form__error">Esta área é só para administradores.</p></Shell>

  return (
    <Shell wide>
      <div className="auth__tabs admin__tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'rooms'} onClick={() => setTab('rooms')}>Canais</button>
        <button role="tab" aria-selected={tab === 'users'} onClick={() => setTab('users')}>Contas</button>
      </div>
      {tab === 'rooms' ? <RoomsPanel /> : <UsersPanel myId={session.user.id} />}
    </Shell>
  )
}

function Shell({ wide = false, children }) {
  return (
    <main className={`page ${wide ? 'page--wide' : ''}`}>
      <a className="page__back" href="/">← Voltar para a TV</a>
      <h1 className="page__title">Painel admin</h1>
      {children}
    </main>
  )
}

function useAsyncList(load) {
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')
  const reload = useCallback(() => {
    setError('')
    return load()
      .then(setItems)
      .catch((e) => setError(e.message))
  }, [load])
  useEffect(() => {
    reload()
  }, [reload])
  return { items, error, reload }
}

// ---------------------------------------------------------------- Canais

function RoomsPanel() {
  const { items: rooms, error, reload } = useAsyncList(listAllRooms)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [busyId, setBusyId] = useState(null)
  const [actionError, setActionError] = useState('')

  const visible = useMemo(() => {
    if (!rooms) return []
    const q = query.trim().toLowerCase()
    return rooms.filter((room) => {
      const artist = room.artist ?? {}
      if (q && ![room.title, artist.username, artist.display_name].some((v) => v?.toLowerCase().includes(q))) return false
      if (filter === 'published') return room.publication_status === 'published' && room.moderation_status === 'active'
      if (filter === 'draft') return room.publication_status === 'draft'
      if (filter === 'banned') return room.moderation_status === 'banned'
      if (filter === 'inactive') return effectiveStatus(artist) !== 'active'
      return true
    })
  }, [rooms, query, filter])

  const onDelete = async (room) => {
    if (!window.confirm(`Apagar a sala "${room.title}" e todos os arquivos dela? Não dá para desfazer.`)) return
    setBusyId(room.id)
    setActionError('')
    try {
      await deleteRoom(room)
      await reload()
    } catch (e) {
      setActionError(e.message)
    } finally {
      setBusyId(null)
    }
  }

  if (error) return <p className="form__error form__error--block">{error}</p>
  if (!rooms) return <p className="form__note">Carregando canais…</p>

  return (
    <section className="admin__section">
      <div className="admin__toolbar">
        <input
          type="search"
          placeholder="Buscar por título ou artista"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Buscar canais"
        />
        <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filtrar canais">
          {Object.entries(ROOM_FILTERS).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
        <span className="admin__count">{visible.length} de {rooms.length}</span>
      </div>
      {actionError && <p className="form__error form__error--block">{actionError}</p>}

      {visible.length === 0 ? (
        <p className="form__note">Nenhum canal encontrado.</p>
      ) : (
        <ul className="admin__grid">
          {visible.map((room) => (
            <li key={room.id} className="admin__card">
              <div className="admin__cover">
                {room.coverUrl ? (
                  <img src={room.coverUrl} alt="" loading="lazy" />
                ) : (
                  <span>{room.artworks.length ? 'MODELO 3D' : 'SEM ARTE'}</span>
                )}
              </div>
              <div className="admin__card-body">
                <strong className="admin__card-title">{room.title}</strong>
                <span className="admin__muted">
                  @{room.artist?.username ?? '?'} · {formatDate(room.published_at ?? room.created_at)}
                </span>
                <span className="admin__muted">
                  {room.artworks.length} arte(s) · {room.likes_count} like(s){room.music ? ` · ♪ ${room.music.title}` : ''}
                </span>
                <div className="admin__badges">
                  {room.publication_status === 'draft' && <span className="badge">rascunho</span>}
                  {room.moderation_status === 'banned' && <span className="badge badge--danger">sala banida</span>}
                  {effectiveStatus(room.artist) !== 'active' && <span className="badge badge--warn">conta {effectiveStatus(room.artist) === 'banned' ? 'banida' : 'suspensa'}</span>}
                  {room.publication_status === 'published' && room.moderation_status === 'active' && effectiveStatus(room.artist) === 'active' && (
                    <span className="badge badge--ok">no ar</span>
                  )}
                </div>
              </div>
              <div className="admin__actions">
                <a className="admin__btn" href={`/r/${room.slug}`} target="_blank" rel="noreferrer">Abrir</a>
                <button className="admin__btn admin__btn--danger" onClick={() => onDelete(room)} disabled={busyId === room.id}>
                  {busyId === room.id ? 'Apagando…' : 'Apagar'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

// ---------------------------------------------------------------- Contas

function UsersPanel({ myId }) {
  const { items: users, error, reload } = useAsyncList(listUsers)
  const [query, setQuery] = useState('')

  const visible = useMemo(() => {
    if (!users) return []
    const q = query.trim().toLowerCase()
    if (!q) return users
    return users.filter((u) => [u.username, u.display_name, u.email].some((v) => v?.toLowerCase().includes(q)))
  }, [users, query])

  if (error) return <p className="form__error form__error--block">{error}</p>
  if (!users) return <p className="form__note">Carregando contas…</p>

  return (
    <section className="admin__section">
      <div className="admin__toolbar">
        <input
          type="search"
          placeholder="Buscar por nome, usuário ou e-mail"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Buscar contas"
        />
        <span className="admin__count">{visible.length} de {users.length}</span>
      </div>
      <ul className="admin__users">
        {visible.map((user) => (
          <UserRow key={user.id} user={user} isMe={user.id === myId} onChanged={reload} />
        ))}
      </ul>
    </section>
  )
}

function UserRow({ user, isMe, onChanged }) {
  const status = effectiveStatus(user)
  const [mode, setMode] = useState(null) // null | 'suspended' | 'banned'
  const [days, setDays] = useState(SUSPENSION_DAYS[1])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const apply = async (newStatus) => {
    setBusy(true)
    setError('')
    try {
      const until = newStatus === 'suspended' ? new Date(Date.now() + days * 86400000).toISOString() : null
      await setAccountStatus(user.id, newStatus, { until, note })
      setMode(null)
      setNote('')
      await onChanged()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const canModerate = user.role !== 'admin' && !isMe

  return (
    <li className="admin__user">
      <div className="admin__user-info">
        <strong>{user.display_name || user.username}</strong>
        <span className="admin__muted">@{user.username} · {user.email}</span>
        <span className="admin__muted">
          {user.rooms} sala(s) · criada em {formatDate(user.created_at)} · último login {formatDate(user.last_sign_in_at)}
        </span>
        {status !== 'active' && user.moderation_note && <span className="admin__muted">Motivo: {user.moderation_note}</span>}
      </div>

      <div className="admin__badges">
        {user.role === 'admin' && <span className="badge badge--ok">admin</span>}
        {isMe && <span className="badge">você</span>}
        {status === 'active' && <span className="badge">ativa</span>}
        {status === 'suspended' && <span className="badge badge--warn">suspensa até {formatDate(user.suspended_until)}</span>}
        {status === 'banned' && <span className="badge badge--danger">banida</span>}
      </div>

      {canModerate && (
        <div className="admin__actions">
          {status === 'active' && mode === null && (
            <>
              <button className="admin__btn" onClick={() => setMode('suspended')}>Suspender</button>
              <button className="admin__btn admin__btn--danger" onClick={() => setMode('banned')}>Banir</button>
            </>
          )}
          {status !== 'active' && (
            <button className="admin__btn" onClick={() => apply('active')} disabled={busy}>
              {busy ? 'Reativando…' : 'Reativar'}
            </button>
          )}
        </div>
      )}

      {mode && (
        <div className="admin__confirm">
          <p className="form__note">
            {mode === 'suspended'
              ? 'Durante a suspensão a conta não entra, não publica e as salas dela saem da TV.'
              : 'A conta banida não entra mais e as salas dela saem da TV até ser reativada.'}
          </p>
          {mode === 'suspended' && (
            <label className="admin__inline">
              Por
              <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
                {SUSPENSION_DAYS.map((d) => (
                  <option key={d} value={d}>{d} dia{d > 1 ? 's' : ''}</option>
                ))}
              </select>
            </label>
          )}
          <input
            placeholder="Motivo (só admins veem)"
            value={note}
            maxLength={500}
            onChange={(e) => setNote(e.target.value)}
          />
          <div className="admin__actions">
            <button className="admin__btn admin__btn--danger" onClick={() => apply(mode)} disabled={busy}>
              {busy ? 'Aplicando…' : mode === 'suspended' ? 'Confirmar suspensão' : 'Confirmar banimento'}
            </button>
            <button className="admin__btn" onClick={() => setMode(null)} disabled={busy}>Cancelar</button>
          </div>
        </div>
      )}
      {error && <p className="form__error">{error}</p>}
    </li>
  )
}
