-- Substitui textarea único de system_prompt por 3 campos estruturados.
-- Reduz risco de prompt injection e dá guarrails ao cliente.
-- system_prompt continua como fallback para configs legadas.

ALTER TABLE public.ai_assistant_settings
  ADD COLUMN IF NOT EXISTS voice_style text,
  ADD COLUMN IF NOT EXISTS clinic_focus text,
  ADD COLUMN IF NOT EXISTS commercial_posture text;

COMMENT ON COLUMN public.ai_assistant_settings.voice_style IS
  'Como a assistente fala: tom, formalidade, tratamento. Ex: "Acolhedora, trata por você, tom de irmã mais velha".';
COMMENT ON COLUMN public.ai_assistant_settings.clinic_focus IS
  'Especialidade e diferencial. Ex: "Cardiologia preventiva, atende particular e Unimed".';
COMMENT ON COLUMN public.ai_assistant_settings.commercial_posture IS
  'Comportamento comercial. Ex: "Quando perguntarem valores, diga R$ 350 e ofereça agendar".';
