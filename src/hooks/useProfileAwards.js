import { useEffect, useState } from 'react'
import { getBestAwards } from '../api/profiles.js'

// Melhor colocação semanal e mensal de uma conta; [] enquanto carrega ou sem nada.
export function useProfileAwards(userId) {
  const [awards, setAwards] = useState([])

  useEffect(() => {
    if (!userId) return setAwards([])
    let active = true
    getBestAwards(userId).then((list) => active && setAwards(list))
    return () => {
      active = false
    }
  }, [userId])

  return awards
}
