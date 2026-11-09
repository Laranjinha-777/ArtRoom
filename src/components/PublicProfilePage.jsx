import { useEffect, useState } from 'react'
import { setColorAccess, setProfileAccess } from '../api/admin.js'
import { getPublicProfile } from '../api/profiles.js'
import { listArtistPublishedRooms, listRooms } from '../api/rooms.js'
import { useProfile } from '../hooks/useProfile.js'
import { useProfileAwards } from '../hooks/useProfileAwards.js'
import { useSession } from '../hooks/useSession.js'
import { profileColor } from '../lib/accent.js'
import { socialUrl } from '../lib/social.js'
import AppShell, { Panel } from './AppShell.jsx'
import Avatar from './Avatar.jsx'
import { accountAccess } from './ProfileTags.jsx'
import ProfileTagsEditor from './ProfileTagsEditor.jsx'
import RoomCard, { formatDate } from './RoomCard.jsx'
import Skeleton, { IdentitySkeleton, RoomGridSkeleton, SkeletonGroup } from './Skeleton.jsx'
import { SocialIcon } from './SocialLinks.jsx'

// /u/<username>: perfil de um artista, só para ver. Não tem campos de edição; quem
// edita o próprio perfil faz isso em /perfil. A exceção é o admin, que muda as tags.
export default function PublicProfilePage({ username }) {
  const session = useSession()
  const viewer = useProfile(session)
  const [profile, setProfile] = useState(undefined) // undefined: carregando; null: não existe
  const [rooms, setRooms] = useState(null)
  const [error, setError] = useState('')

  const viewerIsAdmin = viewer?.role === 'admin'
  const awards = useProfileAwards(profile?.id)
  const [colorBusy, setColorBusy] = useState(false)
  const [colorError, setColorError] = useState('')
  const profileId = profile?.id
  const profileActive = profile?.active

  useEffect(() => {
    let active = true
    getPublicProfile(username)
      .then((found) => active && setProfile(found))
      .catch((e) => active && setError(e.message))
    return () => {
      active = false
    }
  }, [username])

  // As salas de conta suspensa ou banida não são públicas: só o login de admin as lê.
  useEffect(() => {
    if (!profileId || (!profileActive && !viewerIsAdmin)) return
    let active = true
    const load = profileActive
      ? listArtistPublishedRooms(profileId)
      : listRooms({ artistId: profileId }).then((list) => list.filter((room) => room.publication_status === 'published'))
    load.then((list) => active && setRooms(list)).catch((e) => active && setError(e.message))
    return () => {
      active = false
    }
  }, [profileId, profileActive, viewerIsAdmin])

  if (error && profile === undefined) {
    return (
      <AppShell crt title={`@${username}`}>
        <p className="form__error form__error--block">{error}</p>
      </AppShell>
    )
  }
  // Conta suspensa ou banida: espera saber quem está vendo antes de decidir.
  const checkingViewer = profile?.active === false && viewer === undefined
  if (profile === undefined || checkingViewer) {
    return (
      <AppShell crt title={`@${username}`}>
        <Panel>
          <SkeletonGroup label="Carregando perfil">
            <IdentitySkeleton showEmail={false} />
          </SkeletonGroup>
        </Panel>
        <Panel title="Publicações">
          <RoomGridSkeleton />
        </Panel>
      </AppShell>
    )
  }
  if (!profile || (!profile.active && !viewerIsAdmin)) {
    return (
      <AppShell crt title="Perfil não encontrado" subtitle="Esse perfil não existe ou não está disponível.">
        <Panel>
          <a className="btn" href="/">Voltar para a TV</a>
        </Panel>
      </AppShell>
    )
  }

  const isOwner = session?.user?.id === profile.id
  const count = rooms?.length ?? 0

  return (
    <AppShell crt
      title={`@${profile.username}`}
      accent={profileColor(profile)}
      actions={isOwner ? <a className="btn" href="/perfil">Editar meu perfil</a> : undefined}
    >
      <Panel>
        <div className="identity">
          <Avatar className="identity__avatar" username={profile.username} path={profile.avatar_path} />
          <div className="identity__text">
            <div className="identity__name">
              <strong>@{profile.username}</strong>
              <ProfileTagsEditor
                role={profile.role}
                tags={profile.tags}
                hidden={profile.hidden_tags}
                awards={awards}
                viewer={accountAccess(viewer)}
                isSelf={isOwner}
                targetActive={profile.active}
                onSave={async ({ admin, tags }) => {
                  await setProfileAccess(profile.id, { admin, tags })
                  // O banco volta a mostrar as tags recém-recebidas.
                  setProfile(await getPublicProfile(username))
                }}
              />
            </div>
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
        {accountAccess(viewer).isDev && (
          <label className="color-access">
            Cores da conta
            <select
              value={profile.color_access}
              disabled={colorBusy}
              onChange={async (e) => {
                setColorBusy(true)
                setColorError('')
                try {
                  await setColorAccess(profile.id, e.target.value)
                  setProfile(await getPublicProfile(username))
                } catch (err) {
                  setColorError(err.message)
                } finally {
                  setColorBusy(false)
                }
              }}
            >
              <option value="none">Sem cores</option>
              <option value="orange">Verde e laranja</option>
              <option value="free">Qualquer cor</option>
            </select>
            {colorError && <span className="form__error">{colorError}</span>}
          </label>
        )}
        {!profile.active && (
          <p className="form__error form__error--block">
            {profile.account_status === 'banned'
              ? 'Conta banida'
              : `Conta suspensa até ${formatDate(profile.suspended_until)}`}
            : só administradores veem este perfil.
          </p>
        )}
      </Panel>

      <Panel
        title="Publicações"
        description={rooms ? `${count} sala${count === 1 ? '' : 's'}` : !error && <Skeleton className="skeleton--small" width="56px" />}
      >
        {error && <p className="form__error form__error--block">{error}</p>}
        {!rooms && !error && <RoomGridSkeleton />}
        {rooms?.length === 0 && (
          <div className="empty">
            <p>Nenhuma sala publicada ainda.</p>
          </div>
        )}
        {rooms?.length > 0 && (
          <ul className="room-grid">
            {rooms.map((room) => (
              <RoomCard
                key={room.id}
                room={room}
                actions={
                  <>
                    {profile.active && <a className="btn btn--sm" href={`/tv/${room.slug}`}>Ver na TV</a>}
                    <a className="btn btn--sm btn--ghost" href={`/r/${room.slug}`}>Página</a>
                  </>
                }
              />
            ))}
          </ul>
        )}
      </Panel>
    </AppShell>
  )
}
