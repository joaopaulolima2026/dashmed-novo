-- Gate de IA por workspace: cobrança avulsa.
-- Default false → todo workspace novo nasce sem IA. Super-admin habilita ao receber pagamento.

ALTER TABLE public.workspaces
  ADD COLUMN IF NOT EXISTS ai_enabled boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.workspaces.ai_enabled IS
  'Permite uso da assistente IA (resposta automática WhatsApp + agendamento). Pago à parte.';
