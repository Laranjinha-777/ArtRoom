import { supabase } from '../lib/supabase.js'
import { deleteRoom as deleteAnyRoom, listRooms } from './rooms.js'

// Painel admin. O banco confere se quem chama é admin (RLS e as funções
// admin_*); aqui só montamos as consultas.

function adminError(error) {
  const message = error?.message ?? String(error)
  if (/restrito a administradores|permission denied|row-level security/i.test(message)) {
    return new Error('Só administradores podem fazer isso.')
  }
  return new Error(message)
}

// Todas as salas, inclusive rascunhos, banidas e de contas suspensas
// (o RLS mostra tudo para o admin).
export async function listAllRooms() {
  try {
    return await listRooms()
  } catch (error) {
    throw adminError(error)
  }
}

export async function deleteRoom(room) {
  try {
    await deleteAnyRoom(room)
  } catch (error) {
    throw adminError(error)
  }
}

export async function listUsers() {
  const { data, error } = await supabase.rpc('admin_list_users')
  if (error) throw adminError(error)
  return data
}

// Cargo e tags juntos: o banco confere o que quem chama pode mudar.
export async function setProfileAccess(userId, { admin, tags }) {
  const { error } = await supabase.rpc('admin_set_profile_access', { p_user: userId, p_admin: admin, p_tags: tags })
  if (error) throw adminError(error)
}

// Quem pode trocar as cores: 'none', 'orange' ou 'free'. Só conta Dev.
export async function setColorAccess(userId, access) {
  const { error } = await supabase.rpc('admin_set_color_access', { p_user: userId, p_access: access })
  if (error) throw adminError(error)
}

export async function listDonations() {
  const { data, error } = await supabase.rpc('admin_list_donations')
  if (error) throw adminError(error)
  return data
}

// username null desliga a doação da conta. brlCents acerta o valor em reais.
export async function linkDonation(messageId, username, brlCents = null) {
  const { error } = await supabase.rpc('admin_link_donation', {
    p_message_id: messageId,
    p_username: username,
    p_brl_cents: brlCents,
  })
  if (error) throw adminError(error)
}

// O banco não apaga arquivos do Storage: eles saem primeiro, e a exclusão recusa
// se sobrar algum. Se falhar no meio, é só tentar de novo.
const REMOVE_BATCH = 500

export async function deleteAccount(userId) {
  const { data: files, error: listError } = await supabase.rpc('admin_list_account_files', { p_user: userId })
  if (listError) throw adminError(listError)

  for (const bucket of new Set(files.map((file) => file.bucket))) {
    const paths = files.filter((file) => file.bucket === bucket).map((file) => file.path)
    for (let i = 0; i < paths.length; i += REMOVE_BATCH) {
      const { error } = await supabase.storage.from(bucket).remove(paths.slice(i, i + REMOVE_BATCH))
      if (error) throw adminError(error)
    }
  }

  const { error } = await supabase.rpc('admin_delete_account', { p_user: userId })
  if (error) throw adminError(error)
}

// status: 'active' | 'suspended' | 'banned'. until só na suspensão.
export async function setAccountStatus(userId, status, { until = null, note = null } = {}) {
  const { error } = await supabase.rpc('admin_set_account_status', {
    p_user: userId,
    p_status: status,
    p_until: until,
    p_note: note,
  })
  if (error) throw adminError(error)
}
