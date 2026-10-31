// Regras de validação do cliente. Espelham as migrations
// supabase/migrations/20261029224958_art_files_and_music_links.sql e
// 20261031022246_music_without_spotify.sql;
// se mudar uma, mude a outra.

export const ART_EXTENSIONS = ['png', 'fbx']
export const ART_ACCEPT = '.png,.fbx'
export const MAX_ART_BYTES = 50 * 1024 * 1024 // file_size_limit do bucket
export const MAX_ARTS_PER_ROOM = 20

// Mesmo padrão do CHECK room_music_url_check.
export const MUSIC_URL_PATTERN =
  /^https:\/\/(((www|m|music)\.)?youtube\.com|youtu\.be|((www|m)\.)?soundcloud\.com)\//i

export function getExtension(fileName) {
  const match = /\.([A-Za-z0-9]+)$/.exec(fileName)
  return match ? match[1].toLowerCase() : ''
}

// FBX não tem MIME oficial; o bucket aceita octet-stream e a política de
// storage confere a extensão.
export function contentTypeFor(extension) {
  return extension === 'png' ? 'image/png' : 'application/octet-stream'
}

export function validateArtFile(file) {
  const ext = getExtension(file.name)
  if (!ART_EXTENSIONS.includes(ext)) {
    return `"${file.name}" não é aceito. Envie apenas arquivos .png ou .fbx.`
  }
  if (file.size === 0) return `"${file.name}" está vazio.`
  if (file.size > MAX_ART_BYTES) return `"${file.name}" passa de 50 MB.`
  return null
}

export function validateArtFiles(files) {
  if (files.length === 0) return ['Escolha pelo menos uma arte.']
  if (files.length > MAX_ARTS_PER_ROOM) return [`No máximo ${MAX_ARTS_PER_ROOM} artes por sala.`]
  return files.map(validateArtFile).filter(Boolean)
}
