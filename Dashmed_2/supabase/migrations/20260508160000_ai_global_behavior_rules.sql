-- Regras de comportamento globais editáveis pelo super-admin (sem redeploy).
-- Antes ficavam hardcoded no Edge Function evolution-webhook.

ALTER TABLE public.ai_global_settings
  ADD COLUMN IF NOT EXISTS behavior_rules text NOT NULL DEFAULT '';

UPDATE public.ai_global_settings
SET behavior_rules = E'Regras de comportamento (obrigatórias):\n- Responda de forma curta e direta — no máximo 2 parágrafos pequenos por mensagem.\n- Use linguagem simples, sem termos técnicos ou difíceis.\n- Use emojis com moderação, apenas quando ajudar a humanizar a resposta.\n- Seja educado, simpático e objetivo.\n- Nunca dê diagnóstico médico, prescrição ou recomendação clínica.\n- Nunca peça dados sensíveis (CPF completo, cartão, senha).\n- Se não souber algo, diga que um humano vai responder em breve.'
WHERE id = 'global' AND (behavior_rules IS NULL OR behavior_rules = '');
