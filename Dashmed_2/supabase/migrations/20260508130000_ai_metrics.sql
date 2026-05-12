-- Rastreamento de origem (IA vs humano) pra métricas na página IA.

ALTER TABLE public.whatsapp_messages
  ADD COLUMN IF NOT EXISTS is_ai_reply boolean NOT NULL DEFAULT false;

ALTER TABLE public.medical_appointments
  ADD COLUMN IF NOT EXISTS created_via text NOT NULL DEFAULT 'manual'
    CHECK (created_via IN ('manual', 'ai_whatsapp', 'google_sync'));

-- Índices pras queries de métrica (filtros frequentes por workspace + intervalo).
CREATE INDEX IF NOT EXISTS whatsapp_messages_ai_metrics_idx
  ON public.whatsapp_messages (workspace_id, message_timestamp DESC)
  WHERE is_ai_reply = true;

CREATE INDEX IF NOT EXISTS medical_appointments_created_via_idx
  ON public.medical_appointments (workspace_id, created_at DESC)
  WHERE created_via = 'ai_whatsapp';
