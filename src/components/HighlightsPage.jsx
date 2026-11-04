import { useEffect, useState } from 'react'
import { getTopRooms } from '../api/likes.js'
import { isSupabaseConfigured } from '../lib/supabase.js'
import AppShell, { Panel } from './AppShell.jsx'
import HeartIcon from './HeartIcon.jsx'

const SECTIONS = {
  semanal: { label: 'Top semanal', title: 'Top semanal', description: 'Curtidas dos últimos 7 dias', days: 7 },
  mensal: { label: 'Top mensal', title: 'Top mensal', description: 'Curtidas dos últimos 30 dias', days: 30 },
}

// /destaques: salas mais curtidas, com a semana e o mês em seções separadas.
export default function HighlightsPage() {
  const [section, setSection] = useState('semanal')
  const current = SECTIONS[section]

  return (
    <AppShell active="destaques" title="Destaques" subtitle="As salas mais curtidas do ArtRoom.">
      <div className="auth__tabs auth__switch shell__tabs" role="tablist">
        {Object.entries(SECTIONS).map(([id, { label }]) => (
          <button key={id} role="tab" aria-selected={section === id} onClick={() => setSection(id)}>
            {label}
          </button>
        ))}
      </div>
      <TopList key={section} title={current.title} description={current.description} days={current.days} />
    </AppShell>
  )
}

function TopList({ title, description, days }) {
  const [rooms, setRooms] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!isSupabaseConfigured) return setError('Supabase não configurado.')
    getTopRooms(days)
      .then(setRooms)
      .catch(() => setError('Não foi possível carregar o ranking.'))
  }, [days])

  return (
    <Panel title={title} description={description}>
      {error && <p className="form__error form__error--block">{error}</p>}
      {!rooms && !error && <p className="form__note">Carregando…</p>}
      {rooms?.length === 0 && (
        <div className="empty">
          <p>Nenhuma sala curtida neste período.</p>
          <a className="btn btn--sm" href="/">Ir para a TV</a>
        </div>
      )}
      {rooms?.length > 0 && (
        <ol className="top-list">
          {rooms.map((room, index) => (
            <li key={room.room_id}>
              <a className="top-row" href={`/tv/${room.slug}`}>
                <span className="top-row__rank">{index + 1}</span>
                <span className="top-row__cover">
                  {room.coverUrl && <img src={room.coverUrl} alt="" loading="lazy" />}
                </span>
                <span className="top-row__info">
                  <strong title={room.title}>{room.title}</strong>
                  <small>@{room.artist_username}</small>
                </span>
                <span className="top-row__likes" aria-label={`${room.likes} curtidas`}>
                  <HeartIcon filled className="top-row__heart" />
                  {room.likes}
                </span>
              </a>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  )
}
