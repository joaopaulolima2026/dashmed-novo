-- ============================================================================
-- RESET — DESTRUTIVO. Apenas para refazer a Fase 2 do zero.
-- ============================================================================
-- Apaga TUDO criado pela migration multitenant_foundation:
--   * tabelas: profiles, workspaces, workspace_members, workspace_settings
--   * triggers, functions, types
-- Rode este script ANTES de re-executar 20260506000001_multitenant_foundation.sql
-- AVISO: se houver usuários cadastrados em auth.users com profiles, os profiles
-- serão apagados (mas auth.users em si permanecem intactos).
-- ============================================================================

-- Trigger externo em auth.users (precisa ser dropado explicitamente)
drop trigger if exists on_auth_user_created on auth.users;

-- Tabelas (CASCADE remove policies, indexes, FKs e triggers próprios)
drop table if exists public.workspace_settings cascade;
drop table if exists public.workspace_members cascade;
drop table if exists public.workspaces cascade;
drop table if exists public.profiles cascade;

-- Functions
drop function if exists public.handle_new_user();
drop function if exists public.add_owner_as_member();
drop function if exists public.create_workspace_settings();
drop function if exists public.is_workspace_member(uuid);
drop function if exists public.is_workspace_admin(uuid);
drop function if exists public.set_updated_at();

-- Types
drop type if exists public.workspace_role;
drop type if exists public.theme_mode;
