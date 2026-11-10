import { SITE_URL, artworkUrl, findRoom } from './_room.js'

// Página que WhatsApp, Instagram e outros leem ao receber o link de uma sala. Só
// os robôs desses apps chegam aqui (regra em vercel.json); pessoas abrem o site normal.

const SITE_TEXT = 'Uma galeria de arte em forma de TV antiga.'
const MAX_DESCRIPTION = 180

const escapeHtml = (text) =>
  String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

function shorten(text) {
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > MAX_DESCRIPTION ? `${clean.slice(0, MAX_DESCRIPTION - 1).trimEnd()}…` : clean
}

function page({ title, description, url, image }) {
  const meta = (attr, key, value) => `<meta ${attr}="${key}" content="${escapeHtml(value)}" />`
  const tags = [
    meta('property', 'og:site_name', 'ArtRoom'),
    meta('property', 'og:type', 'website'),
    meta('property', 'og:locale', 'pt_BR'),
    meta('property', 'og:title', title),
    meta('property', 'og:description', description),
    meta('property', 'og:url', url),
    meta('name', 'description', description),
    meta('name', 'twitter:card', image ? 'summary_large_image' : 'summary'),
    ...(image
      ? [
          meta('property', 'og:image', image),
          meta('property', 'og:image:type', 'image/jpeg'),
          meta('property', 'og:image:width', '1200'),
          meta('property', 'og:image:height', '630'),
          meta('property', 'og:image:alt', title),
        ]
      : []),
  ]
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<link rel="canonical" href="${escapeHtml(url)}" />
${tags.join('\n')}
</head>
<body><a href="${escapeHtml(url)}">${escapeHtml(title)}</a></body>
</html>
`
}

export default async function handler(req, res) {
  const { slug } = req.query
  res.setHeader('Content-Type', 'text/html; charset=utf-8')

  let room = null
  try {
    room = await findRoom(slug)
  } catch (error) {
    console.error(error)
    res.setHeader('Cache-Control', 'no-store')
    return res.status(502).send(page({ title: 'ArtRoom', description: SITE_TEXT, url: SITE_URL }))
  }

  if (!room) {
    res.setHeader('Cache-Control', 's-maxage=300')
    return res.status(404).send(page({ title: 'ArtRoom', description: SITE_TEXT, url: SITE_URL }))
  }

  const username = room.artist?.username
  const credit = username ? `Sala de @${username} no ArtRoom.` : 'Sala no ArtRoom.'
  res.setHeader('Cache-Control', 's-maxage=300')
  return res.status(200).send(
    page({
      title: room.title,
      description: shorten(room.description ? `${credit} ${room.description}` : `${credit} ${SITE_TEXT}`),
      url: `${SITE_URL}/tv/${encodeURIComponent(slug)}`,
      image: artworkUrl(room) && `${SITE_URL}/api/room-image?slug=${encodeURIComponent(slug)}`,
    }),
  )
}
