-- ============================================================================
-- Financeiro: categorias + transações por workspace (multi-tenant via RLS)
-- ============================================================================

CREATE TYPE public.transaction_type AS ENUM ('income', 'expense');

-- ─── Categorias ──────────────────────────────────────────────────────────────

CREATE TABLE public.transaction_categories (
  id            uuid                    PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id  uuid                    NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name          text                    NOT NULL,
  type          public.transaction_type NOT NULL,
  color         text                    NOT NULL DEFAULT '#7c3aed',
  created_at    timestamptz             NOT NULL DEFAULT now(),
  CONSTRAINT transaction_categories_workspace_name_type_unique
    UNIQUE (workspace_id, name, type)
);

ALTER TABLE public.transaction_categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "tc_select_members" ON public.transaction_categories
  FOR SELECT USING (public.is_workspace_member(workspace_id));

CREATE POLICY "tc_select_owner" ON public.transaction_categories
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.workspaces w
            WHERE w.id = workspace_id AND w.owner_id = auth.uid())
  );

CREATE POLICY "tc_insert_members" ON public.transaction_categories
  FOR INSERT WITH CHECK (public.is_workspace_member(workspace_id));

CREATE POLICY "tc_update_members" ON public.transaction_categories
  FOR UPDATE USING (public.is_workspace_member(workspace_id));

CREATE POLICY "tc_delete_admins" ON public.transaction_categories
  FOR DELETE USING (public.is_workspace_admin(workspace_id));

-- ─── Transações ──────────────────────────────────────────────────────────────

CREATE TABLE public.transactions (
  id            uuid                    PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id  uuid                    NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  category_id   uuid                    REFERENCES public.transaction_categories(id) ON DELETE SET NULL,
  type          public.transaction_type NOT NULL,
  amount        numeric(14, 2)          NOT NULL CHECK (amount > 0),
  description   text                    NOT NULL,
  notes         text,
  occurred_at   date                    NOT NULL DEFAULT CURRENT_DATE,
  created_by    uuid                    REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at    timestamptz             NOT NULL DEFAULT now(),
  updated_at    timestamptz             NOT NULL DEFAULT now()
);

CREATE INDEX transactions_workspace_occurred_idx
  ON public.transactions (workspace_id, occurred_at DESC);

CREATE TRIGGER set_transactions_updated_at
  BEFORE UPDATE ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "tx_select_members" ON public.transactions
  FOR SELECT USING (public.is_workspace_member(workspace_id));

CREATE POLICY "tx_select_owner" ON public.transactions
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.workspaces w
            WHERE w.id = workspace_id AND w.owner_id = auth.uid())
  );

CREATE POLICY "tx_insert_members" ON public.transactions
  FOR INSERT WITH CHECK (public.is_workspace_member(workspace_id));

CREATE POLICY "tx_update_members" ON public.transactions
  FOR UPDATE USING (public.is_workspace_member(workspace_id));

CREATE POLICY "tx_delete_members" ON public.transactions
  FOR DELETE USING (public.is_workspace_member(workspace_id));

-- ─── Seed automático de categorias quando um workspace nasce ─────────────────

CREATE OR REPLACE FUNCTION public.seed_default_transaction_categories()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.transaction_categories (workspace_id, name, type, color) VALUES
    (NEW.id, 'Vendas',             'income'::public.transaction_type,  '#10b981'),
    (NEW.id, 'Serviços',           'income'::public.transaction_type,  '#06b6d4'),
    (NEW.id, 'Outros (receita)',   'income'::public.transaction_type,  '#84cc16'),
    (NEW.id, 'Operacional',        'expense'::public.transaction_type, '#ef4444'),
    (NEW.id, 'Folha de pagamento', 'expense'::public.transaction_type, '#f97316'),
    (NEW.id, 'Marketing',          'expense'::public.transaction_type, '#ec4899'),
    (NEW.id, 'Outros (despesa)',   'expense'::public.transaction_type, '#94a3b8')
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS seed_default_categories_trigger ON public.workspaces;
CREATE TRIGGER seed_default_categories_trigger
  AFTER INSERT ON public.workspaces
  FOR EACH ROW EXECUTE FUNCTION public.seed_default_transaction_categories();

-- Backfill: workspaces existentes ficam com as categorias padrão também
INSERT INTO public.transaction_categories (workspace_id, name, type, color)
SELECT w.id, c.name, c.type::public.transaction_type, c.color
FROM public.workspaces w
CROSS JOIN (VALUES
  ('Vendas',             'income',  '#10b981'),
  ('Serviços',           'income',  '#06b6d4'),
  ('Outros (receita)',   'income',  '#84cc16'),
  ('Operacional',        'expense', '#ef4444'),
  ('Folha de pagamento', 'expense', '#f97316'),
  ('Marketing',          'expense', '#ec4899'),
  ('Outros (despesa)',   'expense', '#94a3b8')
) AS c(name, type, color)
ON CONFLICT DO NOTHING;
