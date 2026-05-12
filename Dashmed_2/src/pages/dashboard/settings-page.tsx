import { useEffect, useRef, useState } from 'react'
import {
  ImagePlus,
  Loader2,
  Link2,
  RefreshCw,
  Save,
  Trash2,
  Unlink,
  Webhook,
  Wifi,
  WifiOff,
} from 'lucide-react'
import * as QRCode from 'qrcode'
import { useWhatsAppInstance } from '@/hooks/use-whatsapp-instance'
import { GoogleCalendarCard } from '@/components/settings/google-calendar-card'

import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/hooks/use-auth'
import {
  useActiveWorkspace,
  useActiveWorkspaceSettings,
} from '@/hooks/use-workspaces'
import { supabase } from '@/lib/supabase'
import { loadWhatsAppChatsSynced } from '@/lib/whatsapp-chats-sync'
import { configureEvolutionWebhook, fetchInstanceConnectQr } from '@/lib/evolution-api'
import {
  WORKSPACE_LOGOS_BUCKET,
  extensionForImageMime,
  storageObjectPathFromPublicLogoUrl,
} from '@/lib/workspace-logo-storage'
import { normalizeHexColor } from '@/lib/workspace-brand-colors'
import { cn } from '@/lib/utils'
import { useWorkspaceStore, type WorkspaceWithRole } from '@/stores/workspace-store'
import { useWhatsAppChatsSyncStore } from '@/stores/whatsapp-chats-sync-store'
import type { ThemeMode, WorkspaceSettings } from '@/types/database'

