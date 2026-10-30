import { ARTWORKS_BUCKET, supabase } from '../lib/supabase.js'
import { artworkPublicUrl } from './rooms.js'

// Painel admin. O banco confere se quem chama é admin (RLS e as funções
// admin_*); aqui só montamos as consultas.

function adminError(error) {
  const message = error?.message ?? String(error)
  if (/restrito a administradores|permission denied|row-level security/i.test(message)) {
    return new Error('Só administradores podem fazer isso.')
  }
  return new Error(message)
}

// Todas as salas, inclusive rascunhos, banidas e de contas suspensas.
export async function listAllRooms() {
  const { data, error } = await supabase
    .from('rooms')
    .select(
      `id, slug, title, publication_status, moderation_status, created_at, published_at, likes_count,
       artist:profiles!artist_id ( id, username, display_name, account_status ),
       artworks ( file_path, file_type, slot ),
       room_music ( title, file_path )`,
    )
    .order('created_at', { ascending: false })

  if (error) throw adminError(error)

  return data.map((room) => {
    const arts = [...room.artworks].sort((a, b) => a.slot - b.slot)
    const cover = arts.find((art) => art.file_type === 'png')
    const music = Array.isArray(room.room_music) ? room.room_music[0] : room.room_music
    return {
      ...room,
      artworks: arts,
      music: music ?? null,
      coverUrl: cover ? artworkPublicUrl(cover.file_path) : null,
    }
  })
}

// Apaga os arquivos e depois a sala (artes e música caem em cascata).
export async function deleteRoom(room) {
  const artPaths = room.artworks.map((art) => art.file_path)
  if (artPaths.length) {
    const { error } = await supabase.storage.from(ARTWORKS_BUCKET).remove(artPaths)
    if (error) throw adminError(error)
  }
  if (room.music?.file_path) {
    await supabase.storage.from('music').remove([room.music.file_path])
  }

  // Sem .select() o Postgres não avisa quando o RLS barra o delete.
  const { data, error } = await supabase.from('rooms').delete().eq('id', room.id).select('id')
  if (error) throw adminError(error)
  if (!data.length) throw new Error('A sala não foi apagada. Confira se sua conta é admin.')
}

export async function listUsers() {
  const { data, error } = await supabase.rpc('admin_list_users')
  if (error) throw adminError(error)
  return data
}

// status: 'active' | 'suspended' | 'banned'. until só na suspensão.
export async function setAccountStatus(userId, status, { until = null, note = null } = {}) {
  const { error } = await supabase.rpc('admin_set_account_status', {
    p_user: userId,
    p_status: status,
    p_until: until,
    p_note: note,
  })
  if (error) throw adminError(error)
}
