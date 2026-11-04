// Ordem aleatória das salas na TV, sem repetir: quem visita vê primeiro as
// salas que ainda não viu neste navegador, sorteadas; depois as já vistas,
// da vista há mais tempo para a mais recente. Quando viu todas, começa outra
// rodada sorteada.

const KEY = 'artroom:seen-rooms'
const MAX_SEEN = 1000

function readSeen() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY))
    return Array.isArray(saved) ? saved : []
  } catch {
    return []
  }
}

function writeSeen(slugs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(slugs.slice(-MAX_SEEN)))
  } catch {
    // Sem storage (aba anônima etc.): a ordem só não repete durante a visita.
  }
}

function shuffled(items) {
  const list = [...items]
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
}

// rooms: lista de objetos com slug. Devolve a lista na ordem da TV.
export function orderRooms(rooms) {
  const bySlug = new Map(rooms.map((room) => [room.slug, room]))
  // Salas apagadas saem do histórico.
  let seen = readSeen().filter((slug) => bySlug.has(slug))

  // Viu todas: nova rodada, sem começar pela última sala da rodada anterior.
  if (seen.length === rooms.length) {
    const last = seen.at(-1)
    writeSeen([])
    const round = shuffled(rooms)
    if (round.length > 1 && round[0].slug === last) {
      const other = 1 + Math.floor(Math.random() * (round.length - 1))
      ;[round[0], round[other]] = [round[other], round[0]]
    }
    return round
  }

  writeSeen(seen)
  const seenSet = new Set(seen)
  const unseen = rooms.filter((room) => !seenSet.has(room.slug))
  return [...shuffled(unseen), ...seen.map((slug) => bySlug.get(slug))]
}

export function markRoomSeen(slug) {
  writeSeen([...readSeen().filter((seen) => seen !== slug), slug])
}
