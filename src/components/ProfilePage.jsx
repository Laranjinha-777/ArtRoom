import { useCallback, useEffect, useState } from 'react'
import { USERNAME_PATTERN, getProfile, isUsernameAvailable, signOut, updateProfile } from '../api/auth.js'
import { deleteRoom, listRooms } from '../api/rooms.js'
import { useSession } from '../hooks/useSession.js'
import { SOCIALS, parseSocial, socialUrl } from '../lib/social.js'
import { isSupabaseConfigured } from '../lib/supabase.js'
import { SocialIcon } from './SocialLinks.jsx'

const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—'

// /perfil: o próprio artista muda nome e redes sociais e vê (e apaga) as
// salas que publicou.
export default function ProfilePage() {
  const session = useSession()

  if (!isSupabaseConfigured) return <Shell><p className="form__error">Supabase não configurado.</p></Shell>
  if (session === undefined) return <Shell><p className="form__note">Carregando…</p></Shell>
  if (!session) {
    return (
      <Shell>
        <p className="form__note">Entre na sua conta para ver o seu perfil.</p>
        <a className="form__submit" href="/entrar?next=/perfil">Entrar</a>
      </Shell>
    )
  }

  return (
    <Shell>
      <ProfileEditor userId={session.user.id} email={session.user.email} />
      <MyRooms userId={session.user.id} />
    </Shell>
  )
}

function Shell({ children }) {
  return (
    <main className="page page--wide profile">
      <a className="page__back" href="/">← Voltar para a TV</a>
      <h1 className="page__title">Seu perfil</h1>
      {children}
    </main>
  )
}

// ---------------------------------------------------------------- Conta

function ProfileEditor({ userId, email }) {
  const [profile, setProfile] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [instagram, setInstagram] = useState('')
  const [pinterest, setPinterest] = useState('')
  const [availability, setAvailability] = useState(null) // null | 'checking' | 'free' | 'taken'
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    getProfile(userId)
      .then((p) => {
        if (!p) return setLoadError('Perfil não encontrado.')
        setProfile(p)
        setUsername(p.username)
        setDisplayName(p.display_name ?? '')
        setInstagram(p.instagram_username ? `@${p.instagram_username}` : '')
        setPinterest(p.pinterest_username ?? '')
      })
      .catch((e) => setLoadError(e.message))
  }, [userId])

  const usernameChanged = profile && username !== profile.username
  const usernameValid = USERNAME_PATTERN.test(username)

  useEffect(() => {
    if (!usernameChanged || !usernameValid) return setAvailability(null)
    setAvailability('checking')
    let active = true
    const timer = setTimeout(() => {
      isUsernameAvailable(username)
        .then((free) => active && setAvailability(free ? 'free' : 'taken'))
        .catch(() => active && setAvailability(null))
    }, 400)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [username, usernameChanged, usernameValid])

  if (loadError) return <p className="form__error form__error--block">{loadError}</p>
  if (!profile) return <p className="form__note">Carregando perfil…</p>

  const ig = parseSocial('instagram', instagram)
  const pin = parseSocial('pinterest', pinterest)
  const usernameProblem = !usernameValid
    ? 'De 3 a 30 caracteres: letras minúsculas, números e _.'
    : availability === 'taken'
      ? 'Esse nome já está em uso.'
      : null

  const onSubmit = async (e) => {
    e.preventDefault()
    setSaved(false)
    setError('')
    if (usernameProblem || ig.error || pin.error) return setError('Confira os campos marcados.')
    setBusy(true)
    try {
      const fields = {
        username,
        display_name: displayName.trim() || null,
        instagram_username: ig.username,
        pinterest_username: pin.username,
      }
      await updateProfile(userId, fields)
      setProfile({ ...profile, ...fields })
      setSaved(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const shownName = displayName.trim() || username
  const suspendedUntil = profile.account_status === 'suspended' ? new Date(profile.suspended_until) : null
  const restricted = profile.account_status === 'banned' || (suspendedUntil && suspendedUntil > new Date())

  return (
    <section className="profile__card">
      <header className="profile__head">
        <span className="profile__avatar" aria-hidden="true">{shownName.charAt(0).toUpperCase()}</span>
        <div className="profile__who">
          <strong>{shownName}</strong>
          <span>@{profile.username} · {email}</span>
          <div className="profile__socials">
            {profile.instagram_username && (
              <a href={socialUrl('instagram', profile.instagram_username)} target="_blank" rel="noreferrer">
                <SocialIcon network="instagram" /> @{profile.instagram_username}
              </a>
            )}
            {profile.pinterest_username && (
              <a href={socialUrl('pinterest', profile.pinterest_username)} target="_blank" rel="noreferrer">
                <SocialIcon network="pinterest" /> {profile.pinterest_username}
              </a>
            )}
          </div>
        </div>
        <button className="profile__signout" onClick={() => signOut().then(() => window.location.assign('/'))}>
          Sair
        </button>
      </header>

      {restricted && (
        <p className="form__error form__error--block">
          {suspendedUntil
            ? `Sua conta está suspensa até ${suspendedUntil.toLocaleDateString('pt-BR')}: suas salas não aparecem na TV.`
            : 'Sua conta foi banida: suas salas não aparecem na TV.'}
        </p>
      )}

      <form className="form profile__form" onSubmit={onSubmit} noValidate>
        <div className="profile__row">
          <label className="form__field">
            <span>Nome de usuário</span>
            <input
              value={username}
              maxLength={30}
              autoComplete="username"
              onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s/g, '_'))}
            />
            {usernameProblem && <small className="form__error">{usernameProblem}</small>}
            {!usernameProblem && usernameChanged && availability === 'checking' && <small className="form__note">Conferindo…</small>}
            {!usernameProblem && usernameChanged && availability === 'free' && <small className="form__ok">@{username} está livre.</small>}
          </label>

          <label className="form__field">
            <span>Nome de exibição</span>
            <input value={displayName} maxLength={60} placeholder={username} onChange={(e) => setDisplayName(e.target.value)} />
            <small className="form__note">É o nome que aparece na TV, em "por …".</small>
          </label>
        </div>

        <div className="profile__row">
          <SocialField network="instagram" value={instagram} onChange={setInstagram} parsed={ig} placeholder="@seuperfil" />
          <SocialField network="pinterest" value={pinterest} onChange={setPinterest} parsed={pin} placeholder="seuperfil" />
        </div>
        <small className="form__note">Os links do Instagram e do Pinterest aparecem na TV junto das suas artes.</small>

        {error && <p className="form__error form__error--block">{error}</p>}
        {saved && <p className="form__ok">Perfil salvo.</p>}
        <button className="form__submit" disabled={busy}>{busy ? 'Salvando…' : 'Salvar perfil'}</button>
      </form>
    </section>
  )
}

