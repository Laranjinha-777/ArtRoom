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

// Cliente sem login, para o que é público (os canais da TV). Assim um
// login salvo que o Supabase recusa (token vencido ou assinado com chave
// antiga) não derruba a TV para quem está logado. Não guarda nem lê sessão.
function createPublicSingleton() {
  if (!isSupabaseConfigured) return null
  globalThis.__artroomPublicSupabase ??= createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: 'artroom-public',
    },
  })
  return globalThis.__artroomPublicSupabase
}

export const publicSupabase = createPublicSingleton()

// Erros de "esse login não vale mais" vindos do PostgREST/Auth.
export function isRejectedSession(error) {
  const text = `${error?.code ?? ''} ${error?.message ?? ''}`
  return /PGRST30[123]|JWT|No suitable key|wrong key type|invalid claim|bad_jwt|session_not_found/i.test(text)
}

// Tenta renovar o login; se não der, sai só neste navegador, para o site
// voltar a funcionar como visitante (é só entrar de novo).
export async function recoverSession() {
  const { error } = await supabase.auth.refreshSession()
  if (error) await supabase.auth.signOut({ scope: 'local' })
  return !error
}

export const ARTWORKS_BUCKET = 'artworks'
