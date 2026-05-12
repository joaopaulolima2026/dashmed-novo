-- Integração Agenda ↔ Financeiro: vínculo explícito + metadados de comparecimento

ALTER TABLE public.medical_appointments
  ADD COLUMN IF NOT EXISTS attended_at timestamptz,
  ADD COLUMN IF NOT EXISTS discount_amount numeric(14,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0);

ALTER TABLE public.finance_transactions
  ADD COLUMN IF NOT EXISTS source_appointment_id uuid REFERENCES public.medical_appointments(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS finance_transactions_source_appointment_idx
  ON public.finance_transactions (workspace_id, source_appointment_id)
  WHERE source_appointment_id IS NOT NULL;

COMMENT ON COLUMN public.finance_transactions.source_appointment_id IS
  'Consulta que originou a receita (compareceu na agenda).';

COMMENT ON COLUMN public.medical_appointments.attended_at IS
  'Momento em que o paciente foi marcado como compareceu.';
