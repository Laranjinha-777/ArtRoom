import { MUSIC_URL_PATTERN } from './rules.js'

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/
// enablejsapi + origin deixam o site mandar play e volume por postMessage.
const youtubeApi = () => `&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}`

const SPOTIFY_TYPES = ['track', 'album', 'playlist', 'episode', 'show', 'artist']

// Converte o link colado pelo artista na URL de embed da plataforma.
// Retorna null quando o domínio é aceito mas o link não aponta para
// algo tocável (ex.: página inicial do YouTube).
//
// Quem dá o play (inclusive no Spotify, que não tem autoplay) é o
// MusicEmbed, por mensagem.
// oembed: link usado para descobrir o nome da música (fetchMusicTitle).
export function toEmbed(rawUrl) {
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
      // loop=1 só funciona com playlist=<o próprio vídeo>.
      return {
        platform: 'youtube',
        src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&loop=1&playlist=${id}&playsinline=1${youtubeApi()}`,
        oembed: `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`,
      }
    }
    if (parts[0] === 'playlist' && list) {
      return {
        platform: 'youtube',
        src: `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(list)}&autoplay=1&loop=1${youtubeApi()}`,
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
      src:
        `https://w.soundcloud.com/player/?url=${encodeURIComponent(track)}` +
        '&auto_play=true&visual=false&hide_related=true&show_comments=false&show_reposts=false',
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
