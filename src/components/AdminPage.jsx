import { useCallback, useEffect, useMemo, useState } from 'react'
import { deleteAccount, deleteRoom, liftRoomBan, listAllRooms, listPendingReports, listUsers, setAccountStatus } from '../api/admin.js'
import { useProfile } from '../hooks/useProfile.js'
import { useSession } from '../hooks/useSession.js'
import { isSupabaseConfigured } from '../lib/supabase.js'
import { profileUrl } from '../lib/username.js'
import AppShell, { Panel } from './AppShell.jsx'
import DonationsPanel from './DonationsPanel.jsx'
import { accountAccess } from './ProfileTags.jsx'
import ReportsPanel from './ReportsPanel.jsx'
import RoomCard, { formatDate } from './RoomCard.jsx'
import Skeleton, { RoomGridSkeleton, StatsSkeleton, UserListSkeleton } from './Skeleton.jsx'

const SUSPENSION_DAYS = [1, 7, 30]
const STAT_LABELS = ['Canais no ar', 'Salas no total', 'Contas', 'Suspensas ou banidas']
const ROOM_FILTERS = {
  all: 'Todas',
  published: 'No ar',
  draft: 'Rascunhos',
  banned: 'Banidas',
  inactive: 'De contas suspensas/banidas',
}

// Suspensão vencida vale como conta ativa (o banco pensa igual).
function effectiveStatus(account) {
  if (account?.account_status === 'suspended' && new Date(account.suspended_until) <= new Date()) return 'active'
  return account?.account_status ?? 'active'
}

const isLive = (room) =>
  room.publication_status === 'published' && room.moderation_status === 'active' && effectiveStatus(room.artist) === 'active'

