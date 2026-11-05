import LoadingImage from './LoadingImage.jsx'

export const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—'

// Cartão de uma sala (capa, título, dados e ações), usado no perfil e no
// painel admin. byline: linha extra opcional (ex.: "@artista").
export default function RoomCard({ room, byline, badges, actions }) {
  return (
    <li className="room-card">
      <div className="room-card__cover">
        {room.coverUrl ? (
          <LoadingImage src={room.coverUrl} loading="lazy" />
        ) : (
          <span>SEM ARTE</span>
        )}
        {badges && <div className="room-card__badges">{badges}</div>}
      </div>
      <div className="room-card__body">
        <strong className="room-card__title" title={room.title}>{room.title}</strong>
        {byline && <span className="room-card__meta">{byline}</span>}
        <span className="room-card__meta">
          {formatDate(room.published_at ?? room.created_at)} · {room.artworks.length} arte(s) · {room.likes_count} like(s)
        </span>
        {room.music && <span className="room-card__meta room-card__music">♪ {room.music.title}</span>}
      </div>
      <div className="room-card__actions">{actions}</div>
    </li>
  )
}
