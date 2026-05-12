-- Configuração global da IA (estado, modelo, temperatura) — gerida apenas pelo super-admin.
-- Single-row table (id='global') pra blindar contra customer mexer em modelo/temperatura,
-- evitando consumo indevido de tokens ou desconfigurar o agente.
-- Per-workspace continua só com system_prompt e clinic_info em ai_assistant_settings.

CREATE TABLE IF NOT EXISTS public.ai_global_settings (
  id           text PRIMARY KEY DEFAULT 'global' CHECK (id = 'global'),
  enabled      boolean NOT NULL DEFAULT true,
  model        text NOT NULL DEFAULT 'gpt-4o',
  temperature  numeric(3,2) NOT NULL DEFAULT 0.5
                 CHECK (temperature >= 0 AND temperature <= 1),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  updated_by   uuid REFERENCES auth.users(id)
);

INSERT INTO public.ai_global_settings (id) VALUES ('global')
  ON CONFLICT (id) DO NOTHING;

DROP TRIGGER IF EXISTS set_ai_global_settings_updated_at ON public.ai_global_settings;
CREATE TRIGGER set_ai_global_settings_updated_at
  BEFORE UPDATE ON public.ai_global_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.ai_global_settings ENABLE ROW LEVEL SECURITY;

-- Qualquer user autenticado pode LER (front mostra estado pro super-admin; webhook usa service_role).
DROP POLICY IF EXISTS ags_select_authenticated ON public.ai_global_settings;
CREATE POLICY ags_select_authenticated ON public.ai_global_settings
  FOR SELECT USING (auth.uid() IS NOT NULL);

-- Nenhuma policy de INSERT/UPDATE/DELETE → API anon/auth não pode escrever.
-- Mudanças só via Edge Function `super-admin` (service_role bypassa RLS).
