import { useEffect, useState } from 'react'

import { useActiveWorkspace } from '@/hooks/use-workspaces'
import { supabase } from '@/lib/supabase'

export interface ClinicInfo {
  endereco?: string
  horario?: string
  especialidades?: string
  valores?: string
  observacoes?: string
}

export interface AiAssistantSettings {
  workspace_id: string
  enabled: boolean
  model: string
  system_prompt: string
  clinic_info: ClinicInfo | null
  temperature: number
  voice_style: string | null
  clinic_focus: string | null
  commercial_posture: string | null
}

const DEFAULT_PROMPT =
  'Você é a assistente virtual de uma clínica médica. Responda em português, com tom acolhedor e profissional. Forneça informações com base nos dados da clínica. Quando não souber, diga que um humano vai responder em breve. Nunca dê diagnóstico médico nem recomendação clínica.'

function defaults(workspaceId: string): AiAssistantSettings {
  return {
    workspace_id: workspaceId,
    enabled: false,
    model: 'gpt-4o',
    system_prompt: DEFAULT_PROMPT,
    clinic_info: null,
    temperature: 0.5,
    voice_style: null,
    clinic_focus: null,
    commercial_posture: null,
  }
}

export function useAiAssistantSettings() {
  const workspace = useActiveWorkspace()
  const [settings, setSettings] = useState<AiAssistantSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function load() {
    if (!workspace) {
      setSettings(null)
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    const { data, error: dbErr } = await supabase
      .from('ai_assistant_settings')
      .select(
        'workspace_id, enabled, model, system_prompt, clinic_info, temperature, voice_style, clinic_focus, commercial_posture'
      )
      .eq('workspace_id', workspace.id)
      .maybeSingle()

    if (dbErr) {
      setError(dbErr.message)
      setSettings(defaults(workspace.id))
    } else if (!data) {
      setSettings(defaults(workspace.id))
    } else {
      setSettings({
        ...data,
        temperature: Number(data.temperature) || 0.5,
        clinic_info: (data.clinic_info as ClinicInfo | null) ?? null,
        voice_style: (data.voice_style as string | null) ?? null,
        clinic_focus: (data.clinic_focus as string | null) ?? null,
        commercial_posture: (data.commercial_posture as string | null) ?? null,
      })
    }
    setLoading(false)
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace?.id])

  async function save(patch: Partial<AiAssistantSettings>) {
    if (!workspace || !settings) return false
    setSaving(true)
    setError(null)
    const next: AiAssistantSettings = { ...settings, ...patch, workspace_id: workspace.id }
    const { error: upErr } = await supabase
      .from('ai_assistant_settings')
      .upsert(
        {
          workspace_id: next.workspace_id,
          enabled: next.enabled,
          model: next.model,
          system_prompt: next.system_prompt,
          clinic_info: next.clinic_info,
          temperature: next.temperature,
          voice_style: next.voice_style,
          clinic_focus: next.clinic_focus,
          commercial_posture: next.commercial_posture,
        },
        { onConflict: 'workspace_id' }
      )
    setSaving(false)
    if (upErr) {
      setError(upErr.message)
      return false
    }
    setSettings(next)
    return true
  }

  return { settings, loading, saving, error, save, reload: load }
}
