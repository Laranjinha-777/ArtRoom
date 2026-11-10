import { useEffect, useState } from 'react'
import { getLastTopRound, getRoundPodium, getRoundRooms, getTopRoundWindow } from '../api/likes.js'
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
// fechamento o pódio ganha as tags de Top 1 a 3. As curtidas não são apagadas.
// O pódio mostra os ganhadores da rodada que já fechou; a lista de salas, o
// placar ao vivo da rodada atual.
const SECTIONS = {
  semanal: { label: 'Top semanal', period: 'weekly', podium: 'Pódio da semana passada', reset: 'toda segunda às 18:00' },
  mensal: { label: 'Top mensal', period: 'monthly', podium: 'Pódio do mês passado', reset: 'todo dia 30 às 18:00 (ou no último dia do mês)' },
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

// /destaques: pódio e vencedores da rodada passada e todas as salas com o
// placar ao vivo da rodada atual.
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
  const [lastRound, setLastRound] = useState(null)
  const [top, setTop] = useState(null)
  const [winners, setWinners] = useState(null)
  const [page, setPage] = useState(0)
  const [rooms, setRooms] = useState(null)
  const [hasNext, setHasNext] = useState(false)
  const [error, setError] = useState('')
  const [roomsError, setRoomsError] = useState('')

  useEffect(() => {
    if (!isSupabaseConfigured) return setError('Supabase não configurado.')
    Promise.all([getTopRoundWindow(period), getTopRoundWindow(period, 1), getRoundPodium(period), getLastTopRound(period)])
      .then(([roundWindow, lastWindow, podiumRooms, last]) => {
        setRound(roundWindow)
        setLastRound(lastWindow)
        setTop(podiumRooms)
        setWinners(last)
      })
      .catch(() => setError('Não foi possível carregar o ranking.'))
  }, [period])

  // Cada página traz PAGE_SIZE salas; pedir uma a mais diz se existe a próxima.
  useEffect(() => {
    if (!isSupabaseConfigured) return
    let current = true
    setRooms(null)
    setRoomsError('')
    getRoundRooms(period, PAGE_SIZE + 1, page * PAGE_SIZE)
      .then((data) => {
        if (!current) return
        setRooms(data.slice(0, PAGE_SIZE))
        setHasNext(data.length > PAGE_SIZE)
      })
      .catch(() => current && setRoomsError('Não foi possível carregar as salas.'))
    return () => {
      current = false
    }
  }, [period, page])

  const goToPage = (next) => {
    setPage(next)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const firstPage = page === 0
  let podiumText = ''
  if (top?.length > 0 && lastRound) {
    podiumText = `Ganhadores da rodada de ${roundTime.format(lastRound.start)} até ${roundTime.format(lastRound.end)}, que levaram as tags de Top 1 a 3.`
  } else if (top?.length === 0 && round) {
    podiumText = `Ainda não houve apuração. O primeiro pódio sai em ${roundTime.format(round.end)}.`
  }

  return (
    <>
      <Panel title={podium} description={podiumText}>
        {error && <p className="form__error form__error--block">{error}</p>}
        {!error && <Podium rooms={top} />}
      </Panel>

      {/* Os vencedores da rodada passada ficam só na primeira página. */}
      {firstPage && winners?.length > 0 && (
        <Panel
          title="Vencedores da última rodada"
          description={`Apuração de ${awardDay.format(new Date(`${winners[0].award_date}T12:00:00Z`))}. As 5 salas mais curtidas e as do pódio, que ganham as tags de Top 1 a 3.`}
        >
          <TopRows rooms={winners} />
        </Panel>
      )}

      <Panel
        title={firstPage ? 'Todas as salas' : `Todas as salas · página ${page + 1}`}
        description={`Placar ao vivo da rodada atual${round ? `, que fecha em ${roundTime.format(round.end)}` : ''} e decide o próximo pódio. Só contam curtidas dadas nesta rodada: o placar zera ${reset}, e as curtidas de sempre continuam na sala.`}
      >
        {roomsError && <p className="form__error form__error--block">{roomsError}</p>}
        {!rooms && !roomsError && <TopListSkeleton />}
        {rooms?.length === 0 && firstPage && (
          <div className="empty">
            <p>Nenhuma sala no ar ainda.</p>
            <a className="btn btn--sm" href="/publicar">Publicar sala</a>
          </div>
        )}
        {rooms?.length === 0 && !firstPage && <p className="panel__description">Não há mais salas nesta lista.</p>}
        {rooms?.length > 0 && <TopRows rooms={rooms} start={page * PAGE_SIZE} />}
        {(page > 0 || hasNext) && (
          <nav className="top-pager" aria-label="Páginas da lista de salas">
            <button type="button" className="btn btn--sm" onClick={() => goToPage(page - 1)} disabled={page === 0 || !rooms}>
              ← Página anterior
            </button>
            <span className="top-pager__page">Página {page + 1}</span>
            <button type="button" className="btn btn--sm" onClick={() => goToPage(page + 1)} disabled={!hasNext || !rooms}>
              Próxima página →
            </button>
          </nav>
        )}
      </Panel>
    </>
  )
}

// Os 3 ganhadores em degraus: o 2º à esquerda, o 1º no meio e o 3º à direita.
// Lugar sem ganhador fica como vaga aberta.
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
        const room = rooms.find((winner) => winner.place === place)
        return (
          <li key={place} className={`podium__spot podium__spot--${place} ${room ? '' : 'podium__spot--empty'}`}>
            <div className="podium__card">
              <span className="podium__screen">
                {room?.coverUrl ? <LoadingImage src={room.coverUrl} loading="lazy" /> : <Static />}
              </span>
              {room ? (
                <>
                  {room.slug ? (
                    <a className="podium__room" href={`/tv/${room.slug}`} title={room.title}>{room.title}</a>
                  ) : (
                    <span className="podium__room top-row__room--off">Sala fora do ar</span>
                  )}
                  <a className="podium__artist" href={profileUrl(room.artist_username)} title="Ver perfil">
                    <Avatar className="podium__avatar" username={room.artist_username} path={room.artist_avatar_path} />
                    <span className="podium__artist-name">@{room.artist_username}</span>
                  </a>
                  {room.likes != null && (
                    <span className="top-row__likes podium__likes" aria-label={`${room.likes} curtidas na rodada`}>
                      <HeartIcon filled className="top-row__heart" />
                      {room.likes}
                    </span>
                  )}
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

// start: quantas salas vieram nas páginas anteriores (a numeração continua).
function TopRows({ rooms, start = 0 }) {
  return (
    <ol className="top-list">
      {rooms.map((room, index) => (
        <li key={room.rank ?? room.room_id ?? index}>
          {/* Um link não pode ficar dentro de outro: o da sala se estica por
              CSS para cobrir a linha, e o do @ fica por cima dele. */}
          <div className="top-row">
            <span className="top-row__rank">{room.rank ?? start + index + 1}</span>
            <span className="top-row__cover">
              {room.coverUrl && <LoadingImage src={room.coverUrl} loading="lazy" />}
            </span>
            <span className="top-row__info">
              <span className="top-row__title-line">
                {room.slug ? (
                  <a className="top-row__room" href={`/tv/${room.slug}`} title={room.title}>{room.title}</a>
                ) : (
                  <span className="top-row__room top-row__room--off">Sala fora do ar</span>
                )}
                {room.podium_place && (
                  <span className={`podium-chip podium-chip--${room.podium_place}`}>{room.podium_place}º no pódio</span>
                )}
              </span>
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
