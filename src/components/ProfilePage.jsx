import { useCallback, useEffect, useState } from 'react'
import { getProfile, isUsernameAvailable, updateProfile } from '../api/auth.js'
import { getMyDonorCode, removeAvatar, uploadAvatar } from '../api/profiles.js'
import { deleteRoom, listRooms, setRoomTextColor } from '../api/rooms.js'
import { useProfileAwards } from '../hooks/useProfileAwards.js'
import { useProfile } from '../hooks/useProfile.js'
import { useSession } from '../hooks/useSession.js'
import { SOCIALS, parseSocial, socialUrl } from '../lib/social.js'
import { isSupabaseConfigured } from '../lib/supabase.js'
import { USERNAME_HINT, cleanUsernameInput, isValidUsername, profileUrl, usernameKey } from '../lib/username.js'
import AppShell, { Panel } from './AppShell.jsx'
import AvatarPicker from './AvatarPicker.jsx'
import ProfileTagsVisibility from './ProfileTagsVisibility.jsx'
import ColorChoice from './ColorChoice.jsx'
import RoomCard from './RoomCard.jsx'
import Skeleton, { ProfileFormSkeleton, RoomGridSkeleton } from './Skeleton.jsx'
import { SocialIcon } from './SocialLinks.jsx'

// /perfil: o próprio artista muda a foto, o @ e as redes sociais e vê (e apaga) as
// salas que publicou.
export default function ProfilePage() {
  const session = useSession()

  if (!isSupabaseConfigured) {
    return (
      <AppShell crt active="perfil" title="Seu perfil">
        <p className="form__error form__error--block">Supabase não configurado.</p>
      </AppShell>
    )
  }
  if (session === undefined) {
    return (
      <AppShell crt active="perfil" title="Seu perfil">
        <Panel title="Sua conta">
          <ProfileFormSkeleton />
        </Panel>
        <Panel title="Minhas publicações">
          <RoomGridSkeleton />
        </Panel>
      </AppShell>
    )
  }
  if (!session) {
    return (
      <AppShell crt active="perfil" title="Seu perfil" subtitle="Entre na sua conta para ver e editar o seu perfil.">
        <Panel>
          <a className="btn" href="/entrar?next=/perfil">Entrar</a>
        </Panel>
      </AppShell>
    )
  }

  return (
    <AppShell crt
      active="perfil"
      title="Seu perfil"
      subtitle="Seu @ e suas redes aparecem na TV junto das suas artes."
      actions={<a className="btn" href="/publicar">＋ Nova sala</a>}
    >
      <ProfileEditor userId={session.user.id} email={session.user.email} />
      <DonorCode />
      <MyRooms userId={session.user.id} />
    </AppShell>
  )
}

// ---------------------------------------------------------------- Conta

