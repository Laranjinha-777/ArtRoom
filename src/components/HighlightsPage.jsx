import { useEffect, useState } from 'react'
import { getTopRooms } from '../api/likes.js'
import { isSupabaseConfigured } from '../lib/supabase.js'
import { profileUrl } from '../lib/username.js'
import AppShell, { Panel } from './AppShell.jsx'
import Avatar from './Avatar.jsx'
import HeartIcon from './HeartIcon.jsx'
import LoadingImage from './LoadingImage.jsx'
import { TopListSkeleton } from './Skeleton.jsx'
import ProfileTags from './ProfileTags.jsx'

const SECTIONS = {
  semanal: { label: 'Top semanal', title: 'Top semanal', description: 'Curtidas dos últimos 7 dias', days: 7 },
  mensal: { label: 'Top mensal', title: 'Top mensal', description: 'Curtidas dos últimos 30 dias', days: 30 },
}

// /destaques: salas mais curtidas, com a semana e o mês em seções separadas.
export default function HighlightsPage() {
  const [section, setSection] = useState('semanal')
  const current = SECTIONS[section]

  return (
    <AppShell crt active="destaques" title="Destaques" subtitle="As salas mais curtidas do ArtRoom.">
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
      {!rooms && !error && <TopListSkeleton />}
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
              {/* Um link não pode ficar dentro de outro: o da sala se estica por
                  CSS para cobrir a linha, e o do @ fica por cima dele. */}
              <div className="top-row">
                <span className="top-row__rank">{index + 1}</span>
                <span className="top-row__cover">
                  {room.coverUrl && <LoadingImage src={room.coverUrl} loading="lazy" />}
                </span>
                <span className="top-row__info">
                  <a className="top-row__room" href={`/tv/${room.slug}`} title={room.title}>{room.title}</a>
                  <a className="top-row__artist" href={profileUrl(room.artist_username)} title="Ver perfil">
                    <Avatar className="top-row__avatar" username={room.artist_username} path={room.artist_avatar_path} />
                    <span className="top-row__artist-name">@{room.artist_username}</span>
                    <ProfileTags role={room.artist_role} tags={room.artist_tags} hidden={room.artist_hidden_tags} awards={room.artist_awards} />
                  </a>
                </span>
                <span className="top-row__likes" aria-label={`${room.likes} curtidas`}>
                  <HeartIcon filled className="top-row__heart" />
                  {room.likes}
                </span>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  )
}
