import sharp from 'sharp'
import { artworkUrl, findRoom } from './_room.js'

// Versão leve da arte para a prévia de link: o WhatsApp ignora imagens pesadas,
// e as artes são PNGs de até vários MB. A arte inteira fica visível, com faixas pretas.

const WIDTH = 1200
const HEIGHT = 630
const BLACK = { r: 0, g: 0, b: 0 }
// Imagem gigante feita de propósito não pode esgotar a memória da função.
const MAX_PIXELS = 50_000_000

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

    const original = await fetch(source)
    if (!original.ok) throw new Error(`Arte respondeu ${original.status}`)

    const image = await sharp(Buffer.from(await original.arrayBuffer()), { limitInputPixels: MAX_PIXELS })
      .resize(WIDTH, HEIGHT, { fit: 'contain', background: BLACK })
      .flatten({ background: BLACK })
      .jpeg({ quality: 75, mozjpeg: true })
      .toBuffer()

    res.setHeader('Content-Type', 'image/jpeg')
    res.setHeader('Cache-Control', 's-maxage=3600')
    return res.status(200).send(image)
  } catch (error) {
    console.error(error)
    res.setHeader('Cache-Control', 'no-store')
    return res.status(502).end()
  }
}
