-- ============================================================================
-- Adiciona sincronização com Google Calendar para medical_meetings
-- ============================================================================

ALTER TABLE public.medical_meetings
  ADD COLUMN IF NOT EXISTS google_event_id     text,
  ADD COLUMN IF NOT EXISTS google_calendar_id  text,
  ADD COLUMN IF NOT EXISTS last_synced_at      timestamptz;

CREATE INDEX IF NOT EXISTS medical_meetings_google_idx
  ON public.medical_meetings (workspace_id, google_event_id)
  WHERE google_event_id IS NOT NULL;
