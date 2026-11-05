import { avatarUrl } from '../api/profiles.js'
import LoadingImage from './LoadingImage.jsx'

// Foto de perfil; sem foto, a primeira letra do @. O tamanho vem de className.
export default function Avatar({ username, path, className }) {
  const url = avatarUrl(path)
  return (
    <span className={className} aria-hidden="true">
      {url ? <LoadingImage className="avatar-photo" src={url} /> : (username ?? '?').charAt(0).toUpperCase()}
    </span>
  )
}
