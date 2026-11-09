// Cor de destaque do site (o verde do letreiro). Quem doa pode trocar: até R$ 19,
// verde ou laranja; a partir de R$ 20, qualquer cor clara o bastante para ler.
// Mesmas regras de public.color_is_allowed no banco, que é quem garante.

export const GREEN = '#7dff8a'
export const ORANGE = '#ffb642'
const STORAGE_KEY = 'artroom-accent'

const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

// Mesma conta do banco: de 0 (preto) a 1 (branco).
export function brightness(hex) {
  const [r, g, b] = toRgb(hex)
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
}

export const MIN_BRIGHTNESS = 0.45
export const isReadableColor = (hex) => brightness(hex) >= MIN_BRIGHTNESS

// Clareia uma cor escura misturando branco, só o necessário para dar para ler no
// fundo preto. Assim qualquer cor do seletor pode ser usada, sem mensagem de erro.
export function liftToReadable(hex) {
  if (isReadableColor(hex)) return hex
  const rgb = toRgb(hex)
  const needed = (MIN_BRIGHTNESS - brightness(hex)) / (1 - brightness(hex))
  // O arredondamento pode ficar um fio abaixo do mínimo; sobe até passar.
  for (let amount = needed; amount <= 1; amount += 0.005) {
    const mixed = `#${rgb
      .map((channel) => Math.round(channel + (255 - channel) * amount).toString(16).padStart(2, '0'))
      .join('')}`
    if (isReadableColor(mixed)) return mixed
  }
  return '#ffffff'
}

// A cor que uma conta está usando no perfil. null: sem cor própria, e quem olha
// continua vendo a própria cor do site.
export const profileColor = (profile) =>
  (profile && profile.color_access !== 'none' && profile.accent_color) || null

// A cor de uma sala: a escolhida para ela ou, sem escolha, a do perfil do dono.
export const roomColor = (room) => room.text_color ?? profileColor(room.artist)

// Variáveis CSS de uma cor, para aplicar num pedaço da página.
export function accentVars(hex) {
  if (!hex) return undefined
  return { '--osd': hex, '--osd-rgb': toRgb(hex).join(', ') }
}

function setRootVars(hex) {
  const root = document.documentElement.style
  const vars = accentVars(hex)
  if (vars) {
    root.setProperty('--osd', vars['--osd'])
    root.setProperty('--osd-rgb', vars['--osd-rgb'])
  } else {
    root.removeProperty('--osd')
    root.removeProperty('--osd-rgb')
  }
}

// A cor da própria pessoa em todo o site. Fica salva no navegador para a página
// já abrir na cor certa, sem piscar em verde.
export function applyAccent(hex) {
  setRootVars(hex)
  try {
    if (hex) localStorage.setItem(STORAGE_KEY, hex)
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Navegador sem armazenamento: só não lembra entre as visitas.
  }
}

export function restoreAccent() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved && /^#[0-9a-f]{6}$/.test(saved)) setRootVars(saved)
  } catch {
    // Sem armazenamento, fica o verde até o perfil carregar.
  }
}
