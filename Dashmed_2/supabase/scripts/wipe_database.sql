-- ============================================================================
-- WIPE COMPLETO — IRREVERSÍVEL
-- ============================================================================
-- Apaga TODO o schema public (tabelas, views, functions, types, sequences).
-- Mantém intactos:
--   * auth.users (autenticação do Supabase)
--   * storage (buckets)
--   * extensions
--
-- Use APENAS quando quiser começar do zero o schema public.
-- Após rodar isto, execute as migrations da Fase 2 em sequência.
-- ============================================================================

drop schema public cascade;
create schema public;

-- Restaura permissões padrão do Supabase
grant usage on schema public to postgres, anon, authenticated, service_role;
grant all on schema public to postgres, service_role;
grant all on all tables in schema public to postgres, anon, authenticated, service_role;
grant all on all routines in schema public to postgres, anon, authenticated, service_role;
grant all on all sequences in schema public to postgres, anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  grant all on tables to postgres, anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  grant all on routines to postgres, anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  grant all on sequences to postgres, anon, authenticated, service_role;

-- Reabilita extensões essenciais que costumam estar instaladas no schema public
-- (idempotente — se já estavam em outro schema, ignora)
create extension if not exists "uuid-ossp" with schema extensions;
create extension if not exists "pgcrypto" with schema extensions;
