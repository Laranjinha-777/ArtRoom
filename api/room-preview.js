import { SITE_TEXT, previewPage, shorten } from './_page.js'
import { SITE_URL, artworkUrl, findRoom } from './_room.js'

// Miniatura do link de uma sala. Só os robôs dos apps chegam aqui (regra em
// vercel.json); pessoas abrem o site normal.
const SITE_CARD = { title: 'ArtRoom', description: SITE_TEXT, url: SITE_URL, image: `${SITE_URL}/og-image.jpg` }

export default async function handler(req, res) {
  const { slug } = req.query
  res.setHeader('Content-Type', 'text/html; charset=utf-8')

  let room = null
  try {
    room = await findRoom(slug)
  } catch (error) {
    console.error(error)
    res.setHeader('Cache-Control', 'no-store')
    return res.status(502).send(previewPage(SITE_CARD))
  }

  res.setHeader('Cache-Control', 's-maxage=300')
  if (!room) return res.status(404).send(previewPage(SITE_CARD))

  const username = room.artist?.username
  const credit = username ? `Sala de @${username} no ArtRoom.` : 'Sala no ArtRoom.'
  return res.status(200).send(
    previewPage({
      title: room.title,
      description: shorten(room.description ? `${credit} ${room.description}` : `${credit} ${SITE_TEXT}`),
      url: `${SITE_URL}/tv/${encodeURIComponent(slug)}`,
      image: artworkUrl(room) ? `${SITE_URL}/api/room-image?slug=${encodeURIComponent(slug)}` : SITE_CARD.image,
    }),
  )
}
