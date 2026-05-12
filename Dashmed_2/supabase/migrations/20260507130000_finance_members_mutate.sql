-- Finance: permitir que membros do workspace criem/editarem/removam lançamentos e cadastros auxiliares.

DROP POLICY IF EXISTS fa_insert_admins ON public.finance_accounts;
DROP POLICY IF EXISTS fa_update_admins ON public.finance_accounts;
DROP POLICY IF EXISTS fa_delete_admins ON public.finance_accounts;
CREATE POLICY fa_insert_members ON public.finance_accounts
  FOR INSERT WITH CHECK (public.is_workspace_member(workspace_id));
CREATE POLICY fa_update_members ON public.finance_accounts
  FOR UPDATE USING (public.is_workspace_member(workspace_id));
CREATE POLICY fa_delete_members ON public.finance_accounts
  FOR DELETE USING (public.is_workspace_member(workspace_id));

DROP POLICY IF EXISTS fc_insert_admins ON public.finance_categories;
DROP POLICY IF EXISTS fc_update_admins ON public.finance_categories;
DROP POLICY IF EXISTS fc_delete_admins ON public.finance_categories;
CREATE POLICY fc_insert_members ON public.finance_categories
  FOR INSERT WITH CHECK (public.is_workspace_member(workspace_id));
CREATE POLICY fc_update_members ON public.finance_categories
  FOR UPDATE USING (public.is_workspace_member(workspace_id));
CREATE POLICY fc_delete_members ON public.finance_categories
  FOR DELETE USING (public.is_workspace_member(workspace_id));

DROP POLICY IF EXISTS fr_insert_admins ON public.finance_recurrences;
DROP POLICY IF EXISTS fr_update_admins ON public.finance_recurrences;
DROP POLICY IF EXISTS fr_delete_admins ON public.finance_recurrences;
CREATE POLICY fr_insert_members ON public.finance_recurrences
  FOR INSERT WITH CHECK (public.is_workspace_member(workspace_id));
CREATE POLICY fr_update_members ON public.finance_recurrences
  FOR UPDATE USING (public.is_workspace_member(workspace_id));
CREATE POLICY fr_delete_members ON public.finance_recurrences
  FOR DELETE USING (public.is_workspace_member(workspace_id));

DROP POLICY IF EXISTS ft_insert_admins ON public.finance_transactions;
DROP POLICY IF EXISTS ft_update_admins ON public.finance_transactions;
DROP POLICY IF EXISTS ft_delete_admins ON public.finance_transactions;
CREATE POLICY ft_insert_members ON public.finance_transactions
  FOR INSERT WITH CHECK (public.is_workspace_member(workspace_id));
CREATE POLICY ft_update_members ON public.finance_transactions
  FOR UPDATE USING (public.is_workspace_member(workspace_id));
CREATE POLICY ft_delete_members ON public.finance_transactions
  FOR DELETE USING (public.is_workspace_member(workspace_id));
