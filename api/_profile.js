import { config } from './_room.js'

// Busca um perfil para a miniatura. null: não existe, ou a conta está suspensa ou
// banida, que para o público conta como não encontrada (igual ao site).
export async function findProfile(name) {
  if (typeof name !== 'string' || name.length < 3 || name.length > 30) return null

  const { url, key } = config()
  const query = new URLSearchParams({
    select: 'username,avatar_path,account_status,suspended_until',
    username_key: `eq.${name.toLowerCase()}`,
    limit: '1',
  })
  const response = await fetch(`${url}/rest/v1/profiles?${query}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  })
  if (!response.ok) throw new Error(`Supabase respondeu ${response.status}`)

  const [profile] = await response.json()
  if (!profile) return null
  const active =
    profile.account_status === 'active' ||
    (profile.account_status === 'suspended' && new Date(profile.suspended_until) <= new Date())
  return active ? profile : null
}

export function avatarUrl(profile) {
  const path = profile.avatar_path.split('/').map(encodeURIComponent).join('/')
  return `${config().url}/storage/v1/object/public/avatars/${path}`
}
