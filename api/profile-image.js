import { sendJpeg } from './_image.js'
import { avatarUrl, findProfile } from './_profile.js'

// Foto do perfil para a miniatura.
export default async function handler(req, res) {
  try {
    // Parâmetros extras criariam cópias novas no cache e refariam o trabalho.
    if (Object.keys(req.query).length !== 1) return res.status(404).end()

    const profile = await findProfile(req.query.name)
    if (!profile?.avatar_path) {
      res.setHeader('Cache-Control', 's-maxage=300')
      return res.status(404).end()
    }

    return await sendJpeg(res, avatarUrl(profile), { width: 600, height: 600, fit: 'cover' })
  } catch (error) {
    console.error(error)
    res.setHeader('Cache-Control', 'no-store')
    return res.status(502).end()
  }
}
