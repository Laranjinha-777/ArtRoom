// Regras do nome de usuário, as mesmas do CHECK de profiles.username (migration
// username_case_and_symbols). De 3 a 30 caracteres: letras com ou sem acento,
// números e símbolos. Espaço, @, barras, aspas e < > ficam de fora.
const ALLOWED = /^[\]A-Za-z0-9À-ÖØ-öø-ÿ_.!#$%&*+=~^()[{}|:;,?-]{3,30}$/
// Um nome só de símbolos, como "..", quebraria o link do perfil.
const HAS_LETTER_OR_NUMBER = /[A-Za-z0-9À-ÖØ-öø-ÿ]/

export const USERNAME_HINT =
  'De 3 a 30 caracteres, com pelo menos uma letra ou número. Não vale espaço, @, barras, aspas nem < >.'

export const isValidUsername = (username) => ALLOWED.test(username) && HAS_LETTER_OR_NUMBER.test(username)

// Maiúsculas e minúsculas contam como o mesmo nome (coluna username_key).
export const usernameKey = (username) => username.toLowerCase()

// Espaço digitado vira _, como sempre foi.
export const cleanUsernameInput = (value) => value.replace(/\s/g, '_')

// O nome pode ter símbolos com significado em links, como ? e #.
export const profileUrl = (username) => `/u/${encodeURIComponent(username)}`
