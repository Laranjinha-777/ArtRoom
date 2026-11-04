import { useEffect, useState } from 'react'
import { setProfileTags } from '../api/admin.js'
import { getPublicProfile } from '../api/profiles.js'
import { listArtistPublishedRooms } from '../api/rooms.js'
import { useProfile } from '../hooks/useProfile.js'
import { useSession } from '../hooks/useSession.js'
import { socialUrl } from '../lib/social.js'
import AppShell, { Panel } from './AppShell.jsx'
import Avatar from './Avatar.jsx'
import ProfileTagsEditor from './ProfileTagsEditor.jsx'
import RoomCard from './RoomCard.jsx'
import { SocialIcon } from './SocialLinks.jsx'

// /u/<username>: perfil de um artista, só para ver. Não tem campos de edição; quem
// edita o próprio perfil faz isso em /perfil. A exceção é o admin, que muda as tags.
export default function PublicProfilePage({ username }) {
  const session = useSession()
  const viewer = useProfile(session)
  const [profile, setProfile] = useState(undefined) // undefined: carregando; null: não existe
  const [rooms, setRooms] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getPublicProfile(username)
      .then(async (found) => {
        if (!active) return
        setProfile(found)
        if (!found) return
        const list = await listArtistPublishedRooms(found.id)
        if (active) setRooms(list)
      })
      .catch((e) => active && setError(e.message))
    return () => {
      active = false
    }
  }, [username])

  if (error && profile === undefined) {
    return (
      <AppShell title={`@${username}`}>
        <p className="form__error form__error--block">{error}</p>
      </AppShell>
    )
  }
  if (profile === undefined) {
    return (
      <AppShell title={`@${username}`}>
        <p className="form__note">Carregando…</p>
      </AppShell>
    )
  }
  if (!profile) {
    return (
      <AppShell title="Perfil não encontrado" subtitle="Esse perfil não existe ou não está disponível.">
        <Panel>
          <a className="btn" href="/">Voltar para a TV</a>
        </Panel>
      </AppShell>
    )
  }

  const isOwner = session?.user?.id === profile.id
  const count = rooms?.length ?? 0

  return (
    <AppShell
      title={`@${profile.username}`}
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
                canEdit={viewer?.role === 'admin'}
                onSave={async (tags) => {
                  await setProfileTags(profile.id, tags)
                  setProfile((current) => ({ ...current, tags }))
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
      </Panel>

      <Panel title="Publicações" description={rooms ? `${count} sala${count === 1 ? '' : 's'}` : undefined}>
        {error && <p className="form__error form__error--block">{error}</p>}
        {!rooms && !error && <p className="form__note">Carregando salas…</p>}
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
                    <a className="btn btn--sm" href={`/tv/${room.slug}`}>Ver na TV</a>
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
