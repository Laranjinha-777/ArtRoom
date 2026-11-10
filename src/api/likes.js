import { publicSupabase, supabase } from '../lib/supabase.js'
import { artworkPublicUrl } from './rooms.js'

// O banco preenche user_id com o usuário logado e o RLS só deixa mexer nas
// próprias curtidas; o contador da sala é atualizado por trigger.

// Salas curtidas pelo usuário, em páginas (o Supabase devolve até 1000 linhas).
const LIKES_PAGE_SIZE = 1000

export async function listLikedRooms(userId, pageSize = LIKES_PAGE_SIZE) {
  const roomIds = []
  for (;;) {
    const { data, error } = await supabase
      .from('likes')
      .select('room_id')
      .eq('user_id', userId)
      .order('room_id')
      .range(roomIds.length, roomIds.length + pageSize - 1)
    if (error) throw error
    roomIds.push(...data.map((like) => like.room_id))
    if (data.length < pageSize) return roomIds
  }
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

// Top em rodadas (period: 'weekly' ou 'monthly'). As regras ficam no banco:
// supabase/migrations/20261110194516_top_rounds.sql.
const withCover = (room) => ({ ...room, coverUrl: room.cover_path ? artworkPublicUrl(room.cover_path) : null })

// Começo e fim de uma rodada. back = 0: a atual; 1: a que acabou por último.
export async function getTopRoundWindow(period, back = 0) {
  const { data, error } = await publicSupabase.rpc('top_round', { p_period: period, p_back: back })
  if (error) throw error
  const [round] = data
  return { start: new Date(round.round_start), end: new Date(round.round_end) }
}

// Pódio da última rodada apurada (quem ganhou as tags de Top 1 a 3), com o
// lugar em `place`. Sala fora do ar vem sem slug.
export async function getRoundPodium(period) {
  const { data, error } = await publicSupabase.rpc('get_round_podium', { p_period: period })
  if (error) throw error
  return data.map(withCover)
}

// Todas as salas no ar com as curtidas da rodada atual, em páginas.
export async function getRoundRooms(period, limit, offset) {
  const { data, error } = await publicSupabase.rpc('get_round_rooms', { p_period: period, p_limit: limit, p_offset: offset })
  if (error) throw error
  return data.map(withCover)
}

// Vencedores da última rodada apurada: as 5 salas mais curtidas e, depois, as
// do pódio que ficaram de fora (podium_place diz o lugar no pódio). Sala fora
// do ar vem sem slug.
export async function getLastTopRound(period) {
  const { data, error } = await publicSupabase.rpc('get_round_winners', { p_period: period })
  if (error) throw error
  return data.map(withCover)
}
