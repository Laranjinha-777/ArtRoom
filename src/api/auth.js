import { supabase } from '../lib/supabase.js'
import { USERNAME_HINT, usernameKey } from '../lib/username.js'

// Mínimo padrão do Supabase Auth (Authentication → Providers → Email).
// Se aumentar lá, aumente aqui.
export const MIN_PASSWORD_LENGTH = 6
export const PROFILE_UPDATED_EVENT = 'artroom:profile-updated'

function friendlyAuthError(error) {
  const message = error?.message ?? String(error)
  const code = error?.code ?? ''
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(message)) {
    return new Error('E-mail ou senha incorretos.')
  }
  if (code === 'email_not_confirmed' || /email not confirmed/i.test(message)) {
    return new Error('Confirme seu e-mail antes de entrar. Procure o link na sua caixa de entrada (e no spam).')
  }
  if (code === 'user_already_exists' || /already registered/i.test(message)) {
    return new Error('Já existe uma conta com esse e-mail.')
  }
  if (code === 'same_password' || /different from the old password/i.test(message)) {
    return new Error('A senha nova precisa ser diferente da atual.')
  }
  if (code === 'weak_password' || /password should be/i.test(message)) {
    return new Error(`A senha precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`)
  }
  if (code === '23505' || /duplicate key|profiles_username_key/i.test(message)) {
    return new Error('Esse nome de usuário já está em uso.')
  }
  if (/profiles_username_check/i.test(message)) {
    return new Error(`Nome de usuário: ${USERNAME_HINT}`)
  }
  if (/profiles_(instagram|pinterest)_username_check/i.test(message)) {
    return new Error('Confira o usuário do Instagram e do Pinterest.')
  }
  if (code === 'user_banned' || /user is banned/i.test(message)) {
    return new Error('Esta conta está suspensa ou banida. Fale com a administração do ArtRoom.')
  }
  if (code.includes('rate_limit') || /rate limit/i.test(message)) {
    return new Error('Muitas tentativas seguidas. Espere alguns minutos e tente de novo.')
  }
  if (/failed to fetch|network/i.test(message)) {
    return new Error('Sem conexão com o servidor. Confira sua internet e o .env.')
  }
  return new Error(message)
}

const redirectTo = (path) => `${window.location.origin}${path}`

export async function isUsernameAvailable(username) {
  const { data, error } = await supabase.from('profiles').select('id').eq('username_key', usernameKey(username)).maybeSingle()
  if (error) throw friendlyAuthError(error)
  return !data
}

// O username vai nos metadados; o trigger handle_new_user
// cria o perfil com eles (migration 20261029225011_signup_username.sql).
export async function signUp({ email, password, username }) {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { username },
      emailRedirectTo: redirectTo('/entrar'),
    },
  })
  if (error) throw friendlyAuthError(error)
  // Com confirmação de e-mail ligada, o Supabase não acusa e-mail repetido
  // (para não revelar quem tem conta); o sinal é vir sem identidades.
  if (data.user && data.user.identities?.length === 0) {
    throw new Error('Já existe uma conta com esse e-mail.')
  }
  return { needsConfirmation: !data.session }
}

export async function signIn({ email, password }) {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw friendlyAuthError(error)
}

export async function signOut() {
  const { error } = await supabase.auth.signOut()
  if (error) throw friendlyAuthError(error)
}

export async function sendPasswordReset(email) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: redirectTo('/entrar?modo=nova-senha'),
  })
  if (error) throw friendlyAuthError(error)
}

export async function updatePassword(password) {
  const { error } = await supabase.auth.updateUser({ password })
  if (error) throw friendlyAuthError(error)
}

export async function getProfile(userId) {
  const { data, error } = await supabase
    .from('profiles')
    .select('username, role, account_status, suspended_until, instagram_username, pinterest_username, avatar_path, tags, hidden_tags, color_access, accent_color')
    .eq('id', userId)
    .maybeSingle()
  if (error) throw friendlyAuthError(error)
  return data
}

// Atualiza o próprio perfil (o RLS só deixa mexer na própria linha e os
// GRANTs só nestas colunas: username, instagram, pinterest, foto e tags escondidas). Avisa a
// página para a moldura mostrar logo o nome e a foto novos.
export async function updateProfile(userId, fields) {
  const { data, error } = await supabase.from('profiles').update(fields).eq('id', userId).select('username').maybeSingle()
  if (error) throw friendlyAuthError(error)
  if (!data) throw new Error('Não foi possível salvar o perfil. Entre de novo e tente outra vez.')
  window.dispatchEvent(new Event(PROFILE_UPDATED_EVENT))
}
