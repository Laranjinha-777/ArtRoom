import { useEffect, useState } from 'react'
import { getLastTopRound, getRoundRooms, getTopRound, getTopRoundWindow } from '../api/likes.js'
import { isSupabaseConfigured } from '../lib/supabase.js'
import { profileUrl } from '../lib/username.js'
import AppShell, { Panel } from './AppShell.jsx'
import Avatar from './Avatar.jsx'
import HeartIcon from './HeartIcon.jsx'
import LoadingImage from './LoadingImage.jsx'
import Skeleton, { TopListSkeleton } from './Skeleton.jsx'
import ProfileTags from './ProfileTags.jsx'
import Static from './Static.jsx'

// O Top é em rodadas: só contam as curtidas dadas dentro da rodada, e no
// fechamento os 5 primeiros ganham a tag. As curtidas não são apagadas.
const SECTIONS = {
  semanal: { label: 'Top semanal', period: 'weekly', podium: 'Pódio da semana', reset: 'toda segunda às 18:00' },
  mensal: { label: 'Top mensal', period: 'monthly', podium: 'Pódio do mês', reset: 'todo dia 30 às 18:00 (ou no último dia do mês)' },
}

const PAGE_SIZE = 30

const roundTime = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  weekday: 'short',
  day: 'numeric',
  month: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

const awardDay = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', day: 'numeric', month: 'long' })

// /destaques: pódio da rodada atual, todas as salas com o placar da rodada e
// os vencedores da rodada passada.
export default function HighlightsPage() {
  const [section, setSection] = useState('semanal')

  return (
    <AppShell crt active="destaques" title="Destaques" subtitle="As salas mais curtidas do ArtRoom.">
      <div className="auth__tabs auth__switch shell__tabs" role="tablist">
        {Object.entries(SECTIONS).map(([id, { label }]) => (
          <button key={id} role="tab" aria-selected={section === id} onClick={() => setSection(id)}>
            {label}
          </button>
        ))}
      </div>
      <TopRound key={section} {...SECTIONS[section]} />
    </AppShell>
  )
}

function TopRound({ period, podium, reset }) {
  const [round, setRound] = useState(null)
  const [top, setTop] = useState(null)
  const [rooms, setRooms] = useState(null)
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [winners, setWinners] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!isSupabaseConfigured) return setError('Supabase não configurado.')
    Promise.all([
      getTopRoundWindow(period),
      getTopRound(period, 3),
      getRoundRooms(period, PAGE_SIZE + 1, 0),
      getLastTopRound(period),
    ])
      .then(([roundWindow, podiumRooms, firstPage, last]) => {
        setRound(roundWindow)
        setTop(podiumRooms)
        setRooms(firstPage.slice(0, PAGE_SIZE))
        setHasMore(firstPage.length > PAGE_SIZE)
        setWinners(last)
      })
      .catch(() => setError('Não foi possível carregar o ranking.'))
  }, [period])

  const loadMore = () => {
    setLoadingMore(true)
    getRoundRooms(period, PAGE_SIZE + 1, rooms.length)
      .then((page) => {
        setRooms((current) => [...current, ...page.slice(0, PAGE_SIZE)])
        setHasMore(page.length > PAGE_SIZE)
      })
      .catch(() => setError('Não foi possível carregar mais salas.'))
      .finally(() => setLoadingMore(false))
  }

  const roundText = round ? `De ${roundTime.format(round.start)} até ${roundTime.format(round.end)}.` : ''

  return (
    <>
      <Panel title={podium} description={`${roundText} Cada artista entra no pódio com uma sala.`.trim()}>
        {error && <p className="form__error form__error--block">{error}</p>}
        {!error && <Podium rooms={top} />}
      </Panel>

      <Panel
        title="Todas as salas"
        description={`Curtidas dadas nesta rodada. O placar zera ${reset}, e as curtidas de sempre continuam na sala.`}
      >
        {!rooms && !error && <TopListSkeleton />}
        {rooms?.length === 0 && (
          <div className="empty">
            <p>Nenhuma sala no ar ainda.</p>
            <a className="btn btn--sm" href="/publicar">Publicar sala</a>
          </div>
        )}
        {rooms?.length > 0 && <TopRows rooms={rooms} />}
        {hasMore && (
          <button type="button" className="btn btn--sm top-more" onClick={loadMore} disabled={loadingMore}>
            {loadingMore ? 'Carregando…' : 'Mostrar mais salas'}
          </button>
        )}
      </Panel>

      {winners?.length > 0 && (
        <Panel
          title="Vencedores da última rodada"
          description={`Apuração de ${awardDay.format(new Date(`${winners[0].award_date}T12:00:00Z`))}. Os 5 primeiros ganham a tag de Top.`}
        >
          <TopRows rooms={winners} />
        </Panel>
      )}
      {winners?.length === 0 && round && (
        <Panel
          title="Vencedores da última rodada"
          description={`A primeira apuração será em ${roundTime.format(round.end)}. Os 5 primeiros ganham a tag de Top.`}
        />
      )}
    </>
  )
}

