import { Calendar, CheckCircle2, Loader2, RefreshCw, Unlink } from 'lucide-react'
import { useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { useCalendarIntegration } from '@/hooks/use-calendar-integration'
import { useActiveWorkspace } from '@/hooks/use-workspaces'
import { syncFromGoogle, type SyncReport } from '@/lib/calendar-sync'
import { listGoogleCalendarList, type GoogleCalendarListEntry } from '@/lib/google-calendar'

export function GoogleCalendarCard() {
  const workspace = useActiveWorkspace()
  const { integration, loading, connectGoogle, disconnect, setCalendarId } =
    useCalendarIntegration()

  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [lastReport, setLastReport] = useState<SyncReport | null>(null)
  const [calendars, setCalendars] = useState<GoogleCalendarListEntry[]>([])
  const [calendarsLoading, setCalendarsLoading] = useState(false)

  useEffect(() => {
    if (!integration?.access_token) {
      setCalendars([])
      return
    }
    setCalendarsLoading(true)
    void listGoogleCalendarList(integration.access_token).then((res) => {
      setCalendarsLoading(false)
      if (res.ok) setCalendars(res.data)
    })
  }, [integration?.access_token])

  async function handleConnect() {
    setBusy(true)
    setErr(null)
    setMsg(null)
    const result = await connectGoogle()
    setBusy(false)
    if (!result.ok) {
      setErr(result.error ?? 'Falha ao conectar.')
    }
  }

  async function handleDisconnect() {
    if (!window.confirm('Desvincular sua conta Google Calendar deste workspace?')) return
    await disconnect()
    setMsg('Conta desvinculada.')
  }

  async function handleSync() {
    if (!workspace || !integration) return
    setBusy(true)
    setErr(null)
    setMsg(null)
    setLastReport(null)
    const report = await syncFromGoogle({
      workspaceId: workspace.id,
      accessToken: integration.access_token,
      calendarId: integration.google_calendar_id,
    })
    setBusy(false)
    setLastReport(report)
    if (report.errors.length > 0) {
      setErr(report.errors[0])
    } else {
      setMsg(
        `Sincronizado: ${report.created} novos · ${report.pushed} enviados · ${report.removed} removidos.`
      )
    }
  }

  const connected = !!integration

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Calendar className="h-4 w-4" />
          <span>Integração Google Calendar</span>
          {connected && (
            <span className="flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-medium text-green-700 dark:bg-green-900/30 dark:text-green-400">
              <CheckCircle2 className="h-2.5 w-2.5" />
              Conectado
            </span>
          )}
        </CardTitle>
        <CardDescription>
          Sincronize a agenda médica com o seu Google Calendar nos dois sentidos.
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
        ) : connected ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="text-sm font-medium">Conta Google</p>
              <p className="font-mono text-xs text-muted-foreground">
                {integration?.email ?? '(e-mail não informado)'}
              </p>
              <div className="flex items-center gap-2 pt-1">
                <label className="text-xs text-muted-foreground">Calendário:</label>
                {calendarsLoading ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : calendars.length > 0 ? (
                  <select
                    className="rounded border border-border bg-background px-2 py-1 text-xs"
                    value={integration?.google_calendar_id ?? 'primary'}
                    onChange={async (e) => {
                      const r = await setCalendarId(e.target.value)
                      if (!r.ok) setErr(r.error ?? 'Falha ao trocar calendário.')
                      else setMsg('Calendário atualizado.')
                    }}
                  >
                    {calendars.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.summary}
                        {c.primary ? ' (principal)' : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="font-mono text-xs">{integration?.google_calendar_id}</span>
                )}
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                variant="default"
                size="sm"
                onClick={() => void handleSync()}
                disabled={busy}
              >
                {busy ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                )}
                Sincronizar agora
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleDisconnect()}
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              >
                <Unlink className="mr-1.5 h-3.5 w-3.5" />
                Desvincular
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              Nenhuma conta Google vinculada. Ao conectar, você autoriza o Dashmed a
              ler e escrever eventos no seu Google Calendar.
            </p>
            <Button onClick={() => void handleConnect()} disabled={busy}>
              {busy ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <Calendar className="mr-1.5 h-4 w-4" />
              )}
              Conectar Google Calendar
            </Button>
          </div>
        )}

        {lastReport && (
          <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs">
            <p className="font-medium">Último relatório de sincronização</p>
            <ul className="mt-1 space-y-0.5 text-muted-foreground">
              <li>{lastReport.pulled} eventos lidos do Google</li>
              <li>{lastReport.created} novos importados localmente</li>
              <li>{lastReport.pushed} agendamentos locais enviados ao Google</li>
              <li>{lastReport.removed} cancelados removidos localmente</li>
              {lastReport.errors.length > 0 && (
                <li className="text-destructive">
                  {lastReport.errors.length} erro(s) — primeiro: {lastReport.errors[0]}
                </li>
              )}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