export default function AdminPage() {
  const session = useSession()
  const profile = useProfile(session)

  const gate = (subtitle, body) => (
    <AppShell active="admin" title="Painel admin" subtitle={subtitle}>
      {body}
    </AppShell>
  )

  if (!isSupabaseConfigured) return gate(null, <p className="form__error form__error--block">Supabase não configurado.</p>)
  if (session === undefined || (session && profile === undefined)) {
    return gate(
      null,
      <>
        <StatsSkeleton labels={STAT_LABELS} />
        <Panel title="Canais">
          <RoomGridSkeleton label="Carregando canais" />
        </Panel>
      </>,
    )
  }
  if (!session) {
    return gate(
      'Entre com uma conta de administrador.',
      <Panel>
        <a className="btn" href="/entrar?next=/admin">Entrar</a>
      </Panel>,
    )
  }
  if (profile?.role !== 'admin') {
    return gate('Esta área é só para administradores.', null)
  }

  return <AdminDashboard myId={session.user.id} isDev={accountAccess(profile).isDev} />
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

function AdminDashboard({ myId, isDev }) {
  const [tab, setTab] = useState('rooms')
  const rooms = useAsyncList(listAllRooms)
  const users = useAsyncList(listUsers)
  const reports = useAsyncList(listPendingReports)
  const pendingCount = reports.items?.length ?? 0

  const stats = [
    { label: STAT_LABELS[0], value: rooms.items?.filter(isLive).length, failed: rooms.error },
    { label: STAT_LABELS[1], value: rooms.items?.length, failed: rooms.error },
    { label: STAT_LABELS[2], value: users.items?.length, failed: users.error },
    { label: STAT_LABELS[3], value: users.items?.filter((u) => effectiveStatus(u) !== 'active').length, failed: users.error, warn: true },
  ]

  return (
    <AppShell active="admin" title="Painel admin" subtitle="Canais publicados e contas do ArtRoom.">
      <div className="stats">
        {stats.map((stat) => (
          <div key={stat.label} className={`stat ${stat.warn && stat.value ? 'stat--warn' : ''}`}>
            {stat.value === undefined && !stat.failed ? (
              <Skeleton className="stat__value skeleton--stat" />
            ) : (
              <span className="stat__value">{stat.value ?? '—'}</span>
            )}
            <span className="stat__label">{stat.label}</span>
          </div>
        ))}
      </div>

      <div className="auth__tabs auth__switch shell__tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'rooms'} onClick={() => setTab('rooms')}>Canais</button>
        <button role="tab" aria-selected={tab === 'users'} onClick={() => setTab('users')}>Contas</button>
        <button role="tab" aria-selected={tab === 'reports'} onClick={() => setTab('reports')}>
          Denúncias{pendingCount > 0 && ` (${pendingCount})`}
        </button>
        {isDev && <button role="tab" aria-selected={tab === 'donations'} onClick={() => setTab('donations')}>Doações</button>}
      </div>

      {tab === 'donations' ? (
        <DonationsPanel />
      ) : tab === 'reports' ? (
        <ReportsPanel {...reports} onChanged={() => Promise.all([reports.reload(), rooms.reload()])} />
      ) : tab === 'rooms' ? (
        <RoomsPanel {...rooms} />
      ) : (
        <UsersPanel {...users} myId={myId} onDeleted={rooms.reload} />
      )}
    </AppShell>
  )
}

// ---------------------------------------------------------------- Canais

function RoomsPanel({ items: rooms, error, reload }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [busyId, setBusyId] = useState(null)
  const [actionError, setActionError] = useState('')

  const visible = useMemo(() => {
    if (!rooms) return []
    const q = query.trim().toLowerCase().replace(/^@/, '')
    return rooms.filter((room) => {
      if (q && ![room.title, room.artist?.username].some((v) => v?.toLowerCase().includes(q))) return false
      if (filter === 'published') return isLive(room)
      if (filter === 'draft') return room.publication_status === 'draft'
      if (filter === 'banned') return room.moderation_status === 'banned'
      if (filter === 'inactive') return effectiveStatus(room.artist) !== 'active'
      return true
    })
  }, [rooms, query, filter])

  const onLiftBan = async (room) => {
    setBusyId(room.id)
    setActionError('')
    try {
      await liftRoomBan(room.id)
      await reload()
    } catch (e) {
      setActionError(e.message)
    } finally {
      setBusyId(null)
    }
  }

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

  return (
    <Panel
      title="Canais"
      description={rooms ? `${visible.length} de ${rooms.length} salas` : !error && <Skeleton className="skeleton--small" width="80px" />}
      aside={
        <div className="toolbar">
          <input
            type="search"
            placeholder="Buscar por título ou @artista"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Buscar canais"
          />
          <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filtrar canais">
            {Object.entries(ROOM_FILTERS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>
      }
    >
      {(error || actionError) && <p className="form__error form__error--block">{error || actionError}</p>}
      {!rooms && !error && <RoomGridSkeleton label="Carregando canais" />}
      {rooms && visible.length === 0 && <div className="empty"><p>Nenhum canal encontrado.</p></div>}

      {visible.length > 0 && (
        <ul className="room-grid">
          {visible.map((room) => {
            const status = effectiveStatus(room.artist)
            return (
              <RoomCard
                key={room.id}
                room={room}
                byline={
                  room.artist?.username ? (
                    <a className="user-row__link" href={profileUrl(room.artist.username)} target="_blank" rel="noreferrer" title="Ver perfil">
                      @{room.artist.username}
                    </a>
                  ) : (
                    '@?'
                  )
                }
                badges={
                  <>
                    {isLive(room) && <span className="badge badge--ok">no ar</span>}
                    {room.publication_status === 'draft' && <span className="badge">rascunho</span>}
                    {room.moderation_status === 'banned' && <span className="badge badge--danger">sala banida</span>}
                    {status !== 'active' && (
                      <span className="badge badge--warn">conta {status === 'banned' ? 'banida' : 'suspensa'}</span>
                    )}
                  </>
                }
                actions={
                  <>
                    <a className="btn btn--sm btn--ghost" href={`/r/${room.slug}`} target="_blank" rel="noreferrer">Abrir</a>
                    {room.moderation_status === 'banned' && (
                      <button className="btn btn--sm" onClick={() => onLiftBan(room)} disabled={busyId === room.id}>Recolocar no ar</button>
                    )}
                    <button className="btn btn--sm btn--danger" onClick={() => onDelete(room)} disabled={busyId === room.id}>
                      {busyId === room.id ? 'Apagando…' : 'Apagar'}
                    </button>
                  </>
                }
              />
            )
          })}
        </ul>
      )}
    </Panel>
  )
}

// ---------------------------------------------------------------- Contas

function UsersPanel({ items: users, error, reload, myId, onDeleted }) {
  const [query, setQuery] = useState('')

  const visible = useMemo(() => {
    if (!users) return []
    const q = query.trim().toLowerCase().replace(/^@/, '')
    if (!q) return users
    return users.filter((u) => [u.username, u.email].some((v) => v?.toLowerCase().includes(q)))
  }, [users, query])

  return (
    <Panel
      title="Contas"
      description={users ? `${visible.length} de ${users.length} contas` : !error && <Skeleton className="skeleton--small" width="80px" />}
      aside={
        <div className="toolbar">
          <input
            type="search"
            placeholder="Buscar por @usuário ou e-mail"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Buscar contas"
          />
        </div>
      }
    >
      {error && <p className="form__error form__error--block">{error}</p>}
      {!users && !error && <UserListSkeleton />}
      {users && visible.length === 0 && <div className="empty"><p>Nenhuma conta encontrada.</p></div>}

      {visible.length > 0 && (
        <ul className="user-list">
          {visible.map((user) => (
            <UserRow
              key={user.id}
              user={user}
              isMe={user.id === myId}
              onChanged={reload}
              onDeleted={() => Promise.all([reload(), onDeleted()])}
            />
          ))}
        </ul>
      )}
    </Panel>
  )
}

function UserRow({ user, isMe, onChanged, onDeleted }) {
  const status = effectiveStatus(user)
  const [mode, setMode] = useState(null) // null | 'suspended' | 'banned' | 'delete'
  const [typedName, setTypedName] = useState('')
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

  const removeAccount = async () => {
    setBusy(true)
    setError('')
    try {
      await deleteAccount(user.id)
      await onDeleted()
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }

  const cancel = () => {
    setMode(null)
    setTypedName('')
  }

  const canModerate = user.role !== 'admin' && !isMe

  return (
    <li className="user-row">
      <span className="user-row__avatar" aria-hidden="true">{user.username.charAt(0).toUpperCase()}</span>

      <div className="user-row__info">
        <div className="user-row__name">
          <a className="user-row__link" href={profileUrl(user.username)} target="_blank" rel="noreferrer" title="Ver perfil">
            <strong>@{user.username}</strong>
          </a>
          {user.role === 'admin' && <span className="badge badge--ok">admin</span>}
          {isMe && <span className="badge">você</span>}
          {status === 'suspended' && <span className="badge badge--warn">suspensa até {formatDate(user.suspended_until)}</span>}
          {status === 'banned' && <span className="badge badge--danger">banida</span>}
        </div>
        <span className="user-row__meta">{user.email}</span>
        <span className="user-row__meta">
          {user.rooms} sala(s) · criada em {formatDate(user.created_at)} · último login {formatDate(user.last_sign_in_at)}
        </span>
        {status !== 'active' && user.moderation_note && <span className="user-row__meta">Motivo: {user.moderation_note}</span>}
      </div>

      {canModerate && (
        <div className="user-row__actions">
          {status === 'active' && mode === null && (
            <>
              <button className="btn btn--sm btn--ghost" onClick={() => setMode('suspended')}>Suspender</button>
              <button className="btn btn--sm btn--danger" onClick={() => setMode('banned')}>Banir</button>
            </>
          )}
          {status !== 'active' && (
            <button className="btn btn--sm" onClick={() => apply('active')} disabled={busy}>
              {busy ? 'Reativando…' : 'Reativar'}
            </button>
          )}
          {mode === null && (
            <button className="btn btn--sm btn--danger" onClick={() => setMode('delete')}>Excluir</button>
          )}
        </div>
      )}

      {mode === 'delete' && (
        <div className="user-row__confirm form">
          <p className="form__note">
            Isto apaga para sempre a conta, as salas, as artes, a foto e as curtidas de @{user.username}. Não dá para
            desfazer, e o e-mail e o @ ficam livres para um novo cadastro.
          </p>
          <label className="form__field">
            <span>Para confirmar, digite {user.username}</span>
            <input
              value={typedName}
              autoComplete="off"
              disabled={busy}
              onChange={(e) => setTypedName(e.target.value)}
            />
          </label>
          <div className="user-row__confirm-actions">
            <button className="btn btn--sm btn--ghost" onClick={cancel} disabled={busy}>Cancelar</button>
            <button
              className="btn btn--sm btn--danger"
              onClick={removeAccount}
              disabled={busy || typedName.trim().replace(/^@/, '') !== user.username}
            >
              {busy ? 'Excluindo…' : 'Excluir para sempre'}
            </button>
          </div>
        </div>
      )}

      {mode && mode !== 'delete' && (
        <div className="user-row__confirm form">
          <p className="form__note">
            {mode === 'suspended'
              ? 'Durante a suspensão a conta não entra, não publica e as salas dela saem da TV.'
              : 'A conta banida não entra mais e as salas dela saem da TV até ser reativada.'}
          </p>
          <div className="user-row__confirm-fields">
            {mode === 'suspended' && (
              <label className="form__field">
                <span>Duração</span>
                <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
                  {SUSPENSION_DAYS.map((d) => (
                    <option key={d} value={d}>{d} dia{d > 1 ? 's' : ''}</option>
                  ))}
                </select>
              </label>
            )}
            <label className="form__field">
              <span>Motivo <em>(só admins veem)</em></span>
              <input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
            </label>
          </div>
          <div className="user-row__confirm-actions">
            <button className="btn btn--sm btn--ghost" onClick={() => setMode(null)} disabled={busy}>Cancelar</button>
            <button className="btn btn--sm btn--danger" onClick={() => apply(mode)} disabled={busy}>
              {busy ? 'Aplicando…' : mode === 'suspended' ? 'Confirmar suspensão' : 'Confirmar banimento'}
            </button>
          </div>
        </div>
      )}
      {error && <p className="form__error user-row__error">{error}</p>}
    </li>
  )
}
