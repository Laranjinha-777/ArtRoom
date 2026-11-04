import { avatarUrl } from '../api/profiles.js'

// Foto de perfil; sem foto, a primeira letra do @. O tamanho vem de className.
export default function Avatar({ username, path, className }) {
  const url = avatarUrl(path)
  return (
    <span className={className} aria-hidden="true">
      {url ? <img className="avatar-photo" src={url} alt="" /> : (username ?? '?').charAt(0).toUpperCase()}
    </span>
  )
}
