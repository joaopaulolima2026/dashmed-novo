-- Lembretes automáticos de consulta via Edge Function appointment-reminders.
-- Colunas registram quando cada lembrete foi enviado (idempotência).
-- pg_cron + pg_net invocam a edge function a cada 15 min.

ALTER TABLE public.medical_appointments
  ADD COLUMN IF NOT EXISTS reminder_24h_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS reminder_2h_sent_at timestamptz;

-- Índice parcial para a varredura do cron (só pega ainda não enviados).
CREATE INDEX IF NOT EXISTS medical_appointments_pending_24h_idx
  ON public.medical_appointments (starts_at)
  WHERE reminder_24h_sent_at IS NULL AND status = 'agendada';

CREATE INDEX IF NOT EXISTS medical_appointments_pending_2h_idx
  ON public.medical_appointments (starts_at)
  WHERE reminder_2h_sent_at IS NULL AND status = 'agendada';
