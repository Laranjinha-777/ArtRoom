import { publicSupabase, supabase } from '../lib/supabase.js'
import { artworkPublicUrl } from './rooms.js'

// O banco preenche user_id com o usuário logado e o RLS só deixa mexer nas
// próprias curtidas; o contador da sala é atualizado por trigger.

export async function isRoomLiked(roomId, userId) {
  const { data, error } = await supabase
    .from('likes')
    .select('room_id')
    .eq('room_id', roomId)
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw error
  return Boolean(data)
}

export async function likeRoom(roomId) {
  const { error } = await supabase.from('likes').insert({ room_id: roomId })
  // 23505: já estava curtida (por exemplo, em outra aba).
  if (error && error.code !== '23505') throw error
}

export async function unlikeRoom(roomId, userId) {
  const { error } = await supabase.from('likes').delete().eq('room_id', roomId).eq('user_id', userId)
  if (error) throw error
}

// Salas mais curtidas nos últimos `days` dias, para a página de Destaques.
export async function getTopRooms(days, limit = 10) {
  const { data, error } = await publicSupabase.rpc('get_top_rooms', { p_days: days, p_limit: limit })
  if (error) throw error
  return data.map((room) => ({
    ...room,
    coverUrl: room.cover_path ? artworkPublicUrl(room.cover_path) : null,
  }))
}
