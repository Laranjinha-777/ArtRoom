import { ARTWORKS_BUCKET, publicSupabase, supabase } from '../lib/supabase.js'
import { getExtension, validateArtFiles } from '../lib/rules.js'
import { validateMusicUrl } from '../lib/music.js'
import { roomColor } from '../lib/accent.js'

// Traduz erros do Postgres/Storage para mensagens que o artista entende.
function friendlyError(error) {
  const message = error?.message ?? String(error)
  if (message.includes('artworks_file_type_check') || /mime type|extension/i.test(message)) {
    return new Error('Tipo de arquivo não permitido. Envie apenas .png.')
  }
  if (message.includes('room_music_url_check')) {
    return new Error('O link da música precisa ser do YouTube ou do SoundCloud.')
  }
  if (/row-level security|permission denied/i.test(message)) {
    return new Error('Você não tem permissão para alterar esta sala.')
  }
  if (/exceeded the maximum allowed size|too large/i.test(message)) {
    return new Error('Arquivo grande demais (máximo de 50 MB).')
  }
  return new Error(message)
}

export function artworkPublicUrl(filePath) {
  return supabase.storage.from(ARTWORKS_BUCKET).getPublicUrl(filePath).data.publicUrl
}

// Cria a sala como rascunho, envia as artes, grava a música e só então
// publica (o banco recusa publicar sem arte e música). Se algo falhar no
// meio, apaga a sala (artes e música caem em cascata) e os arquivos.
export async function publishRoom({ title, description, files, music, textColor = null }, onProgress = () => {}) {
  const problems = validateArtFiles(files)
  const musicProblem = validateMusicUrl(music.url)
  if (musicProblem) problems.push(musicProblem)
  if (!music.title.trim()) problems.push('Dê um nome para a música.')
  if (problems.length) throw new Error(problems.join('\n'))

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Entre na sua conta para publicar.')

  onProgress('Criando a sala…')
  const { data: room, error: roomError } = await supabase
    .from('rooms')
    .insert({ title: title.trim(), description: description.trim() || null, text_color: textColor })
    .select('id, slug')
    .single()
  if (roomError) throw friendlyError(roomError)

  const uploaded = []
  try {
    for (const [slot, file] of files.entries()) {
      onProgress(`Enviando ${file.name} (${slot + 1}/${files.length})…`)
      const ext = getExtension(file.name)
      // A primeira pasta precisa ser o id do usuário (política de storage).
      const path = `${user.id}/${room.id}/${crypto.randomUUID()}.${ext}`

      const { error: uploadError } = await supabase.storage
        .from(ARTWORKS_BUCKET)
        .upload(path, file, { contentType: 'image/png', upsert: false })
      if (uploadError) throw uploadError
      uploaded.push(path)

      const { error: artError } = await supabase.from('artworks').insert({
        room_id: room.id,
        file_path: path,
        slot,
      })
      if (artError) throw artError
    }

    onProgress('Salvando a música…')
    const { error: musicError } = await supabase
      .from('room_music')
      .insert({ room_id: room.id, url: music.url.trim(), title: music.title.trim(), start_seconds: music.start ?? 0 })
    if (musicError) throw musicError

    onProgress('Publicando…')
    const { error: publishError } = await supabase
      .from('rooms')
      .update({ publication_status: 'published' })
      .eq('id', room.id)
    if (publishError) throw publishError

    return room
  } catch (error) {
    await supabase.from('rooms').delete().eq('id', room.id)
    if (uploaded.length) await supabase.storage.from(ARTWORKS_BUCKET).remove(uploaded)
    throw friendlyError(error)
  }
}

// Lê uma sala pelo slug do link. O RLS já esconde rascunhos de outros e
// salas banidas, então "não encontrada" cobre todos esses casos.
export async function getRoomBySlug(slug) {
  const { data, error } = await supabase
    .from('rooms')
    .select(
      `id, slug, title, description, published_at, text_color,
       artist:profiles!artist_id ( username, color_access, accent_color ),
       artworks ( id, file_path, title, slot ),
       room_music ( url, title, start_seconds )`,
    )
    .eq('slug', slug)
    .maybeSingle()

  if (error) throw friendlyError(error)
  if (!data) return null

  const music = Array.isArray(data.room_music) ? data.room_music[0] : data.room_music
  return {
    ...data,
    music: music ?? null,
    artworks: [...data.artworks]
      .sort((a, b) => a.slot - b.slot)
      .map((art) => ({ ...art, url: artworkPublicUrl(art.file_path) })),
  }
}

// Todas as salas publicadas, só com o slug. Vem em páginas porque o Supabase
// devolve no máximo 1000 linhas por pedido. Usa o cliente sem login: os canais
// são públicos, e um login salvo com problema não pode deixar a TV sem sinal.
const ROOMS_PAGE_SIZE = 1000

export async function listPublishedRooms(pageSize = ROOMS_PAGE_SIZE) {
  const rooms = []
  for (;;) {
    const { data, error } = await publicSupabase
      .from('rooms')
      .select('slug')
      .eq('publication_status', 'published')
      .eq('moderation_status', 'active')
      .order('id')
      .range(rooms.length, rooms.length + pageSize - 1)
    if (error) throw friendlyError(error)
    rooms.push(...data)
    if (data.length < pageSize) return rooms
  }
}