const THEME_OPTIONS: { value: ThemeMode; label: string }[] = [
  { value: 'system', label: 'Seguir o sistema' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
]

function coerceQrDataUrl(base64: string): string {
  const trimmed = base64.trim()
  if (trimmed.startsWith('data:')) return trimmed
  return `data:image/png;base64,${trimmed}`
}

interface WorkspaceBrandingFormProps {
  workspace: WorkspaceWithRole
  settings: WorkspaceSettings
  canEdit: boolean
  patchWorkspaceSettings: (
    workspaceId: string,
    patch: Partial<WorkspaceSettings>
  ) => void
}

function WorkspaceBrandingForm({
  workspace,
  settings,
  canEdit,
  patchWorkspaceSettings,
}: WorkspaceBrandingFormProps) {
  const fileRef = useRef<HTMLInputElement>(null)

  const [brandName, setBrandName] = useState(
    () => settings.brand_name?.trim() ?? ''
  )
  const [primaryColor, setPrimaryColor] = useState(
    () => normalizeHexColor(settings.primary_color) ?? '#0c9762'
  )
  const [themeMode, setThemeMode] = useState<ThemeMode>(
    () => settings.theme_mode
  )
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function persistPatch(
    patch: Partial<Omit<WorkspaceSettings, 'workspace_id'>>
  ) {
    setSaving(true)
    setError(null)
    setMessage(null)

    const { data, error: upErr } = await supabase
      .from('workspace_settings')
      .update(patch)
      .eq('workspace_id', workspace.id)
      .select()
      .single()

    setSaving(false)

    if (upErr || !data) {
      setError(upErr?.message ?? 'Não foi possível salvar.')
      return
    }

    patchWorkspaceSettings(workspace.id, data)
    setMessage('Alterações salvas.')
  }

  function handleSaveBranding(e: React.FormEvent) {
    e.preventDefault()
    const hex = normalizeHexColor(primaryColor)
    if (!hex) {
      setError('Cor primária inválida. Use um hex como #0c9762.')
      return
    }
    void persistPatch({
      brand_name: brandName.trim() ? brandName.trim() : null,
      primary_color: hex,
      theme_mode: themeMode,
    })
  }

  async function handleLogoFile(file: File) {
    const ext = extensionForImageMime(file.type)
    if (!ext) {
      setError('Formato não suportado. Use PNG, JPEG, WebP ou SVG.')
      return
    }

    setUploading(true)
    setError(null)
    setMessage(null)

    const path = `${workspace.id}/logo.${ext}`
    const { error: uploadError } = await supabase.storage
      .from(WORKSPACE_LOGOS_BUCKET)
      .upload(path, file, {
        upsert: true,
        contentType: file.type,
      })

    if (uploadError) {
      setUploading(false)
      setError(uploadError.message)
      return
    }

    const { data: pub } = supabase.storage
      .from(WORKSPACE_LOGOS_BUCKET)
      .getPublicUrl(path)
    const publicUrl = pub.publicUrl

    const { data, error: upErr } = await supabase
      .from('workspace_settings')
      .update({ logo_url: publicUrl })
      .eq('workspace_id', workspace.id)
      .select()
      .single()

    setUploading(false)

    if (upErr || !data) {
      setError(upErr?.message ?? 'Upload ok, mas falhou ao atualizar o registro.')
      return
    }

    patchWorkspaceSettings(workspace.id, data)
    setMessage('Logo atualizado.')
    if (fileRef.current) fileRef.current.value = ''
  }

  async function handleRemoveLogo() {
    if (!settings.logo_url) return
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
    const objectPath = storageObjectPathFromPublicLogoUrl(
      settings.logo_url,
      supabaseUrl
    )

    setUploading(true)
    setError(null)
    setMessage(null)

    if (objectPath) {
      await supabase.storage.from(WORKSPACE_LOGOS_BUCKET).remove([objectPath])
    }

    const { data, error: upErr } = await supabase
      .from('workspace_settings')
      .update({ logo_url: null })
      .eq('workspace_id', workspace.id)
      .select()
      .single()

    setUploading(false)

    if (upErr || !data) {
      setError(upErr?.message ?? 'Não foi possível remover o logo.')
      return
    }

    patchWorkspaceSettings(workspace.id, data)
    setMessage('Logo removido.')
  }

  return (
    <>
      {message && (
        <div className="rounded-lg border border-primary/30 bg-primary/5 px-4 py-2 text-sm text-foreground">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-2 text-sm text-destructive">
          {error}
        </div>
      )}

      <form onSubmit={handleSaveBranding}>
        <Card>
          <CardHeader>
            <CardTitle>Marca e apresentação</CardTitle>
            <CardDescription>
              Nome público (pode ser diferente do nome interno do workspace),
              cor de destaque e modo claro ou escuro.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="brand-name">Nome público / marca</Label>
              <Input
                id="brand-name"
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                placeholder={workspace.name}
                disabled={!canEdit || saving}
                maxLength={80}
              />
              <p className="text-xs text-muted-foreground">
                Nome interno do workspace:{' '}
                <span className="font-medium text-foreground">{workspace.name}</span>
              </p>
            </div>

            <div className="flex flex-wrap items-end gap-4">
              <div className="space-y-2">
                <Label htmlFor="primary">Cor primária</Label>
                <div className="flex gap-2">
                  <input
                    id="primary"
                    type="color"
                    value={normalizeHexColor(primaryColor) ?? '#0c9762'}
                    disabled={!canEdit || saving}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="h-9 w-12 cursor-pointer rounded border border-input bg-background p-0 disabled:opacity-50"
                    aria-label="Seletor de cor primária"
                  />
                  <Input
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    disabled={!canEdit || saving}
                    className="w-36 font-mono text-sm"
                    autoComplete="off"
                  />
                </div>
              </div>

              <div className="min-w-[12rem] flex-1 space-y-2">
                <Label htmlFor="theme-mode">Tema</Label>
                <select
                  id="theme-mode"
                  value={themeMode}
                  disabled={!canEdit || saving}
                  onChange={(e) =>
                    setThemeMode(e.target.value as ThemeMode)
                  }
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {THEME_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Logo</Label>
              <p className="text-xs text-muted-foreground">
                Após o upload, o logo aparece no menu lateral, seletor de workspace e cabeçalho. A
                tela de login continua exibindo sempre a marca registrada Dashmed.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                {settings.logo_url ? (
                  <img
                    src={settings.logo_url}
                    alt=""
                    className="h-14 w-14 rounded-lg border object-cover"
                  />
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-lg border border-dashed text-muted-foreground">
                    <ImagePlus className="h-6 w-6" />
                  </div>
                )}
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  className="hidden"
                  disabled={!canEdit || uploading}
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) void handleLogoFile(f)
                  }}
                />
                <Button
                  type="button"
                  variant="secondary"
                  disabled={!canEdit || uploading}
                  onClick={() => fileRef.current?.click()}
                >
                  {uploading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ImagePlus className="h-4 w-4" />
                  )}
                  Enviar imagem
                </Button>
                {settings.logo_url && (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={!canEdit || uploading}
                    onClick={() => void handleRemoveLogo()}
                    className="text-destructive hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                    Remover
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                PNG, JPG, WebP ou SVG — até 5&nbsp;MB. URL pública adequada para
                exibir no menu e materiais externos.
              </p>
            </div>
          </CardContent>
          <CardFooter className="justify-end border-t bg-muted/30">
            <Button type="submit" disabled={!canEdit || saving}>
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Salvar alterações
            </Button>
          </CardFooter>
        </Card>
      </form>
    </>
  )
}

