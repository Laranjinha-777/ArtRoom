import sharp from 'sharp'

// Versão leve de uma imagem para a miniatura: o WhatsApp ignora arquivos pesados.
const BLACK = { r: 0, g: 0, b: 0 }
// Imagem gigante feita de propósito não pode esgotar a memória da função.
const MAX_PIXELS = 50_000_000

export async function sendJpeg(res, source, { width, height, fit }) {
  const original = await fetch(source)
  if (!original.ok) throw new Error(`Imagem respondeu ${original.status}`)

  const image = await sharp(Buffer.from(await original.arrayBuffer()), { limitInputPixels: MAX_PIXELS })
    .resize(width, height, { fit, background: BLACK })
    .flatten({ background: BLACK })
    .jpeg({ quality: 75, mozjpeg: true })
    .toBuffer()

  res.setHeader('Content-Type', 'image/jpeg')
  res.setHeader('Cache-Control', 's-maxage=3600')
  return res.status(200).send(image)
}
