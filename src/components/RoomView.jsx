import { useEffect, useState } from 'react'
import { isSupabaseConfigured } from '../lib/supabase.js'
import { getRoomBySlug } from '../api/rooms.js'
import { accentVars, roomColor } from '../lib/accent.js'
import LoadingImage from './LoadingImage.jsx'
import ReportRoomButton from './ReportRoomButton.jsx'
import RoomMusicPlayer from './RoomMusicPlayer.jsx'
import Skeleton, { SkeletonGroup } from './Skeleton.jsx'

// Página de uma sala (/r/<slug>): as artes aparecem numa grade e a música
// toca ao entrar (ver RoomMusicPlayer).
export default function RoomView({ slug }) {
  const [state, setState] = useState({ status: 'loading' })

  useEffect(() => {
    if (!isSupabaseConfigured) return setState({ status: 'unconfigured' })
    let active = true
    getRoomBySlug(slug)
      .then((room) => active && setState(room ? { status: 'ready', room } : { status: 'missing' }))
      .catch((e) => active && setState({ status: 'error', message: e.message }))
    return () => {
      active = false
    }
  }, [slug])

  if (state.status === 'loading') {
    return (
      <main className="page page--room">
        <a className="page__back" href="/">← Voltar para a TV</a>
        <SkeletonGroup label="Sintonizando a sala">
          <Skeleton className="skeleton--page-title" width="60%" />
          <Skeleton className="skeleton--text" width="25%" />
          <div className="room__grid">
            <span className="room__art skeleton" />
            <span className="room__art skeleton" />
            <span className="room__art skeleton" />
          </div>
        </SkeletonGroup>
      </main>
    )
  }

  if (state.status !== 'ready') {
    const messages = {
      unconfigured: 'Supabase não configurado. Preencha o .env (veja .env.example).',
      missing: 'Sala não encontrada. Ela pode ter sido removida ou ainda não foi publicada.',
      error: state.message,
    }
    return (
      <main className="page">
        <a className="page__back" href="/">← Voltar para a TV</a>
        <p className="form__error">{messages[state.status]}</p>
      </main>
    )
  }

  const { room } = state
  const artist = room.artist?.username && `@${room.artist.username}`

  return (
    <main className="page page--room" style={accentVars(roomColor(room))}>
      <a className="page__back" href="/">← Voltar para a TV</a>
      <h1 className="page__title">{room.title}</h1>
      {artist && <p className="room__artist">por {artist}</p>}
      {room.description && <p className="room__description">{room.description}</p>}

      <div className="room__grid">
        {room.artworks.map((art) => (
          <LoadingImage key={art.id} className="room__art" src={art.url} alt={room.title} loading="lazy" />
        ))}
      </div>

      {room.music?.url && <RoomMusicPlayer url={room.music.url} title={room.music.title} start={room.music.start_seconds ?? 0} />}

      <ReportRoomButton className="room__report" roomId={room.id} slug={room.slug} owner={room.artist?.username} />
    </main>
  )
}
