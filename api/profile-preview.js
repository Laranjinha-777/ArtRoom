import { SITE_TEXT, previewPage } from './_page.js'
import { findProfile } from './_profile.js'
import { SITE_URL } from './_room.js'

// Miniatura do link de um perfil. Só os robôs dos apps chegam aqui (vercel.json).
const SITE_CARD = { title: 'ArtRoom', description: SITE_TEXT, url: SITE_URL, image: `${SITE_URL}/og-image.jpg` }

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8')

  let profile = null
  try {
    profile = await findProfile(req.query.name)
  } catch (error) {
    console.error(error)
    res.setHeader('Cache-Control', 'no-store')
    return res.status(502).send(previewPage(SITE_CARD))
  }

  res.setHeader('Cache-Control', 's-maxage=300')
  if (!profile) return res.status(404).send(previewPage(SITE_CARD))

  const name = encodeURIComponent(profile.username)
  const photo = profile.avatar_path && { image: `${SITE_URL}/api/profile-image?name=${name}`, imageWidth: 600, imageHeight: 600 }
  return res.status(200).send(
    previewPage({
      title: `@${profile.username}`,
      description: `Perfil de @${profile.username} no ArtRoom. ${SITE_TEXT}`,
      url: `${SITE_URL}/u/${name}`,
      ...(photo || { image: SITE_CARD.image }),
    }),
  )
}
