import { useState } from 'react'
import { banRoom, dismissRoomReports } from '../api/admin.js'
import { profileUrl } from '../lib/username.js'
import { Panel } from './AppShell.jsx'
import RoomCard, { formatDate } from './RoomCard.jsx'
import { RoomGridSkeleton } from './Skeleton.jsx'

// Fila de denúncias, uma entrada por sala. Tirar do ar fecha as denúncias da sala
// (o banco faz isso) e dá para voltar atrás na aba Canais.
export default function ReportsPanel({ items, error, onChanged }) {
  const [busyId, setBusyId] = useState(null)
  const [actionError, setActionError] = useState('')

  const run = async (roomId, action) => {
    setBusyId(roomId)
    setActionError('')
    try {
      await action()
      await onChanged()
    } catch (e) {
      setActionError(e.message)
    } finally {
      setBusyId(null)
    }
  }

  const onBan = ({ room }) => {
    if (!window.confirm(`Tirar a sala "${room.title}" do ar? Ela some da TV, e dá para recolocar na aba Canais.`)) return
    run(room.id, () => banRoom(room.id))
  }

  const count = items?.length ?? 0

  return (
    <Panel
      title="Denúncias"
      description={items ? `${count} sala${count === 1 ? '' : 's'} para analisar` : undefined}
    >
      {(error || actionError) && <p className="form__error form__error--block">{error || actionError}</p>}
      {!items && !error && <RoomGridSkeleton label="Carregando denúncias" />}
      {count === 0 && items && <div className="empty"><p>Nenhuma denúncia para analisar.</p></div>}

      {count > 0 && (
        <ul className="room-grid">
          {items.map(({ room, reports }) => (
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
              badges={<span className="badge badge--danger">{reports.length} denúncia{reports.length === 1 ? '' : 's'}</span>}
              actions={
                <>
                  <ul className="report-list">
                    {reports.map((report) => (
                      <li key={report.id}>
                        <strong>{report.reason}</strong>
                        <small>
                          {report.reporter?.username ? `@${report.reporter.username}` : 'conta apagada'} · {formatDate(report.created_at)}
                        </small>
                      </li>
                    ))}
                  </ul>
                  <a className="btn btn--sm btn--ghost" href={`/r/${room.slug}`} target="_blank" rel="noreferrer">Abrir</a>
                  <button className="btn btn--sm btn--ghost" disabled={busyId === room.id} onClick={() => run(room.id, () => dismissRoomReports(room.id))}>
                    Ignorar
                  </button>
                  <button className="btn btn--sm btn--danger" disabled={busyId === room.id} onClick={() => onBan({ room })}>
                    Tirar do ar
                  </button>
                </>
              }
            />
          ))}
        </ul>
      )}
    </Panel>
  )
}
