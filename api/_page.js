// Página curta que WhatsApp, Instagram e outros leem para montar a miniatura.

export const SITE_TEXT = 'Uma galeria de arte em forma de TV antiga.'
const MAX_DESCRIPTION = 180

const escapeHtml = (text) =>
  String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

export function shorten(text) {
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > MAX_DESCRIPTION ? `${clean.slice(0, MAX_DESCRIPTION - 1).trimEnd()}…` : clean
}

export function previewPage({ title, description, url, image, imageWidth = 1200, imageHeight = 630 }) {
  const meta = (attr, key, value) => `<meta ${attr}="${key}" content="${escapeHtml(value)}" />`
  const tags = [
    meta('property', 'og:site_name', 'ArtRoom'),
    meta('property', 'og:type', 'website'),
    meta('property', 'og:locale', 'pt_BR'),
    meta('property', 'og:title', title),
    meta('property', 'og:description', description),
    meta('property', 'og:url', url),
    meta('name', 'description', description),
    meta('name', 'twitter:card', image && imageWidth > imageHeight ? 'summary_large_image' : 'summary'),
    ...(image
      ? [
          meta('property', 'og:image', image),
          meta('property', 'og:image:type', 'image/jpeg'),
          meta('property', 'og:image:width', String(imageWidth)),
          meta('property', 'og:image:height', String(imageHeight)),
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