// Canais da TV para as salas pedidas, na ordem pedida: cada arte vira um canal.
export async function getChannelsForRooms(slugs) {
  const { data, error } = await publicSupabase
    .from('rooms')
    .select(
      `id, slug, title, published_at, likes_count, text_color,
       artist:profiles!artist_id ( username, instagram_username, pinterest_username, color_access, accent_color ),
       artworks ( id, file_path, title, slot ),
       room_music ( url, title, start_seconds )`,
    )
    .in('slug', slugs)
    .eq('publication_status', 'published')
    .eq('moderation_status', 'active')

  if (error) throw friendlyError(error)

  const bySlug = new Map(data.map((room) => [room.slug, room]))
  return slugs.flatMap((slug) => {
    const room = bySlug.get(slug)
    if (!room) return []
    const music = Array.isArray(room.room_music) ? room.room_music[0] : room.room_music
    return [...room.artworks]
      .sort((a, b) => a.slot - b.slot)
      .map((art) => ({
        id: art.id,
        title: room.title,
        textColor: roomColor(room),
        author: room.artist?.username ? `@${room.artist.username}` : 'anônimo',
        username: room.artist?.username ?? null,
        src: artworkPublicUrl(art.file_path),
        slug: room.slug,
        roomId: room.id,
        likes: room.likes_count,
        instagram: room.artist?.instagram_username ?? null,
        pinterest: room.artist?.pinterest_username ?? null,
        music: music?.url ? music : null,
      }))
  })
}

// Salas com capa, artes e música, das mais novas para as mais antigas.
// O RLS decide quais aparecem: o admin vê todas; com artistId, só as
// daquele artista (o dono vê também rascunhos e banidas).
export async function listRooms({ artistId } = {}) {
  let query = supabase
    .from('rooms')
    .select(
      `id, slug, title, publication_status, moderation_status, created_at, published_at, likes_count, text_color,
       artist:profiles!artist_id ( id, username, account_status, suspended_until ),
       artworks ( file_path, slot ),
       room_music ( title, file_path )`,
    )
    .order('created_at', { ascending: false })
  if (artistId) query = query.eq('artist_id', artistId)

  const { data, error } = await query
  if (error) throw friendlyError(error)

  return data.map(toRoomCard)
}

export function toRoomCard(room) {
  const arts = [...room.artworks].sort((a, b) => a.slot - b.slot)
  const cover = arts[0]
  const music = Array.isArray(room.room_music) ? room.room_music[0] : room.room_music
  return {
    ...room,
    artworks: arts,
    music: music ?? null,
    coverUrl: cover ? artworkPublicUrl(cover.file_path) : null,
  }
}

// Salas que aparecem no perfil público. Usa o cliente sem login para mostrar a
// todos a mesma coisa: nem o dono nem o admin veem rascunhos aqui.
export async function listArtistPublishedRooms(artistId) {
  const { data, error } = await publicSupabase
    .from('rooms')
    .select(
      `id, slug, title, created_at, published_at, likes_count,
       artworks ( file_path, slot ),
       room_music ( title )`,
    )
    .eq('artist_id', artistId)
    .eq('publication_status', 'published')
    .eq('moderation_status', 'active')
    .order('published_at', { ascending: false })
  if (error) throw friendlyError(error)
  return data.map(toRoomCard)
}

// Cor da fonte da TV nesta sala. O banco confere se a conta pode usar a cor.
export async function setRoomTextColor(roomId, color) {
  const { error } = await supabase.from('rooms').update({ text_color: color }).eq('id', roomId)
  if (error) throw friendlyError(error)
}

// O banco preenche quem denunciou e aceita uma denúncia pendente por pessoa e sala.
export async function reportRoom(roomId, reason) {
  const { error } = await supabase.from('reports').insert({ room_id: roomId, reason })
  if (error?.code === '23505') throw new Error('Você já denunciou esta sala. A denúncia está em análise.')
  if (error?.code === '42501') throw new Error('Não foi possível enviar: esta sala saiu do ar ou sua conta está restrita.')
  if (error) throw friendlyError(error)
}

// Apaga os arquivos e depois a sala (artes e música caem em cascata).
// Vale para o dono da sala e para o admin.
export async function deleteRoom(room) {
  const artPaths = room.artworks.map((art) => art.file_path)
  if (artPaths.length) {
    const { error } = await supabase.storage.from(ARTWORKS_BUCKET).remove(artPaths)
    if (error) throw friendlyError(error)
  }
  if (room.music?.file_path) {
    await supabase.storage.from('music').remove([room.music.file_path])
  }

  // Sem .select() o Postgres não avisa quando o RLS barra o delete.
  const { data, error } = await supabase.from('rooms').delete().eq('id', room.id).select('id')
  if (error) throw friendlyError(error)
  if (!data.length) throw new Error('A sala não foi apagada: você não tem permissão para isso.')
}
