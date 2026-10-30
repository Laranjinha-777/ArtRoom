-- =====================================================================
-- ArtRoom: tira funções de trigger da API
--
-- O Supabase expõe toda função do schema public em /rest/v1/rpc. As
-- funções abaixo só servem para triggers (chamá-las por RPC dá erro de
-- qualquer jeito), mas o linter de segurança aponta as SECURITY DEFINER.
-- O Postgres só confere EXECUTE quando o trigger é criado, então revogar
-- não afeta os triggers.
--
-- is_admin() continua executável de propósito: as políticas de RLS a
-- chamam com o papel de quem faz a consulta, e ela só revela se o
-- próprio usuário é admin.
--
-- Idempotente: REVOKE repetido não dá erro.
-- =====================================================================

revoke execute on function
  public.handle_new_user(),
  public.handle_like_change(),
  public.rooms_before_insert(),
  public.rooms_before_update(),
  public.reports_before_update(),
  public.room_bans_before_update(),
  public.room_bans_after_change()
from public, anon, authenticated;