// ─── WhatsApp Integration ─────────────────────────────────────────────────────

function WhatsAppIntegrationCard({
  canEdit,
  workspaceId,
}: {
  canEdit: boolean
  workspaceId: string
}) {
  const { row, status, loading, saveInstance, removeInstance } = useWhatsAppInstance()

  const syncWorkspaceId = useWhatsAppChatsSyncStore((s) => s.workspaceId)
  const syncPhase = useWhatsAppChatsSyncStore((s) => s.phase)
  const syncProgress = useWhatsAppChatsSyncStore((s) => s.progress)
  const syncDetail = useWhatsAppChatsSyncStore((s) => s.detail)
  const syncChatCount = useWhatsAppChatsSyncStore((s) => s.chatsCount)
  const syncErr = useWhatsAppChatsSyncStore((s) => s.error)
  const resetSyncUi = useWhatsAppChatsSyncStore((s) => s.reset)

  const showSyncBanner =
    syncWorkspaceId === workspaceId && syncPhase !== 'idle'

  const [instanceInput, setInstanceInput] = useState('')
  const [saving, setSaving] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const connected = status?.connectionStatus === 'open'

  const [qrUrl, setQrUrl] = useState<string | null>(null)
  const [pairingCode, setPairingCode] = useState<string | null>(null)
  const [qrLoading, setQrLoading] = useState(false)
  const [qrError, setQrError] = useState<string | null>(null)

  const [webhookSaving, setWebhookSaving] = useState(false)

  async function handleConfigureWebhook() {
    if (!row?.instance_name) return
    const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? ''
    const token = (import.meta.env.VITE_EVOLUTION_WEBHOOK_TOKEN as string | undefined)?.trim() ?? ''
    if (!supabaseUrl) {
      setErr('VITE_SUPABASE_URL não está definido no .env.')
      return
    }
    if (!token) {
      setErr('VITE_EVOLUTION_WEBHOOK_TOKEN não está definido no .env.')
      return
    }
    setWebhookSaving(true)
    setMsg(null)
    setErr(null)
    try {
      const url = `${supabaseUrl.replace(/\/$/, '')}/functions/v1/evolution-webhook`
      await configureEvolutionWebhook(row.instance_name, url, token)
      setMsg('Webhook configurado. Mensagens serão recebidas em tempo real.')
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Falha ao configurar webhook.')
    } finally {
      setWebhookSaving(false)
    }
  }

  async function generateQr(force = false) {
    if (!row?.instance_name) return
    if (connected && !force) return

    setQrLoading(true)
    setQrError(null)
    setPairingCode(null)

    try {
      const res = await fetchInstanceConnectQr(row.instance_name)
      const base64 = typeof res.base64 === 'string' ? res.base64 : ''
      const code = typeof res.code === 'string' ? res.code : ''
      const pairing = typeof res.pairingCode === 'string' ? res.pairingCode : ''

      if (pairing.trim()) {
        setPairingCode(pairing.trim())
        setQrUrl(null)
        return
      }

      if (base64.trim()) {
        setQrUrl(coerceQrDataUrl(base64))
        return
      }

      if (code.trim()) {
        const url = await QRCode.toDataURL(code.trim(), {
          margin: 1,
          width: 280,
          errorCorrectionLevel: 'M',
        })
        setQrUrl(url)
        return
      }

      setQrUrl(null)
      setQrError('A Evolution API não retornou QR code. Tente novamente.')
    } catch (e) {
      setQrUrl(null)
      setQrError(e instanceof Error ? e.message : 'Falha ao gerar QR code.')
    } finally {
      setQrLoading(false)
    }
  }

  // Ao vincular a instância, já tenta gerar QR se estiver offline.
  useEffect(() => {
    if (!row?.instance_name) {
      setQrUrl(null)
      setPairingCode(null)
      setQrError(null)
      return
    }
    if (!connected) void generateQr(true)
    else {
      setQrUrl(null)
      setPairingCode(null)
      setQrError(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row?.instance_name, connected])

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (!instanceInput.trim()) return
    setSaving(true)
    setMsg(null)
    setErr(null)
    const trimmed = instanceInput.trim()
    const ok = await saveInstance(instanceInput)
    setSaving(false)
    if (ok) {
      setMsg('Instância vinculada com sucesso.')
      setInstanceInput('')
      void loadWhatsAppChatsSynced(workspaceId, trimmed)
      void generateQr(true)
    } else {
      setErr('Não foi possível salvar. Verifique o nome da instância.')
    }
  }

  async function handleRemove() {
    setRemoving(true)
    setMsg(null)
    setErr(null)
    await removeInstance()
    setRemoving(false)
    setMsg('Instância desvinculada.')
    setQrUrl(null)
    setPairingCode(null)
    setQrError(null)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <span>Integração WhatsApp</span>
          {!loading && row && (
            <span
              className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                connected
                  ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                  : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
              }`}
            >
              {connected ? <Wifi className="h-2.5 w-2.5" /> : <WifiOff className="h-2.5 w-2.5" />}
              {connected ? 'Conectado' : 'Offline'}
            </span>
          )}
        </CardTitle>
        <CardDescription>
          Vincule uma instância da Evolution API a este workspace para ativar o módulo de conversas.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {msg && (
          <div className="rounded-lg border border-primary/30 bg-primary/5 px-4 py-2 text-sm">
            {msg}
          </div>
        )}
        {err && (
          <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-2 text-sm text-destructive">
            {err}
          </div>
        )}

        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Verificando…
          </div>
        ) : row ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <p className="text-sm font-medium">Instância ativa</p>
              <p className="font-mono text-sm text-muted-foreground">{row.instance_name}</p>
              {status?.ownerJid && (
                <p className="text-xs text-muted-foreground">
                  Número: +{status.ownerJid.replace('@s.whatsapp.net', '')}
                </p>
              )}
            </div>
            {canEdit && (
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={webhookSaving}
                  onClick={() => void handleConfigureWebhook()}
                  className="gap-1.5"
                >
                  {webhookSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Webhook className="h-3.5 w-3.5" />}
                  Configurar webhook
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={removing}
                  onClick={() => void handleRemove()}
                  className="gap-1.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                  {removing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Unlink className="h-3.5 w-3.5" />}
                  Desvincular
                </Button>
              </div>
            )}
          </div>
        ) : (
          canEdit && (
            <form onSubmit={(e) => void handleSave(e)} className="flex gap-2">
              <Input
                placeholder="Nome da instância (ex: imperius-dashmed)"
                value={instanceInput}
                onChange={(e) => setInstanceInput(e.target.value)}
                disabled={saving}
                className="flex-1"
              />
              <Button type="submit" disabled={saving || !instanceInput.trim()}>
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Link2 className="h-4 w-4" />
                )}
                Vincular
              </Button>
            </form>
          )
        )}

        {!canEdit && !row && (
          <p className="text-sm text-muted-foreground">Nenhuma instância vinculada.</p>
        )}

        {showSyncBanner && (
          <div className="space-y-2 rounded-lg border border-primary/25 bg-primary/5 p-3">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-medium text-foreground">
                {syncPhase === 'syncing' && 'Carregando conversas e pré-visualizações'}
                {syncPhase === 'done' && 'Sincronização concluída'}
                {syncPhase === 'error' && 'Falha ao carregar conversas'}
              </p>
              {syncPhase === 'error' && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 shrink-0 text-xs"
                  onClick={() => resetSyncUi()}
                >
                  Fechar
                </Button>
              )}
            </div>
            {syncPhase !== 'error' && (
              <p className="text-xs text-muted-foreground">{syncDetail}</p>
            )}
            {syncPhase === 'error' && syncErr && (
              <p className="text-xs text-destructive">{syncErr}</p>
            )}
            {syncPhase !== 'error' && (
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={cn(
                    'h-full rounded-full bg-primary transition-[width] duration-300 ease-out',
                    syncPhase === 'syncing' && 'opacity-90'
                  )}
                  style={{ width: `${syncProgress}%` }}
                />
              </div>
            )}
            {syncPhase === 'done' && syncChatCount > 0 && (
              <p className="text-[11px] text-muted-foreground">
                Pode abrir Conversas no menu — a lista já está disponível.
              </p>
            )}
          </div>
        )}

        {/* QR code para conexão WhatsApp (quando instância existe e está offline) */}
        {!loading && row && !connected && (
          <div className="rounded-xl border border-border bg-muted/30 p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1">
                <p className="text-sm font-medium">Conectar via QR code</p>
                <p className="text-xs text-muted-foreground">
                  No celular: WhatsApp → Configurações → Aparelhos conectados → Conectar.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={qrLoading}
                onClick={() => void generateQr(true)}
                className="gap-1.5"
              >
                {qrLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                Atualizar QR
              </Button>
            </div>

            {qrError && (
              <div className="mt-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {qrError}
              </div>
            )}

            {pairingCode && (
              <div className="mt-2 space-y-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2">
                <p className="text-xs font-medium text-amber-900 dark:text-amber-100">
                  Código de pareamento
                </p>
                <p className="font-mono text-sm text-amber-950 dark:text-amber-50">{pairingCode}</p>
              </div>
            )}

            <div className="mt-3 flex items-center justify-center">
              {qrUrl ? (
                <img
                  src={qrUrl}
                  alt="QR code para conectar WhatsApp"
                  className="h-[280px] w-[280px] rounded-xl bg-white p-2"
                />
              ) : (
                <div className="flex h-[280px] w-[280px] items-center justify-center rounded-xl border border-dashed text-xs text-muted-foreground">
                  {qrLoading ? 'Gerando QR…' : 'Clique em “Atualizar QR” para gerar.'}
                </div>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

// ─── SettingsPage ─────────────────────────────────────────────────────────────

export function SettingsPage() {
  const { user } = useAuth()
  const workspace = useActiveWorkspace()
  const settings = useActiveWorkspaceSettings()
  const patchWorkspaceSettings = useWorkspaceStore(
    (s) => s.patchWorkspaceSettings
  )

  const canEdit = workspace?.role === 'owner' || workspace?.role === 'admin'

  if (!user || !workspace || !settings) {
    return (
      <div className="flex items-center justify-center p-8">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-4 pb-10 sm:p-6 lg:p-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Configurações</h1>
        <p className="text-sm text-muted-foreground">
          Identidade visual e integrações deste workspace.
        </p>
      </div>

      {!canEdit && (
        <div className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          Apenas donos e administradores alteram configurações. Você pode apenas
          visualizar.
        </div>
      )}

      <WorkspaceBrandingForm
        key={`${workspace.id}-${settings.updated_at}`}
        workspace={workspace}
        settings={settings}
        canEdit={canEdit}
        patchWorkspaceSettings={patchWorkspaceSettings}
      />

      <WhatsAppIntegrationCard canEdit={canEdit} workspaceId={workspace.id} />

      <GoogleCalendarCard />
    </div>
  )
}
