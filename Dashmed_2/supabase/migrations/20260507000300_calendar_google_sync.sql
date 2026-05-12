-- ============================================================================
-- Google Calendar sync: estende medical_appointments + tabela de credenciais
-- ============================================================================

-- ── Colunas de sincronização em medical_appointments ────────────────────────
ALTER TABLE public.medical_appointments
  ADD COLUMN IF NOT EXISTS google_event_id     text,
  ADD COLUMN IF NOT EXISTS google_calendar_id  text,
  ADD COLUMN IF NOT EXISTS last_synced_at      timestamptz;

CREATE INDEX IF NOT EXISTS medical_appointments_google_idx
  ON public.medical_appointments (workspace_id, google_event_id)
  WHERE google_event_id IS NOT NULL;

-- ── Tabela de credenciais por usuário ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.calendar_integrations (
  id                  uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id        uuid        NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id             uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider            text        NOT NULL DEFAULT 'google',
  access_token        text        NOT NULL,
  refresh_token       text,
  expires_at          timestamptz,
  google_calendar_id  text        NOT NULL DEFAULT 'primary',
  email               text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT calendar_integrations_unique UNIQUE (workspace_id, user_id, provider)
);

DROP TRIGGER IF EXISTS set_calendar_integrations_updated_at ON public.calendar_integrations;
CREATE TRIGGER set_calendar_integrations_updated_at
  BEFORE UPDATE ON public.calendar_integrations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.calendar_integrations ENABLE ROW LEVEL SECURITY;

-- Tokens são sensíveis — só o próprio user vê / muta.
DROP POLICY IF EXISTS "ci_select_self" ON public.calendar_integrations;
CREATE POLICY "ci_select_self" ON public.calendar_integrations
  FOR SELECT USING (user_id = auth.uid());

DROP POLICY IF EXISTS "ci_insert_self" ON public.calendar_integrations;
CREATE POLICY "ci_insert_self" ON public.calendar_integrations
  FOR INSERT WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "ci_update_self" ON public.calendar_integrations;
CREATE POLICY "ci_update_self" ON public.calendar_integrations
  FOR UPDATE USING (user_id = auth.uid());

DROP POLICY IF EXISTS "ci_delete_self" ON public.calendar_integrations;
CREATE POLICY "ci_delete_self" ON public.calendar_integrations
  FOR DELETE USING (user_id = auth.uid());
