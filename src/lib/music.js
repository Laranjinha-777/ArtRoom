import { MUSIC_URL_PATTERN } from './rules.js'

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/
// enablejsapi + origin deixam o site mandar play e volume por postMessage.
const youtubeApi = () => `&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}`

const SPOTIFY_TYPES = ['track', 'album', 'playlist', 'episode', 'show', 'artist']

// Converte o link colado pelo artista na URL de embed da plataforma.
// Retorna null quando o domínio é aceito mas o link não aponta para
// algo tocável (ex.: página inicial do YouTube).
//
// Nenhum embed toca sozinho (autoplay desligado): quem dá o play é o
// MusicEmbed, por mensagem, para a TV poder deixar canais prontos e calados.
// oembed: link usado para descobrir o nome da música (fetchMusicTitle).
// start: segundo em que a música começa; o YouTube já recebe na URL, nos
// outros o MusicEmbed pula para ele quando o player fica pronto.
export function toEmbed(rawUrl, start = 0) {
  if (!MUSIC_URL_PATTERN.test(rawUrl?.trim() ?? '')) return null

  let url
  try {
    url = new URL(rawUrl.trim())
  } catch {
    return null
  }

  const host = url.hostname.replace(/^(www|m|music)\./, '')
  const parts = url.pathname.split('/').filter(Boolean)

  if (host === 'youtube.com' || host === 'youtu.be') {
    const list = url.searchParams.get('list')
    let id = null
    if (host === 'youtu.be') id = parts[0]
    else if (parts[0] === 'watch') id = url.searchParams.get('v')
    else if (['shorts', 'embed', 'live'].includes(parts[0])) id = parts[1]

    if (id && YOUTUBE_ID.test(id)) {
      // Sem loop=1: ele recomeçaria do 0; o MusicEmbed volta para o início
      // escolhido quando o vídeo termina.
      return {
        platform: 'youtube',
        start,
        src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=0&playsinline=1&start=${start}${youtubeApi()}`,
        oembed: `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`,
      }
    }
    if (parts[0] === 'playlist' && list) {
      return {
        platform: 'youtube',
        start,
        src: `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(list)}&autoplay=0&loop=1&start=${start}${youtubeApi()}`,
        oembed: `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/playlist?list=${list}`)}`,
      }
    }
    return null
  }

  if (host === 'open.spotify.com') {
    // Links compartilhados podem vir como /intl-pt/track/<id>.
    const [type, id] = parts[0]?.startsWith('intl-') ? parts.slice(1) : parts
    if (SPOTIFY_TYPES.includes(type) && /^[A-Za-z0-9]{22}$/.test(id ?? '')) {
      return {
        platform: 'spotify',
        start,
        src: `https://open.spotify.com/embed/${type}/${id}`,
        oembed: `https://open.spotify.com/oembed?url=${encodeURIComponent(`https://open.spotify.com/${type}/${id}`)}`,
      }
    }
    return null
  }

  if (host === 'soundcloud.com') {
    // Precisa de pelo menos /artista/faixa (ou /artista/sets/playlist).
    if (parts.length < 2) return null
    const track = `https://soundcloud.com/${parts.join('/')}`
    return {
      platform: 'soundcloud',
      start,
      src:
        `https://w.soundcloud.com/player/?url=${encodeURIComponent(track)}` +
        '&auto_play=false&visual=false&hide_related=true&show_comments=false&show_reposts=false',
      oembed: `https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(track)}`,
    }
  }

  return null
}

// Nome da música pelo oEmbed da própria plataforma (as três liberam CORS).
// Retorna null se não achar; quem chama deixa o artista digitar.
export async function fetchMusicTitle(rawUrl, signal) {
  const embed = toEmbed(rawUrl)
  if (!embed) return null
  try {
    const response = await fetch(embed.oembed, { signal })
    if (!response.ok) return null
    const { title } = await response.json()
    return typeof title === 'string' && title.trim() ? title.trim().slice(0, 120) : null
  } catch {
    return null
  }
}

export function validateMusicUrl(rawUrl) {
  const value = rawUrl?.trim() ?? ''
  if (!value) return 'Cole o link da música.'
  if (!MUSIC_URL_PATTERN.test(value)) {
    return 'O link precisa ser https e do YouTube, Spotify ou SoundCloud.'
  }
  if (!toEmbed(value)) {
    return 'Não reconheci esse link. Use o link de uma música, vídeo ou playlist.'
  }
  return null
}

// ---------------------------------------------------------------- Tempo

export const MAX_START_SECONDS = 43200 // mesmo limite do CHECK room_music_start_seconds_check

// "90", "1:30", "1:02:03", "1m30s", "90s" → segundos; null se não entender.
export function parseTime(text) {
  const value = String(text ?? '').trim().toLowerCase()
  if (!value) return 0
  let seconds = null
  if (/^\d+$/.test(value)) seconds = Number(value)
  else if (/^\d+(:\d{1,2}){1,2}$/.test(value)) {
    const parts = value.split(':').map(Number)
    if (parts.slice(1).some((n) => n > 59)) return null
    seconds = parts.reduce((total, n) => total * 60 + n, 0)
  } else {
    const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(value)
    if (match && match[0]) seconds = Number(match[1] ?? 0) * 3600 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0)
  }
  return seconds !== null && seconds <= MAX_START_SECONDS ? seconds : null
}

// 90 → "1:30"; 3723 → "1:02:03".
export function formatTime(total) {
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = String(total % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

// Início que já vem no link: ?t=90 / ?t=1m30s / ?start=90 (YouTube) e
// #t=1:30 (SoundCloud). 0 se não houver.
export function startFromUrl(rawUrl) {
  try {
    const url = new URL(String(rawUrl ?? '').trim())
    const fromQuery = url.searchParams.get('t') ?? url.searchParams.get('start')
    const fromHash = /(?:^#|&)t=([^&]+)/.exec(url.hash)?.[1]
    const raw = fromQuery ?? fromHash
    return raw ? (parseTime(raw) ?? 0) : 0
  } catch {
    return 0
  }
}
