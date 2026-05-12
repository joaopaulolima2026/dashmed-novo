-- ============================================================================
-- Agenda médica + financeiro (colunas esperadas pela aplicação e pelo comparecimento → receita).
-- ============================================================================

ALTER TABLE public.medical_appointments
  ADD COLUMN IF NOT EXISTS title text DEFAULT 'Consulta',
  ADD COLUMN IF NOT EXISTS internal_notes text,
  ADD COLUMN IF NOT EXISTS estimated_amount numeric(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS discount_amount numeric(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS deposit_amount numeric(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS deposit_option text NOT NULL DEFAULT 'none'
    CHECK (deposit_option IN ('none', 'paid')),
  ADD COLUMN IF NOT EXISTS is_first_visit boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS arrival_finance_transaction_id uuid
    REFERENCES public.finance_transactions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS attended_at timestamptz;

COMMENT ON COLUMN public.medical_appointments.arrival_finance_transaction_id IS
  'Receita lançada no financeiro quando o paciente comparece com pagamento confirmado.';

CREATE INDEX IF NOT EXISTS medical_appointments_arrival_tx_idx
  ON public.medical_appointments (workspace_id, arrival_finance_transaction_id)
  WHERE arrival_finance_transaction_id IS NOT NULL;
