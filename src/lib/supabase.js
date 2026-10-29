import { createClient } from '@supabase/supabase-js'

// As chaves vêm do .env.local (modelo em .env.example).
const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const isSupabaseConfigured = Boolean(url && anonKey)

// Sem chaves o cliente fica nulo, e só as páginas que usam o banco
// avisam; a TV continua funcionando.
export const supabase = isSupabaseConfigured ? createClient(url, anonKey) : null

export const ARTWORKS_BUCKET = 'artworks'
