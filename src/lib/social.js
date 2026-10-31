// Instagram e Pinterest do artista. O banco guarda só o nome de usuário
// (mesmos padrões dos CHECKs da migration profile_social_links); o link é
// montado aqui. O artista pode colar o @, o nome ou o link do perfil.

export const SOCIALS = {
  instagram: {
    name: 'Instagram',
    pattern: /^[A-Za-z0-9._]{1,30}$/,
    hosts: /^(www\.)?instagram\.com$/i,
    url: (user) => `https://www.instagram.com/${user}/`,
    hint: 'Use o @ do Instagram (letras, números, ponto e _).',
  },
  pinterest: {
    name: 'Pinterest',
    pattern: /^[A-Za-z0-9_]{3,30}$/,
    hosts: /^([a-z]{2}\.)?(www\.)?pinterest\.[a-z.]{2,6}$/i,
    url: (user) => `https://www.pinterest.com/${user}/`,
    hint: 'Use o usuário do Pinterest (3 a 30 letras, números ou _).',
  },
}

// Devolve { username } (null se vazio) ou { error }.
export function parseSocial(network, raw) {
  const { pattern, hosts, hint, name } = SOCIALS[network]
  let value = (raw ?? '').trim()
  if (!value) return { username: null }

  if (/^(https?:\/\/|www\.)/i.test(value) || value.includes('.com')) {
    try {
      const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`)
      if (!hosts.test(url.hostname)) return { error: `Esse link não é do ${name}.` }
      value = url.pathname.split('/').filter(Boolean)[0] ?? ''
    } catch {
      return { error: hint }
    }
  }

  value = value.replace(/^@/, '')
  return pattern.test(value) ? { username: value } : { error: hint }
}

export const socialUrl = (network, username) => SOCIALS[network].url(username)