// Os 3 primeiros em degraus: o 2º à esquerda, o 1º no meio e o 3º à direita.
// Lugar sem sala fica como vaga aberta.
function Podium({ rooms }) {
  if (!rooms) {
    return (
      <div className="podium" role="status" aria-label="Carregando o pódio">
        {[1, 2, 3].map((place) => (
          <div key={place} className={`podium__spot podium__spot--${place}`} aria-hidden="true">
            <div className="podium__card">
              <span className="podium__screen skeleton" />
              <Skeleton className="skeleton--text" width="70%" />
              <Skeleton className="skeleton--small" width="55%" />
            </div>
            <span className="podium__base" />
          </div>
        ))}
      </div>
    )
  }

  return (
    <ol className="podium">
      {[1, 2, 3].map((place) => {
        const room = rooms[place - 1]
        return (
          <li key={place} className={`podium__spot podium__spot--${place} ${room ? '' : 'podium__spot--empty'}`}>
            <div className="podium__card">
              <span className="podium__screen">
                {room?.coverUrl ? <LoadingImage src={room.coverUrl} loading="lazy" /> : <Static />}
              </span>
              {room ? (
                <>
                  <a className="podium__room" href={`/tv/${room.slug}`} title={room.title}>{room.title}</a>
                  <a className="podium__artist" href={profileUrl(room.artist_username)} title="Ver perfil">
                    <Avatar className="podium__avatar" username={room.artist_username} path={room.artist_avatar_path} />
                    <span className="podium__artist-name">@{room.artist_username}</span>
                  </a>
                  <span className="top-row__likes podium__likes" aria-label={`${room.likes} curtidas na rodada`}>
                    <HeartIcon filled className="top-row__heart" />
                    {room.likes}
                  </span>
                </>
              ) : (
                <span className="podium__open">Vaga aberta</span>
              )}
            </div>
            <span className="podium__base" aria-label={`${place}º lugar`}>
              {place}º
            </span>
          </li>
        )
      })}
    </ol>
  )
}

function TopRows({ rooms }) {
  return (
    <ol className="top-list">
      {rooms.map((room, index) => (
        <li key={room.rank ?? room.room_id ?? index}>
          {/* Um link não pode ficar dentro de outro: o da sala se estica por
              CSS para cobrir a linha, e o do @ fica por cima dele. */}
          <div className="top-row">
            <span className="top-row__rank">{room.rank ?? index + 1}</span>
            <span className="top-row__cover">
              {room.coverUrl && <LoadingImage src={room.coverUrl} loading="lazy" />}
            </span>
            <span className="top-row__info">
              {room.slug ? (
                <a className="top-row__room" href={`/tv/${room.slug}`} title={room.title}>{room.title}</a>
              ) : (
                <span className="top-row__room top-row__room--off">Sala fora do ar</span>
              )}
              <a className="top-row__artist" href={profileUrl(room.artist_username)} title="Ver perfil">
                <Avatar className="top-row__avatar" username={room.artist_username} path={room.artist_avatar_path} />
                <span className="top-row__artist-name">@{room.artist_username}</span>
                <ProfileTags role={room.artist_role} tags={room.artist_tags} hidden={room.artist_hidden_tags} awards={room.artist_awards} />
              </a>
            </span>
            {room.likes != null && (
              <span className="top-row__likes" aria-label={`${room.likes} curtidas na rodada`}>
                <HeartIcon filled className="top-row__heart" />
                {room.likes}
              </span>
            )}
          </div>
        </li>
      ))}
    </ol>
  )
}
