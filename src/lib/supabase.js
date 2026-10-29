import { createClient } from '@supabase/supabase-js'

// As chaves vêm do .env (modelo em .env.example).
const rawUrl = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// Só a origem: se alguém colar a URL com /rest/v1/ no fim (como aparece
// em partes do painel), o Auth e o Storage quebram.
function projectUrl(value) {
  try {
    return new URL(value).origin
  } catch {
    return null
  }
}

const url = projectUrl(rawUrl)

export const isSupabaseConfigured = Boolean(url && anonKey)

// Um único cliente por aba. Sem isso, cada recarga do Vite (HMR) criava
// um cliente novo disputando o mesmo lock do token de login com o antigo,
// o que gerava o erro "Acquiring an exclusive Navigator LockManager lock
// ... immediately failed".
function createSingleton() {
  if (!isSupabaseConfigured) return null
  globalThis.__artroomSupabase ??= createClient(url, anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  })
  return globalThis.__artroomSupabase
}

export const supabase = createSingleton()

export const ARTWORKS_BUCKET = 'artworks'
