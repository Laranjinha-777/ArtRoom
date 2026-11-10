// Busca uma sala para a prévia de link. O arquivo começa com _ para a Vercel não
// transformá-lo em endereço do site. Usa a chave pública: só vê o que está no ar.

export const SITE_URL = 'https://artroom.com.br'

const SLUG = /^[\w-]{1,64}$/

export function config() {
  const url = process.env.VITE_SUPABASE_URL
  const key = process.env.VITE_SUPABASE_ANON_KEY
  if (!url || !key) throw new Error('Supabase não configurado')
  // Só o domínio: o valor salvo pode vir com /rest/v1/ no final.
  return { url: new URL(url).origin, key }
}

// null: sala inexistente ou fora do ar.
export async function findRoom(slug) {
  if (typeof slug !== 'string' || !SLUG.test(slug)) return null

  const { url, key } = config()
  const query = new URLSearchParams({
    select: 'title,description,artist:profiles!artist_id(username),artworks(file_path,slot)',
    slug: `eq.${slug}`,
    publication_status: 'eq.published',
    moderation_status: 'eq.active',
    limit: '1',
  })
  const response = await fetch(`${url}/rest/v1/rooms?${query}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  })
  if (!response.ok) throw new Error(`Supabase respondeu ${response.status}`)

  const [room] = await response.json()
  return room ?? null
}

export function artworkUrl(room) {
  const [art] = [...room.artworks].sort((a, b) => a.slot - b.slot)
  if (!art) return null
  const path = art.file_path.split('/').map(encodeURIComponent).join('/')
  return `${config().url}/storage/v1/object/public/artworks/${path}`
}