function ProfileEditor({ userId, email }) {
  const [profile, setProfile] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [username, setUsername] = useState('')
  const [instagram, setInstagram] = useState('')
  const [pinterest, setPinterest] = useState('')
  const [availability, setAvailability] = useState(null) // null | 'checking' | 'free' | 'taken'
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [avatarBusy, setAvatarBusy] = useState(null) // null | 'upload' | 'remove'
  const [avatarError, setAvatarError] = useState('')
  const awards = useProfileAwards(userId)
  const [colorBusy, setColorBusy] = useState(false)
  const [colorError, setColorError] = useState('')

  useEffect(() => {
    getProfile(userId)
      .then((p) => {
        if (!p) return setLoadError('Perfil não encontrado.')
        setProfile(p)
        setUsername(p.username)
        setInstagram(p.instagram_username ? `@${p.instagram_username}` : '')
        setPinterest(p.pinterest_username ?? '')
      })
      .catch((e) => setLoadError(e.message))
  }, [userId])

  const usernameChanged = profile && username !== profile.username
  const usernameValid = isValidUsername(username)
  // Trocar só maiúsculas e minúsculas continua sendo o mesmo nome, que já é da pessoa.
  const usernameKeyChanged = profile && usernameKey(username) !== usernameKey(profile.username)

  useEffect(() => {
    if (!usernameKeyChanged || !usernameValid) return setAvailability(null)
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
  }, [username, usernameKeyChanged, usernameValid])

  if (loadError) return <p className="form__error form__error--block">{loadError}</p>
  if (!profile) {
    return (
      <Panel title="Sua conta">
        <ProfileFormSkeleton />
      </Panel>
    )
  }

  const ig = parseSocial('instagram', instagram)
  const pin = parseSocial('pinterest', pinterest)
  const usernameProblem = !usernameValid
    ? USERNAME_HINT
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
      const fields = { username, instagram_username: ig.username, pinterest_username: pin.username }
      await updateProfile(userId, fields)
      setProfile({ ...profile, ...fields })
      setSaved(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  // A foto é salva assim que é ajustada, sem depender de "Salvar alterações".
  const changeAvatar = async (kind, action) => {
    setAvatarBusy(kind)
    setAvatarError('')
    try {
      const avatar_path = await action()
      setProfile((current) => ({ ...current, avatar_path }))
    } catch (e) {
      setAvatarError(e.message)
    } finally {
      setAvatarBusy(null)
    }
  }

  // Salva na hora; o aviso de perfil atualizado troca a cor do site.
  const changeAccent = async (accent_color) => {
    setColorBusy(true)
    setColorError('')
    try {
      await updateProfile(userId, { accent_color })
      setProfile((current) => ({ ...current, accent_color }))
    } catch (e) {
      setColorError(e.message)
    } finally {
      setColorBusy(false)
    }
  }

  const suspendedUntil = profile.account_status === 'suspended' ? new Date(profile.suspended_until) : null
  const restricted = profile.account_status === 'banned' || (suspendedUntil && suspendedUntil > new Date())

  return (
    <Panel title="Sua conta" description="Como você aparece no ArtRoom.">
      <div className="identity">
        <AvatarPicker
          username={profile.username}
          path={profile.avatar_path}
          busy={Boolean(avatarBusy)}
          onCrop={(blob) => changeAvatar('upload', () => uploadAvatar(userId, blob, profile.avatar_path))}
          onError={setAvatarError}
        />
        <div className="identity__text">
          <div className="identity__name">
            <strong>@{profile.username}</strong>
            <ProfileTagsVisibility
              role={profile.role}
              tags={profile.tags}
              hidden={profile.hidden_tags}
              awards={awards}
              onSave={async (hidden_tags) => {
                await updateProfile(userId, { hidden_tags })
                setProfile((current) => ({ ...current, hidden_tags }))
              }}
            />
          </div>
          <span>{email}</span>
          <div className="identity__socials">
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
      </div>

      <div className="avatar-controls">
        {profile.avatar_path && (
          <button
            type="button"
            className="btn btn--sm btn--ghost"
            disabled={Boolean(avatarBusy)}
            onClick={() =>
              changeAvatar('remove', () => removeAvatar(userId, profile.avatar_path).then(() => null))
            }
          >
            {avatarBusy === 'remove' ? 'Removendo…' : 'Remover foto'}
          </button>
        )}
        <a className="btn btn--sm btn--ghost" href={profileUrl(profile.username)}>Ver meu perfil público</a>
        <small className="form__note">
          {avatarBusy === 'upload' ? 'Enviando a foto…' : 'Clique no + para colocar ou trocar a foto (PNG, JPG ou WEBP).'}
        </small>
        {avatarError && <p className="form__error form__error--block">{avatarError}</p>}
      </div>

      {profile.color_access !== 'none' && (
        <div className="site-color">
          <h3 className="site-color__title">Cor do site</h3>
          <small className="form__note">
            {profile.color_access === 'free'
              ? 'Muda a cor do site para você. Também aparece para quem abrir o seu perfil.'
              : 'Muda a cor do site para você.'}
          </small>
          <ColorChoice
            access={profile.color_access}
            value={profile.accent_color}
            showDefault={false}
            disabled={colorBusy}
            onChange={changeAccent}
          />
          {colorError && <p className="form__error form__error--block">{colorError}</p>}
        </div>
      )}

      {restricted && (
        <p className="form__error form__error--block">
          {suspendedUntil
            ? `Sua conta está suspensa até ${suspendedUntil.toLocaleDateString('pt-BR')}: suas salas não aparecem na TV.`
            : 'Sua conta foi banida: suas salas não aparecem na TV.'}
        </p>
      )}

      <form className="form" onSubmit={onSubmit} noValidate>
        <label className="form__field">
          <span>Nome de usuário</span>
          <span className="input-prefix">
            <span aria-hidden="true">@</span>
            <input
              value={username}
              maxLength={30}
              autoComplete="username"
              onChange={(e) => setUsername(cleanUsernameInput(e.target.value))}
            />
          </span>
          {usernameProblem && <small className="form__error">{usernameProblem}</small>}
          {!usernameProblem && usernameKeyChanged && availability === 'checking' && <small className="form__note">Conferindo…</small>}
          {!usernameProblem && usernameKeyChanged && availability === 'free' && <small className="form__ok">@{username} está livre.</small>}
          {!usernameProblem && usernameChanged && !usernameKeyChanged && <small className="form__ok">Muda só as maiúsculas e minúsculas do seu nome.</small>}
          {!usernameChanged && <small className="form__note">É o nome que aparece na TV, em "por @…".</small>}
        </label>

        <div className="form__row">
          <SocialField network="instagram" value={instagram} onChange={setInstagram} parsed={ig} placeholder="@seuperfil" />
          <SocialField network="pinterest" value={pinterest} onChange={setPinterest} parsed={pin} placeholder="seuperfil" />
        </div>

        {error && <p className="form__error form__error--block">{error}</p>}
        <div className="form__footer">
          {saved && <span className="form__ok">✓ Perfil salvo.</span>}
          <button className="btn" disabled={busy}>{busy ? 'Salvando…' : 'Salvar alterações'}</button>
        </div>
      </form>
    </Panel>
  )
}

function SocialField({ network, value, onChange, parsed, placeholder }) {
  const { name } = SOCIALS[network]
  return (
    <label className="form__field">
      <span className="form__label-icon">
        <SocialIcon network={network} /> {name} <em>(opcional)</em>
      </span>
      <input value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      {parsed.error && <small className="form__error">{parsed.error}</small>}
      {!parsed.error && parsed.username && (
        <small className="form__ok form__link-line">
          <a href={socialUrl(network, parsed.username)} target="_blank" rel="noreferrer">{socialUrl(network, parsed.username)}</a>
        </small>
      )}
    </label>
  )
}

// ---------------------------------------------------------------- Apoio

const KOFI_PAGE = 'https://ko-fi.com/artroomm'

function DonorCode() {
  const [code, setCode] = useState(null)

  useEffect(() => {
    getMyDonorCode().then(setCode).catch(() => setCode(null))
  }, [])

  if (!code) return null
  return (
    <Panel title="Apoie o ArtRoom" description="Doações pelo Ko-fi rendem medalhas e cores no seu perfil.">
      <div className="donor-code">
        <small className="form__note">Cole este código na mensagem da doação para ela contar na sua conta:</small>
        <code className="donor-code__value">{code}</code>
        <a className="btn btn--sm" href={KOFI_PAGE} target="_blank" rel="noreferrer">Doar pelo Ko-fi</a>
      </div>
    </Panel>
  )
}

// ---------------------------------------------------------------- Salas

function MyRooms({ userId }) {
  const session = useSession()
  const colorAccess = useProfile(session)?.color_access ?? 'none'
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

  const onRoomColor = async (room, color) => {
    setError('')
    try {
      await setRoomTextColor(room.id, color)
      setRooms((current) => current.map((r) => (r.id === room.id ? { ...r, text_color: color } : r)))
    } catch (e) {
      setError(e.message)
    }
  }

  const count = rooms?.length ?? 0

  return (
    <Panel
      title="Minhas publicações"
      description={rooms ? `${count} sala${count === 1 ? '' : 's'}` : !error && <Skeleton className="skeleton--small" width="56px" />}
    >
      {error && <p className="form__error form__error--block">{error}</p>}
      {!rooms && !error && <RoomGridSkeleton label="Carregando suas salas" />}
      {rooms?.length === 0 && (
        <div className="empty">
          <p>Você ainda não publicou nenhuma sala.</p>
          <a className="btn" href="/publicar">Publicar a primeira</a>
        </div>
      )}

      {rooms?.length > 0 && (
        <ul className="room-grid">
          {rooms.map((room) => {
            const live = room.publication_status === 'published' && room.moderation_status === 'active'
            return (
              <RoomCard
                key={room.id}
                room={room}
                badges={
                  <>
                    {live && <span className="badge badge--ok">no ar</span>}
                    {room.publication_status === 'draft' && <span className="badge">rascunho</span>}
                    {room.moderation_status === 'banned' && <span className="badge badge--danger">removida</span>}
                  </>
                }
                actions={
                  <>
                    {live && <a className="btn btn--sm" href={`/tv/${room.slug}`}>Ver na TV</a>}
                    <a className="btn btn--sm btn--ghost" href={`/r/${room.slug}`}>Página</a>
                    <button className="btn btn--sm btn--danger" onClick={() => onDelete(room)} disabled={busyId === room.id}>
                      {busyId === room.id ? 'Apagando…' : 'Apagar'}
                    </button>
                    {colorAccess !== 'none' && (
                      <div className="room-card__color">
                        <small className="form__note">Cor da fonte na TV</small>
                        <ColorChoice access={colorAccess} value={room.text_color} onChange={(color) => onRoomColor(room, color)} />
                      </div>
                    )}
                  </>
                }
              />
            )
          })}
        </ul>
      )}
    </Panel>
  )
}
