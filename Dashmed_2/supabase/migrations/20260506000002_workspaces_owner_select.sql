-- ============================================================================
-- Fix: permitir owner ler seus próprios workspaces sem depender de membership
-- ============================================================================
-- Problema: INSERT...RETURNING via PostgREST falhava com "new row violates RLS"
-- mesmo com WITH CHECK passando, porque a policy SELECT
-- (workspaces_select_members) avaliava is_workspace_member() ANTES do trigger
-- AFTER INSERT que cria a entrada em workspace_members.
--
-- Solução: adicionar policy SELECT independente para owners. Cobre o caminho
-- crítico do RETURNING e também é uma defesa caso workspace_members fique
-- corrompido por algum bug futuro.
-- ============================================================================

create policy "workspaces_select_owner"
  on public.workspaces for select
  using (owner_id = auth.uid());
