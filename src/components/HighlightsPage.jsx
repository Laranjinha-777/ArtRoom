import { useEffect, useState } from 'react'
import { getLastTopRound, getTopRound, getTopRoundWindow } from '../api/likes.js'
import { isSupabaseConfigured } from '../lib/supabase.js'
import { profileUrl } from '../lib/username.js'
import AppShell, { Panel } from './AppShell.jsx'
import Avatar from './Avatar.jsx'
import HeartIcon from './HeartIcon.jsx'
import LoadingImage from './LoadingImage.jsx'
import { TopListSkeleton } from './Skeleton.jsx'
import ProfileTags from './ProfileTags.jsx'

// O Top é em rodadas: só contam as curtidas dadas dentro da rodada, e no
// fechamento os 5 primeiros ganham a tag. As curtidas não são apagadas.
const SECTIONS = {
  semanal: { label: 'Top semanal', period: 'weekly', noun: 'semana' },
  mensal: { label: 'Top mensal', period: 'monthly', noun: 'mês' },
}

const roundTime = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  weekday: 'short',
  day: 'numeric',
  month: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

const awardDay = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', day: 'numeric', month: 'long' })

// /destaques: ranking da rodada atual e vencedores da rodada passada.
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

function TopRound({ label, period, noun }) {
  const [round, setRound] = useState(null)
  const [rooms, setRooms] = useState(null)
  const [winners, setWinners] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!isSupabaseConfigured) return setError('Supabase não configurado.')
    Promise.all([getTopRoundWindow(period), getTopRound(period), getLastTopRound(period)])
      .then(([roundWindow, current, last]) => {
        setRound(roundWindow)
        setRooms(current)
        setWinners(last)
      })
      .catch(() => setError('Não foi possível carregar o ranking.'))
  }, [period])

  const description = round
    ? `Curtidas dadas de ${roundTime.format(round.start)} até ${roundTime.format(round.end)}. Cada artista entra com uma sala.`
    : 'Curtidas dadas nesta rodada.'

  return (
    <>
      <Panel title={`${label} · rodada atual`} description={description}>
        {error && <p className="form__error form__error--block">{error}</p>}
        {!rooms && !error && <TopListSkeleton />}
        {rooms?.length === 0 && (
          <div className="empty">
            <p>Nenhuma curtida nesta {noun} ainda. A rodada está aberta!</p>
            <a className="btn btn--sm" href="/">Ir para a TV</a>
          </div>
        )}
        {rooms?.length > 0 && <TopRows rooms={rooms} />}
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
