// Recebe os avisos de doação do Ko-fi e grava no banco.
//
// O Ko-fi não envia login, então esta função roda com verify_jwt desligado e
// confere o token de verificação, guardado no segredo KOFI_VERIFICATION_TOKEN do
// Supabase. Sem o segredo configurado, recusa tudo.
import { createClient } from 'npm:@supabase/supabase-js@2'

function sameText(a: string, b: string) {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })

  const expected = Deno.env.get('KOFI_VERIFICATION_TOKEN')
  if (!expected) return new Response('Not configured', { status: 503 })

  let payload: Record<string, unknown>
  try {
    const form = await req.formData()
    payload = JSON.parse(String(form.get('data') ?? ''))
  } catch {
    return new Response('Bad request', { status: 400 })
  }

  if (typeof payload.verification_token !== 'string' || !sameText(payload.verification_token, expected)) {
    return new Response('Unauthorized', { status: 401 })
  }

  // Encomendas da loja do Ko-fi não são doações.
  if (payload.type === 'Shop Order' || payload.type === 'Commission') {
    return new Response('Ignored', { status: 200 })
  }

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  })

  // O e-mail de quem doou não é repassado: o banco não precisa dele.
  const { verification_token: _token, email: _email, ...donation } = payload
  const { error } = await supabase.rpc('apply_kofi_donation', { p: donation })
  if (error) {
    console.error('apply_kofi_donation', error.message)
    // Erro faz o Ko-fi tentar de novo; repetir não conta duas vezes.
    return new Response('Error', { status: 500 })
  }

  return new Response('OK', { status: 200 })
})
