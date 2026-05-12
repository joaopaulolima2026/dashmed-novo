import { Bot, Loader2, RefreshCw, Save, ShieldCheck, UserPlus } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { supabase } from '@/lib/supabase'

const MODELS = ['gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo'] as const

interface AiGlobalSettings {
  enabled: boolean
  model: string
  temperature: number
  behavior_rules: string
}

const TEXTAREA_CLS =
  'flex min-h-[160px] w-full rounded-md border border-input bg-background/60 px-3 py-2 text-sm font-mono text-foreground shadow-sm transition-colors placeholder:text-muted-foreground/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:bg-muted/25 dark:border-border/70'

interface WorkspaceItem {
  id: string
  name: string
  ai_enabled: boolean
  owner_email: string | null
  member_count: number
  created_at: string
}

const FUNCTION_URL = `${import.meta.env.VITE_SUPABASE_URL as string}/functions/v1/super-admin`

async function callSuperAdmin<T>(payload: unknown): Promise<T> {
  const { data: { session } } = await supabase.auth.getSession()
  const token = session?.access_token
  if (!token) throw new Error('Sessão expirada. Faça login novamente.')
  const res = await fetch(FUNCTION_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })
  const json = (await res.json().catch(() => null)) as { error?: string } & Record<string, unknown>
  if (!res.ok) {
    throw new Error(json?.error ?? `HTTP ${res.status}`)
  }
  return json as T
}

