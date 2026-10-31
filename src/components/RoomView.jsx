import { useEffect, useState } from 'react'
import { isSupabaseConfigured } from '../lib/supabase.js'
import { getRoomBySlug } from '../api/rooms.js'
import RoomMusicPlayer from './RoomMusicPlayer.jsx'

// Página de uma sala (/r/<slug>). A cena 3D ainda não existe: por
// enquanto as artes aparecem numa grade, e os .fbx como cartão para
// download. A música toca ao entrar (ver RoomMusicPlayer).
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

  if (state.status !== 'ready') {
    const messages = {
      loading: 'Sintonizando…',
      unconfigured: 'Supabase não configurado. Preencha o .env (veja .env.example).',
      missing: 'Sala não encontrada. Ela pode ter sido removida ou ainda não foi publicada.',
      error: state.message,
    }
    return (
      <main className="page">
        <a className="page__back" href="/">← Voltar para a TV</a>
        <p className={state.status === 'loading' ? 'form__note' : 'form__error'}>{messages[state.status]}</p>
      </main>
    )
  }

  const { room } = state
  const artist = room.artist?.username && `@${room.artist.username}`

  return (
    <main className="page page--room">
      <a className="page__back" href="/">← Voltar para a TV</a>
      <h1 className="page__title">{room.title}</h1>
      {artist && <p className="room__artist">por {artist}</p>}
      {room.description && <p className="room__description">{room.description}</p>}

      <div className="room__grid">
        {room.artworks.map((art) =>
          art.file_type === 'fbx' ? (
            <a key={art.id} className="room__model" href={art.url} download>
              <span className="room__model-icon">▣</span>
              <span>{art.title || 'Modelo 3D'}</span>
              <small>.fbx · baixar</small>
            </a>
          ) : (
            <img key={art.id} className="room__art" src={art.url} alt={art.title || room.title} loading="lazy" />
          ),
        )}
      </div>

      {room.music?.url && <RoomMusicPlayer url={room.music.url} title={room.music.title} start={room.music.start_seconds ?? 0} />}
    </main>
  )
}
