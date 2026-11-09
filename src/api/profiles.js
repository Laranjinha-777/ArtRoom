import { updateProfile } from './auth.js'
import { publicSupabase, supabase } from '../lib/supabase.js'
import { usernameKey } from '../lib/username.js'

const AVATARS_BUCKET = 'avatars'
const MAX_SOURCE_BYTES = 20 * 1024 * 1024
const EXTENSIONS = { 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg' }

export const AVATAR_ACCEPT = Object.keys(EXTENSIONS).join(',')

export function avatarUrl(path) {
  return path ? publicSupabase.storage.from(AVATARS_BUCKET).getPublicUrl(path).data.publicUrl : null
}

// Devolve o problema do arquivo escolhido, ou null se ele puder ser usado.
export function avatarFileProblem(file) {
  if (!EXTENSIONS[file.type]) return 'Envie uma imagem .png, .jpg ou .webp.'
  if (file.size > MAX_SOURCE_BYTES) return 'Imagem grande demais (máximo de 20 MB).'
  return null
}

function friendlyStorageError(error) {
  if (/row-level security|permission denied|unauthorized/i.test(error?.message ?? '')) {
    return new Error('Sua conta não pode enviar fotos agora.')
  }
  return new Error('Não foi possível enviar a foto. Tente de novo.')
}

// Só depois de gravar a nova no perfil a antiga é apagada, para nunca ficar sem foto.
export async function uploadAvatar(userId, blob, previousPath) {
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

// Melhor Top semanal e mensal da conta. As tags são só enfeite: se a busca falhar,
// o perfil abre normalmente, sem elas.
export async function getBestAwards(userId) {
  const { data, error } = await publicSupabase.rpc('profile_best_awards', { p_user: userId })
  return error ? [] : (data ?? [])
}

// Código para colar na mensagem da doação; só a própria conta consegue ver o dela.
export async function getMyDonorCode() {
  const { data, error } = await supabase.rpc('get_my_donor_code')
  if (error) throw new Error('Não foi possível carregar o seu código.')
  return data
}

// Dados públicos do perfil. active: false é conta suspensa ou banida, que só
// um admin deve ver; para o resto do público ela conta como não encontrada,
// igual às salas dela, que somem da TV.
export async function getPublicProfile(username) {
  const { data, error } = await publicSupabase
    .from('profiles')
    .select('id, username, role, tags, hidden_tags, color_access, accent_color, avatar_path, instagram_username, pinterest_username, account_status, suspended_until')
    .eq('username_key', usernameKey(username))
    .maybeSingle()
  if (error) throw new Error('Não foi possível carregar o perfil.')
  if (!data) return null

  const active =
    data.account_status === 'active' ||
    (data.account_status === 'suspended' && new Date(data.suspended_until) <= new Date())
  return { ...data, active }
}
