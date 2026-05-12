-- ============================================================================
-- Finance module foundation (multi-tenant + RLS)
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type WHERE typname = 'finance_transaction_type'
  ) THEN
    CREATE TYPE public.finance_transaction_type AS ENUM ('income', 'expense');
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type WHERE typname = 'finance_transaction_status'
  ) THEN
    CREATE TYPE public.finance_transaction_status AS ENUM ('completed', 'pending', 'cancelled');
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS public.finance_accounts (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id  uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name          text NOT NULL,
  bank_name     text NOT NULL,
  balance       numeric(14,2) NOT NULL DEFAULT 0,
  created_by    uuid REFERENCES auth.users(id),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.finance_categories (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id  uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name          text NOT NULL,
  type          public.finance_transaction_type NOT NULL,
  color         text NOT NULL DEFAULT '#22c55e',
  created_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT finance_categories_workspace_name_unique UNIQUE (workspace_id, name)
);

CREATE TABLE IF NOT EXISTS public.finance_recurrences (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id  uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  title         text NOT NULL,
  amount        numeric(14,2) NOT NULL,
  type          public.finance_transaction_type NOT NULL,
  day_of_month  integer NOT NULL CHECK (day_of_month BETWEEN 1 AND 31),
  is_active     boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.finance_transactions (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id      uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  account_id        uuid REFERENCES public.finance_accounts(id) ON DELETE SET NULL,
  category_id       uuid REFERENCES public.finance_categories(id) ON DELETE SET NULL,
  recurrence_id     uuid REFERENCES public.finance_recurrences(id) ON DELETE SET NULL,
  description       text NOT NULL,
  type              public.finance_transaction_type NOT NULL,
  status            public.finance_transaction_status NOT NULL DEFAULT 'pending',
  amount            numeric(14,2) NOT NULL,
  cost_center       text,
  transaction_date  timestamptz NOT NULL DEFAULT now(),
  created_by        uuid REFERENCES auth.users(id),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS finance_accounts_workspace_idx
  ON public.finance_accounts(workspace_id);

CREATE INDEX IF NOT EXISTS finance_categories_workspace_idx
  ON public.finance_categories(workspace_id);

CREATE INDEX IF NOT EXISTS finance_recurrences_workspace_idx
  ON public.finance_recurrences(workspace_id);

CREATE INDEX IF NOT EXISTS finance_transactions_workspace_date_idx
  ON public.finance_transactions(workspace_id, transaction_date DESC);

DROP TRIGGER IF EXISTS set_finance_accounts_updated_at ON public.finance_accounts;
CREATE TRIGGER set_finance_accounts_updated_at
  BEFORE UPDATE ON public.finance_accounts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS set_finance_recurrences_updated_at ON public.finance_recurrences;
CREATE TRIGGER set_finance_recurrences_updated_at
  BEFORE UPDATE ON public.finance_recurrences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS set_finance_transactions_updated_at ON public.finance_transactions;
CREATE TRIGGER set_finance_transactions_updated_at
  BEFORE UPDATE ON public.finance_transactions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.finance_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_recurrences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS fa_select_members ON public.finance_accounts;
CREATE POLICY fa_select_members ON public.finance_accounts
  FOR SELECT USING (public.is_workspace_member(workspace_id));
DROP POLICY IF EXISTS fa_insert_admins ON public.finance_accounts;
CREATE POLICY fa_insert_admins ON public.finance_accounts
  FOR INSERT WITH CHECK (public.is_workspace_admin(workspace_id));
DROP POLICY IF EXISTS fa_update_admins ON public.finance_accounts;
CREATE POLICY fa_update_admins ON public.finance_accounts
  FOR UPDATE USING (public.is_workspace_admin(workspace_id));
DROP POLICY IF EXISTS fa_delete_admins ON public.finance_accounts;
CREATE POLICY fa_delete_admins ON public.finance_accounts
  FOR DELETE USING (public.is_workspace_admin(workspace_id));

DROP POLICY IF EXISTS fc_select_members ON public.finance_categories;
CREATE POLICY fc_select_members ON public.finance_categories
  FOR SELECT USING (public.is_workspace_member(workspace_id));
DROP POLICY IF EXISTS fc_insert_admins ON public.finance_categories;
CREATE POLICY fc_insert_admins ON public.finance_categories
  FOR INSERT WITH CHECK (public.is_workspace_admin(workspace_id));
DROP POLICY IF EXISTS fc_update_admins ON public.finance_categories;
CREATE POLICY fc_update_admins ON public.finance_categories
  FOR UPDATE USING (public.is_workspace_admin(workspace_id));
DROP POLICY IF EXISTS fc_delete_admins ON public.finance_categories;
CREATE POLICY fc_delete_admins ON public.finance_categories
  FOR DELETE USING (public.is_workspace_admin(workspace_id));

DROP POLICY IF EXISTS fr_select_members ON public.finance_recurrences;
CREATE POLICY fr_select_members ON public.finance_recurrences
  FOR SELECT USING (public.is_workspace_member(workspace_id));
DROP POLICY IF EXISTS fr_insert_admins ON public.finance_recurrences;
CREATE POLICY fr_insert_admins ON public.finance_recurrences
  FOR INSERT WITH CHECK (public.is_workspace_admin(workspace_id));
DROP POLICY IF EXISTS fr_update_admins ON public.finance_recurrences;
CREATE POLICY fr_update_admins ON public.finance_recurrences
  FOR UPDATE USING (public.is_workspace_admin(workspace_id));
DROP POLICY IF EXISTS fr_delete_admins ON public.finance_recurrences;
CREATE POLICY fr_delete_admins ON public.finance_recurrences
  FOR DELETE USING (public.is_workspace_admin(workspace_id));

DROP POLICY IF EXISTS ft_select_members ON public.finance_transactions;
CREATE POLICY ft_select_members ON public.finance_transactions
  FOR SELECT USING (public.is_workspace_member(workspace_id));
DROP POLICY IF EXISTS ft_insert_admins ON public.finance_transactions;
CREATE POLICY ft_insert_admins ON public.finance_transactions
  FOR INSERT WITH CHECK (public.is_workspace_admin(workspace_id));
DROP POLICY IF EXISTS ft_update_admins ON public.finance_transactions;
CREATE POLICY ft_update_admins ON public.finance_transactions
  FOR UPDATE USING (public.is_workspace_admin(workspace_id));
DROP POLICY IF EXISTS ft_delete_admins ON public.finance_transactions;
CREATE POLICY ft_delete_admins ON public.finance_transactions
  FOR DELETE USING (public.is_workspace_admin(workspace_id));
