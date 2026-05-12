import {
  Bot,
  CalendarCheck,
  Loader2,
  MessageSquare,
  Save,
  Users,
  Zap,
  PowerOff,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { AiAssistantSettings, ClinicInfo } from '@/hooks/use-ai-assistant-settings'
import { useAiAssistantSettings } from '@/hooks/use-ai-assistant-settings'
import { useAiMetrics } from '@/hooks/use-ai-metrics'
import { useWhatsAppInstance } from '@/hooks/use-whatsapp-instance'
import { useActiveWorkspace } from '@/hooks/use-workspaces'
import { isEvolutionConfigured } from '@/lib/evolution-api'
import { loadWhatsAppChatsSynced } from '@/lib/whatsapp-chats-sync'
import {
  collectIndividualChatAiStateRows,
  countIndividualInboxChats,
  upsertWhatsAppChatAiStateRows,
} from '@/lib/whatsapp-bulk-ai-state'
import { cn } from '@/lib/utils'

const TEXTAREA =
  'flex min-h-[120px] w-full rounded-md border border-input bg-background/60 px-3 py-2 text-sm text-foreground shadow-sm transition-colors placeholder:text-muted-foreground/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 dark:bg-muted/25 dark:border-border/70 dark:placeholder:text-muted-foreground/70'

function emptyClinic(): ClinicInfo {
  return { endereco: '', horario: '', especialidades: '', valores: '', observacoes: '' }
}

function mergeClinic(base: ClinicInfo | null | undefined): ClinicInfo {
  return { ...emptyClinic(), ...base }
}

function MetricTile({
  icon,
  label,
  value,
  loading,
}: {
  icon: React.ReactNode
  label: string
  value: number
  loading: boolean
}) {
  return (
    <div className="rounded-lg border border-border/70 bg-background/40 px-3 py-2.5 dark:bg-muted/15">
      <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-muted-foreground">
        <span className="text-primary/80">{icon}</span>
        {label}
      </div>
      <p className="mt-1 text-2xl font-semibold tabular-nums">
        {loading ? <span className="opacity-40">…</span> : value.toLocaleString('pt-BR')}
      </p>
    </div>
  )
}

export function AiAssistantPage() {
  const workspace = useActiveWorkspace()
  const canEditSettings = workspace?.role === 'owner' || workspace?.role === 'admin'
  const { settings, loading, saving, error, save, reload } = useAiAssistantSettings()
  const { metrics, loading: loadingMetrics } = useAiMetrics()
  const { row: waInstance, status: waStatus, loading: waLoading } = useWhatsAppInstance()
  const [draft, setDraft] = useState<AiAssistantSettings | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [bulkError, setBulkError] = useState<string | null>(null)
  const [bulkRunning, setBulkRunning] = useState(false)

  useEffect(() => {
    if (settings) {
      setDraft({
        ...settings,
        clinic_info: mergeClinic(settings.clinic_info),
      })
    }
  }, [settings])

  useEffect(() => {
    if (!notice) return
    const t = window.setTimeout(() => setNotice(null), 3200)
    return () => window.clearTimeout(t)
  }, [notice])

  if (!workspace) {
    return (
      <div className="p-6 text-sm text-muted-foreground">Selecione um workspace para configurar a assistente.</div>
    )
  }

  if (loading || !draft) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
        Carregando…
      </div>
    )
  }

  const clinic = draft.clinic_info ?? emptyClinic()
  const waConnected = waStatus?.connectionStatus === 'open'
  const canBulkAi = Boolean(
    canEditSettings && workspace.ai_enabled && waInstance && isEvolutionConfigured()
  )

  async function runBulkChatAi(enabled: boolean) {
    setBulkError(null)
    if (!workspace || !waInstance || !canEditSettings) return
    if (!workspace.ai_enabled) {
      setBulkError('O pacote de IA deste workspace está desligado. Peça ao suporte para ativar.')
      return
    }
    if (!isEvolutionConfigured()) {
      setBulkError('Configure VITE_EVOLUTION_API_URL e VITE_EVOLUTION_API_KEY no .env.')
      return
    }
    if (!enabled) {
      const ok = window.confirm(
        'Desligar a autoresposta da IA em todas as conversas individuais da lista atual do WhatsApp?'
      )
      if (!ok) return
    }
    setBulkRunning(true)
    try {
      const chats = await loadWhatsAppChatsSynced(workspace.id, waInstance.instance_name)
      const individualCount = countIndividualInboxChats(chats)
      if (individualCount === 0) {
        setBulkError(
          'Não há conversas individuais na lista. Abra a aba Conversas e toque em atualizar para sincronizar.'
        )
        return
      }
      const rows = collectIndividualChatAiStateRows(
        workspace.id,
        waInstance.instance_name,
        chats,
        enabled
      )
      const { error } = await upsertWhatsAppChatAiStateRows(rows)
      if (error) {
        setBulkError(error)
        return
      }
      setNotice(
        enabled
          ? `Autoresposta ativada para ${individualCount} conversa(s) individual(is) da lista (como no toggle por chat). Grupos não entram.`
          : `Autoresposta desativada para ${individualCount} conversa(s) individual(is) da lista.`
      )
    } catch (e) {
      setBulkError(e instanceof Error ? e.message : 'Falha ao carregar conversas do WhatsApp.')
    } finally {
      setBulkRunning(false)
    }
  }

  function setClinic(patch: Partial<ClinicInfo>) {
    setDraft((d) =>
      d
        ? {
            ...d,
            clinic_info: { ...mergeClinic(d.clinic_info), ...patch },
          }
        : d
    )
  }

  return (
    <div className="min-h-full bg-background p-4 text-foreground md:p-6 lg:p-8">
      <div className="mx-auto max-w-3xl space-y-5">
        <header>
          <div className="flex items-center gap-2 text-primary">
            <Bot className="h-7 w-7" aria-hidden />
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">Workspace</p>
          </div>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Assistente IA</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Contexto e instruções para a assistente virtual da clínica (sem diagnóstico automático).
          </p>
        </header>

        <Card className="border-border bg-card/80">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Atividade da assistente
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MetricTile
              icon={<MessageSquare className="h-4 w-4" />}
              label="Respostas (24h)"
              value={metrics.repliesLast24h}
              loading={loadingMetrics}
            />
            <MetricTile
              icon={<MessageSquare className="h-4 w-4" />}
              label="Respostas (30d)"
              value={metrics.repliesLast30d}
              loading={loadingMetrics}
            />
            <MetricTile
              icon={<CalendarCheck className="h-4 w-4" />}
              label="Consultas via IA"
              value={metrics.appointmentsViaAi}
              loading={loadingMetrics}
            />
            <MetricTile
              icon={<Users className="h-4 w-4" />}
              label="Conversas com IA"
              value={metrics.activeChats}
              loading={loadingMetrics}
            />
          </CardContent>
        </Card>

        <Card className="border-border bg-card/80">
          <CardHeader>
            <CardTitle className="text-lg">Autoresposta em todas as conversas</CardTitle>
            <CardDescription>
              Por padrão a IA só responde onde você liga o botão na conversa. Use isto para preparar{' '}
              <strong>todas as conversas individuais</strong> que aparecem na aba{' '}
              <Link to="/conversas" className="font-medium text-primary underline underline-offset-2">
                Conversas
              </Link>{' '}
              — assim, quando alguém escrever, o webhook já encontra a IA ligada para aquele contato.
              Grupos do WhatsApp não são incluídos.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {!workspace.ai_enabled ? (
              <p className="text-sm text-amber-700 dark:text-amber-400">
                A IA do workspace está desligada. Ative o pacote de IA (suporte / super-admin) para usar
                autoresposta.
              </p>
            ) : null}
            {waLoading ? (
              <p className="text-xs text-muted-foreground">Carregando instância WhatsApp…</p>
            ) : !waInstance ? (
              <p className="text-sm text-muted-foreground">
                Nenhuma instância WhatsApp neste workspace. Configure em Configurações → WhatsApp.
              </p>
            ) : !isEvolutionConfigured() ? (
              <p className="text-sm text-muted-foreground">
                API Evolution não configurada no front — não é possível sincronizar a lista de conversas.
              </p>
            ) : !waConnected ? (
              <p className="text-xs text-amber-700 dark:text-amber-400">
                WhatsApp parece offline. Pode ativar mesmo assim, mas sincronize com o telefone ligado para
                a lista estar atualizada.
              </p>
            ) : null}
            {bulkError ? (
              <div className="rounded-lg border border-destructive/35 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {bulkError}
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                disabled={!canBulkAi || bulkRunning}
                className="bg-primary text-primary-foreground hover:bg-primary/90"
                onClick={() => void runBulkChatAi(true)}
              >
                {bulkRunning ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    A sincronizar…
                  </>
                ) : (
                  <>
                    <Zap className="mr-2 h-4 w-4" />
                    Ativar IA em todas as conversas (1:1)
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={!canBulkAi || bulkRunning}
                onClick={() => void runBulkChatAi(false)}
              >
                <PowerOff className="mr-2 h-4 w-4" />
                Desativar IA em todas (1:1)
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Isto não envia mensagem a ninguém — apenas regista no sistema que a IA pode autoresponder
              nesses chats, tal como o interruptor por conversa.
            </p>
          </CardContent>
        </Card>

        {notice ? (
          <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-800 dark:text-emerald-300">
            {notice}
          </div>
        ) : null}
        {error ? (
          <div className="rounded-lg border border-destructive/35 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
            <button
              type="button"
              className="ml-2 underline underline-offset-2"
              onClick={() => void reload()}
            >
              Tentar novamente
            </button>
          </div>
        ) : null}

        <Card className="border-border bg-card/80">
          <CardHeader>
            <CardTitle className="text-lg">Personalidade da assistente</CardTitle>
            <CardDescription>
              Conte como sua assistente deve se comportar. Não é prompt livre — preencha os 3 blocos
              abaixo e o sistema combina tudo automaticamente.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="ai-voice">Voz e tom</Label>
              <textarea
                id="ai-voice"
                className={cn(TEXTAREA, 'min-h-[80px]', !canEditSettings && 'cursor-default opacity-80')}
                rows={3}
                value={draft.voice_style ?? ''}
                readOnly={!canEditSettings}
                placeholder="Ex.: Acolhedora, trata por você, tom de irmã mais velha. Linguagem simples e calorosa."
                onChange={(e) => setDraft((d) => (d ? { ...d, voice_style: e.target.value } : d))}
              />
              <p className="text-xs text-muted-foreground">
                Como a assistente fala: formalidade, tratamento, energia.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ai-focus">Foco da clínica</Label>
              <textarea
                id="ai-focus"
                className={cn(TEXTAREA, 'min-h-[80px]', !canEditSettings && 'cursor-default opacity-80')}
                rows={3}
                value={draft.clinic_focus ?? ''}
                readOnly={!canEditSettings}
                placeholder="Ex.: Cardiologia preventiva. Atende particular e Unimed. Diferencial: laudo no mesmo dia."
                onChange={(e) => setDraft((d) => (d ? { ...d, clinic_focus: e.target.value } : d))}
              />
              <p className="text-xs text-muted-foreground">
                Especialidade, público, diferencial — orienta o que ela enfatiza.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ai-posture">Postura comercial</Label>
              <textarea
                id="ai-posture"
                className={cn(TEXTAREA, 'min-h-[80px]', !canEditSettings && 'cursor-default opacity-80')}
                rows={3}
                value={draft.commercial_posture ?? ''}
                readOnly={!canEditSettings}
                placeholder="Ex.: Quando perguntarem valores, diga que a consulta inicia em R$ 350 e ofereça agendar avaliação. Não dê desconto sem confirmar."
                onChange={(e) =>
                  setDraft((d) => (d ? { ...d, commercial_posture: e.target.value } : d))
                }
              />
              <p className="text-xs text-muted-foreground">
                O que dizer sobre preço, formas de pagamento, urgências, primeira consulta.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border bg-card/80">
          <CardHeader>
            <CardTitle className="text-lg">Informações da clínica</CardTitle>
            <CardDescription>Dados que a IA pode usar para responder a perguntas gerais (localização, horários, etc.).</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="cl-end">Endereço</Label>
              <Input
                id="cl-end"
                value={clinic.endereco ?? ''}
                readOnly={!canEditSettings}
                onChange={(e) => setClinic({ endereco: e.target.value })}
                placeholder="Rua, número, cidade…"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cl-hor">Horário</Label>
              <Input
                id="cl-hor"
                value={clinic.horario ?? ''}
                readOnly={!canEditSettings}
                onChange={(e) => setClinic({ horario: e.target.value })}
                placeholder="Seg–Sex 8h–18h"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cl-esp">Especialidades</Label>
              <Input
                id="cl-esp"
                value={clinic.especialidades ?? ''}
                readOnly={!canEditSettings}
                onChange={(e) => setClinic({ especialidades: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cl-val">Valores orientativos</Label>
              <Input
                id="cl-val"
                value={clinic.valores ?? ''}
                readOnly={!canEditSettings}
                onChange={(e) => setClinic({ valores: e.target.value })}
                placeholder="Consulta a partir de…"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="cl-obs">Observações</Label>
              <textarea
                id="cl-obs"
                className={cn(TEXTAREA, !canEditSettings && 'cursor-default opacity-80')}
                rows={3}
                value={clinic.observacoes ?? ''}
                readOnly={!canEditSettings}
                onChange={(e) => setClinic({ observacoes: e.target.value })}
              />
            </div>
          </CardContent>
        </Card>

        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => void reload()} disabled={saving}>
            Recarregar
          </Button>
          <Button
            type="button"
            disabled={saving || !canEditSettings}
            className="bg-primary text-primary-foreground hover:bg-primary/90"
            onClick={async () => {
              if (!canEditSettings) return
              const merged = mergeClinic(draft.clinic_info)
              const hasAny = Object.values(merged).some(
                (v) => typeof v === 'string' && v.trim().length > 0
              )
              const clinic_info = hasAny ? merged : null
              /* enabled/model/temperature são geridos pelo super-admin (ai_global_settings).
               * Customer salva os 3 campos estruturados + clinic_info. */
              const ok = await save({
                voice_style: draft.voice_style?.trim() || null,
                clinic_focus: draft.clinic_focus?.trim() || null,
                commercial_posture: draft.commercial_posture?.trim() || null,
                clinic_info,
              })
              if (ok) setNotice('Configurações salvas.')
            }}
          >
            {saving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Salvando…
              </>
            ) : (
              <>
                <Save className="mr-2 h-4 w-4" />
                Salvar
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  )
}