export function SuperAdminPage() {
  const [workspaces, setWorkspaces] = useState<WorkspaceItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const r = await callSuperAdmin<{ workspaces: WorkspaceItem[] }>({ action: 'list_workspaces' })
      setWorkspaces(r.workspaces)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao listar workspaces.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  useEffect(() => {
    if (!notice) return
    const t = window.setTimeout(() => setNotice(null), 3500)
    return () => window.clearTimeout(t)
  }, [notice])

  async function toggleAi(ws: WorkspaceItem) {
    setBusyId(ws.id)
    try {
      await callSuperAdmin({
        action: 'set_ai_enabled',
        workspace_id: ws.id,
        enabled: !ws.ai_enabled,
      })
      setWorkspaces((prev) =>
        prev.map((w) => (w.id === ws.id ? { ...w, ai_enabled: !w.ai_enabled } : w))
      )
      setNotice(`IA ${!ws.ai_enabled ? 'ativada' : 'desativada'} em "${ws.name}".`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao atualizar.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="min-h-full bg-background p-4 text-foreground md:p-6 lg:p-8">
      <div className="mx-auto max-w-5xl space-y-5">
        <header>
          <div className="flex items-center gap-2 text-primary">
            <ShieldCheck className="h-7 w-7" aria-hidden />
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
              Painel restrito
            </p>
          </div>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Super-admin</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Gerencie clientes e libere a assistente IA conforme o pagamento.
          </p>
        </header>

        {notice && (
          <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-800 dark:text-emerald-300">
            {notice}
          </div>
        )}
        {error && (
          <div className="rounded-lg border border-destructive/35 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        )}

        <GlobalAiSettingsCard setNotice={setNotice} setError={setError} />

        <CreateCustomerCard onCreated={() => void reload()} setNotice={setNotice} setError={setError} />

        <Card className="border-border bg-card/80">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
            <div>
              <CardTitle className="text-lg">Workspaces ({workspaces.length})</CardTitle>
              <CardDescription>Toggle ativa/desativa a assistente IA paga por cliente.</CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => void reload()} disabled={loading}>
              <RefreshCw className={loading ? 'mr-2 h-4 w-4 animate-spin' : 'mr-2 h-4 w-4'} />
              Recarregar
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {loading && workspaces.length === 0 ? (
              <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Carregando…
              </div>
            ) : workspaces.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Nenhum workspace.</p>
            ) : (
              <div className="divide-y divide-border/60 rounded-lg border border-border/70">
                {workspaces.map((w) => (
                  <div
                    key={w.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-3 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{w.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {w.owner_email ?? 'sem owner'} · {w.member_count} membro
                        {w.member_count === 1 ? '' : 's'}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={w.ai_enabled}
                      disabled={busyId === w.id}
                      onClick={() => void toggleAi(w)}
                      className={
                        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ' +
                        (w.ai_enabled
                          ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'border-border text-muted-foreground hover:bg-muted/60') +
                        (busyId === w.id ? ' opacity-60' : '')
                      }
                    >
                      {busyId === w.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <span
                          className={
                            'h-2 w-2 rounded-full ' +
                            (w.ai_enabled ? 'bg-emerald-500' : 'bg-muted-foreground/40')
                          }
                        />
                      )}
                      IA {w.ai_enabled ? 'ativa' : 'inativa'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function CreateCustomerCard({
  onCreated,
  setNotice,
  setError,
}: {
  onCreated: () => void
  setNotice: (s: string) => void
  setError: (s: string) => void
}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [workspaceName, setWorkspaceName] = useState('')
  const [aiEnabled, setAiEnabled] = useState(true)
  const [busy, setBusy] = useState(false)

  function generatePassword() {
    const buf = new Uint8Array(8)
    crypto.getRandomValues(buf)
    setPassword(
      Array.from(buf)
        .map((b) => b.toString(36).padStart(2, '0'))
        .join('')
        .slice(0, 12)
    )
  }

  async function submit() {
    if (!email.trim() || password.length < 6 || !workspaceName.trim()) {
      setError('Preencha email, senha (≥ 6) e nome do workspace.')
      return
    }
    setBusy(true)
    try {
      await callSuperAdmin({
        action: 'create_customer',
        email: email.trim(),
        password,
        workspace_name: workspaceName.trim(),
        ai_enabled: aiEnabled,
      })
      setNotice(`Cliente criado: ${email}`)
      setEmail('')
      setPassword('')
      setWorkspaceName('')
      onCreated()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao criar cliente.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="border-border bg-card/80">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <UserPlus className="h-4 w-4" /> Novo cliente
        </CardTitle>
        <CardDescription>
          Cria conta + workspace. Envie email e senha pro cliente por canal seguro.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="sa-email">Email</Label>
          <Input
            id="sa-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="cliente@exemplo.com"
            autoComplete="off"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sa-pass">Senha (≥ 6)</Label>
          <div className="flex gap-1.5">
            <Input
              id="sa-pass"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="senha inicial"
              autoComplete="off"
            />
            <Button type="button" variant="outline" size="sm" onClick={generatePassword}>
              Gerar
            </Button>
          </div>
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="sa-ws">Nome do workspace</Label>
          <Input
            id="sa-ws"
            value={workspaceName}
            onChange={(e) => setWorkspaceName(e.target.value)}
            placeholder="Clínica do João"
          />
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm sm:col-span-2">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-input accent-primary"
            checked={aiEnabled}
            onChange={(e) => setAiEnabled(e.target.checked)}
          />
          Já liberar IA paga
        </label>
        <div className="sm:col-span-2">
          <Button type="button" disabled={busy} onClick={() => void submit()}>
            {busy ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Criando…
              </>
            ) : (
              'Criar cliente'
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function GlobalAiSettingsCard({
  setNotice,
  setError,
}: {
  setNotice: (s: string) => void
  setError: (s: string) => void
}) {
  const [settings, setSettings] = useState<AiGlobalSettings | null>(null)
  const [draft, setDraft] = useState<AiGlobalSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    void (async () => {
      try {
        const r = await callSuperAdmin<{ settings: AiGlobalSettings }>({
          action: 'get_ai_global_settings',
        })
        setSettings(r.settings)
        setDraft(r.settings)
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Erro ao carregar config global.')
      } finally {
        setLoading(false)
      }
    })()
  }, [setError])

  const dirty =
    !!settings &&
    !!draft &&
    (settings.enabled !== draft.enabled ||
      settings.model !== draft.model ||
      Math.abs(settings.temperature - draft.temperature) > 0.0001 ||
      settings.behavior_rules !== draft.behavior_rules)

  async function persist() {
    if (!draft || !dirty) return
    setSaving(true)
    try {
      const r = await callSuperAdmin<{ settings: AiGlobalSettings }>({
        action: 'set_ai_global_settings',
        enabled: draft.enabled,
        model: draft.model.trim(),
        temperature: draft.temperature,
        behavior_rules: draft.behavior_rules,
      })
      setSettings(r.settings)
      setDraft(r.settings)
      setNotice('Config global da IA salva. Aplicada a todos os workspaces.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao salvar.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card className="border-border bg-card/80">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <Bot className="h-4 w-4" /> Config global da IA
        </CardTitle>
        <CardDescription>
          Estado, modelo e temperatura da assistente. Vale para TODOS os workspaces com IA
          ativa — clientes não veem nem editam.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading || !draft ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
          </div>
        ) : (
          <>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-input accent-primary"
                checked={draft.enabled}
                onChange={(e) =>
                  setDraft((d) => (d ? { ...d, enabled: e.target.checked } : d))
                }
              />
              Assistente ligada na plataforma (gate global)
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ga-model">Modelo</Label>
                <select
                  id="ga-model"
                  className="flex h-9 w-full rounded-md border border-input bg-background/60 px-3 py-1 text-sm text-foreground shadow-sm dark:bg-muted/25 dark:border-border/70"
                  value={draft.model}
                  onChange={(e) => setDraft((d) => (d ? { ...d, model: e.target.value } : d))}
                >
                  {[...new Set([...MODELS, draft.model].filter(Boolean))].map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ga-temp">Temperatura (0–1)</Label>
                <Input
                  id="ga-temp"
                  type="number"
                  min={0}
                  max={1}
                  step={0.05}
                  value={draft.temperature}
                  onChange={(e) => {
                    const v = Number(e.target.value)
                    setDraft((d) =>
                      d
                        ? {
                            ...d,
                            temperature: Number.isFinite(v)
                              ? Math.min(1, Math.max(0, v))
                              : d.temperature,
                          }
                        : d
                    )
                  }}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ga-rules">Regras de comportamento (prepend em todo prompt)</Label>
              <textarea
                id="ga-rules"
                className={TEXTAREA_CLS}
                rows={8}
                value={draft.behavior_rules}
                placeholder="Regras invioláveis aplicadas a todos os clientes…"
                onChange={(e) =>
                  setDraft((d) => (d ? { ...d, behavior_rules: e.target.value } : d))
                }
              />
              <p className="text-xs text-muted-foreground">
                Texto colado antes do prompt do cliente. Use pra blindar contra diagnóstico,
                pedidos de dados sensíveis, formato/idioma. Cliente nunca vê nem edita.
              </p>
            </div>
            <div className="flex justify-end">
              <Button type="button" disabled={!dirty || saving} onClick={() => void persist()}>
                {saving ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Salvando…
                  </>
                ) : (
                  <>
                    <Save className="mr-2 h-4 w-4" /> Salvar
                  </>
                )}
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
