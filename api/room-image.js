import { sendJpeg } from './_image.js'
import { artworkUrl, findRoom } from './_room.js'

// Arte da sala para a miniatura. Ela aparece inteira, com faixas pretas.
export default async function handler(req, res) {
  try {
    // Parâmetros extras criariam cópias novas no cache e refariam o trabalho.
    if (Object.keys(req.query).length !== 1) return res.status(404).end()

    const room = await findRoom(req.query.slug)
    const source = room && artworkUrl(room)
    if (!source) {
      res.setHeader('Cache-Control', 's-maxage=300')
      return res.status(404).end()
    }

    return await sendJpeg(res, source, { width: 1200, height: 630, fit: 'contain' })
  } catch (error) {
    console.error(error)
    res.setHeader('Cache-Control', 'no-store')
    return res.status(502).end()
  }
}
