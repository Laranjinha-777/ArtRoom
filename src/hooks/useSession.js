import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'

// Sessão atual do Supabase Auth; undefined enquanto carrega.
export function useSession() {
  const [session, setSession] = useState(undefined)

  useEffect(() => {
    if (!supabase) return setSession(null)

    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => data.subscription.unsubscribe()
  }, [])

  return session
}
