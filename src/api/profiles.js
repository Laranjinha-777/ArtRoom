import { updateProfile } from './auth.js'
import { publicSupabase, supabase } from '../lib/supabase.js'

const AVATARS_BUCKET = 'avatars'
const AVATAR_SIZE = 512
const MAX_SOURCE_BYTES = 20 * 1024 * 1024
const EXTENSIONS = { 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg' }

export const AVATAR_ACCEPT = Object.keys(EXTENSIONS).join(',')

export function avatarUrl(path) {
  return path ? publicSupabase.storage.from(AVATARS_BUCKET).getPublicUrl(path).data.publicUrl : null
}

// Corta um quadrado no centro e reduz. Redesenhar a imagem também tira os dados
// escondidos da foto, como o local onde ela foi tirada.
async function prepareAvatar(file) {
  if (!EXTENSIONS[file.type]) throw new Error('Envie uma imagem .png, .jpg ou .webp.')
  if (file.size > MAX_SOURCE_BYTES) throw new Error('Imagem grande demais (máximo de 20 MB).')

  let bitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error('Não foi possível abrir essa imagem. Tente outro arquivo.')
  }

  const side = Math.min(bitmap.width, bitmap.height)
  const output = Math.min(side, AVATAR_SIZE)
  const canvas = document.createElement('canvas')
  canvas.width = output
  canvas.height = output
  canvas
    .getContext('2d')
    .drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, output, output)
  bitmap.close()

  // Navegador sem suporte a webp devolve png, por isso a extensão vem do resultado.
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.9))
  if (!blob) throw new Error('Não foi possível preparar essa imagem. Tente outro arquivo.')
  return blob
}

function friendlyStorageError(error) {
  if (/row-level security|permission denied|unauthorized/i.test(error?.message ?? '')) {
    return new Error('Sua conta não pode enviar fotos agora.')
  }
  return new Error('Não foi possível enviar a foto. Tente de novo.')
}

// Só depois de gravar a nova no perfil a antiga é apagada, para nunca ficar sem foto.
export async function uploadAvatar(userId, file, previousPath) {
  const blob = await prepareAvatar(file)
  const path = `${userId}/${crypto.randomUUID()}.${EXTENSIONS[blob.type]}`

  const { error } = await supabase.storage.from(AVATARS_BUCKET).upload(path, blob, { contentType: blob.type })
  if (error) throw friendlyStorageError(error)

  try {
    await updateProfile(userId, { avatar_path: path })
  } catch (profileError) {
    await supabase.storage.from(AVATARS_BUCKET).remove([path])
    throw profileError
  }
  if (previousPath) await supabase.storage.from(AVATARS_BUCKET).remove([previousPath])
  return path
}

export async function removeAvatar(userId, path) {
  await updateProfile(userId, { avatar_path: null })
  await supabase.storage.from(AVATARS_BUCKET).remove([path])
}

// Perfil que qualquer pessoa pode ver. Conta suspensa ou banida conta como não
// encontrada, igual às salas dela, que somem do público.
export async function getPublicProfile(username) {
  const { data, error } = await publicSupabase
    .from('profiles')
    .select('id, username, avatar_path, instagram_username, pinterest_username, account_status, suspended_until')
    .eq('username', username)
    .maybeSingle()
  if (error) throw new Error('Não foi possível carregar o perfil.')
  if (!data) return null

  const active =
    data.account_status === 'active' ||
    (data.account_status === 'suspended' && new Date(data.suspended_until) <= new Date())
  return active ? data : null
}