function SocialField({ network, value, onChange, parsed, placeholder }) {
  const { name } = SOCIALS[network]
  return (
    <label className="form__field">
      <span className="profile__label">
        <SocialIcon network={network} /> {name} <em>(opcional)</em>
      </span>
      <input value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      {parsed.error && <small className="form__error">{parsed.error}</small>}
      {!parsed.error && parsed.username && (
        <small className="form__ok">
          Link: <a href={socialUrl(network, parsed.username)} target="_blank" rel="noreferrer">{socialUrl(network, parsed.username)}</a>
        </small>
      )}
    </label>
  )
}

// ---------------------------------------------------------------- Salas

function MyRooms({ userId }) {
  const [rooms, setRooms] = useState(null)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)

  const reload = useCallback(
    () =>
      listRooms({ artistId: userId })
        .then(setRooms)
        .catch((e) => setError(e.message)),
    [userId],
  )

  useEffect(() => {
    reload()
  }, [reload])

  const onDelete = async (room) => {
    if (!window.confirm(`Apagar a sala "${room.title}"? As artes e a música dela somem da TV e não dá para desfazer.`)) return
    setBusyId(room.id)
    setError('')
    try {
      await deleteRoom(room)
      await reload()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section className="profile__rooms">
      <div className="profile__rooms-head">
        <h2>Minhas publicações</h2>
        <a className="admin__btn" href="/publicar">+ Nova sala</a>
      </div>

      {error && <p className="form__error form__error--block">{error}</p>}
      {!rooms && !error && <p className="form__note">Carregando suas salas…</p>}
      {rooms?.length === 0 && (
        <p className="form__note">Você ainda não publicou nenhuma sala. <a className="form__link" href="/publicar">Publicar a primeira</a></p>
      )}

      {rooms?.length > 0 && (
        <ul className="admin__grid">
          {rooms.map((room) => {
            const live = room.publication_status === 'published' && room.moderation_status === 'active'
            return (
              <li key={room.id} className="admin__card">
                <div className="admin__cover">
                  {room.coverUrl ? <img src={room.coverUrl} alt="" loading="lazy" /> : <span>{room.artworks.length ? 'MODELO 3D' : 'SEM ARTE'}</span>}
                </div>
                <div className="admin__card-body">
                  <strong className="admin__card-title">{room.title}</strong>
                  <span className="admin__muted">{formatDate(room.published_at ?? room.created_at)}</span>
                  <span className="admin__muted">
                    {room.artworks.length} arte(s) · {room.likes_count} like(s){room.music ? ` · ♪ ${room.music.title}` : ''}
                  </span>
                  <div className="admin__badges">
                    {live && <span className="badge badge--ok">no ar</span>}
                    {room.publication_status === 'draft' && <span className="badge">rascunho</span>}
                    {room.moderation_status === 'banned' && <span className="badge badge--danger">removida pela moderação</span>}
                  </div>
                </div>
                <div className="admin__actions">
                  {live && <a className="admin__btn" href={`/tv/${room.slug}`}>Ver na TV</a>}
                  <a className="admin__btn" href={`/r/${room.slug}`}>Página</a>
                  <button className="admin__btn admin__btn--danger" onClick={() => onDelete(room)} disabled={busyId === room.id}>
                    {busyId === room.id ? 'Apagando…' : 'Apagar'}
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
