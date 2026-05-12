import { format, parseISO } from 'date-fns'
import { motion } from 'framer-motion'
import {
  Heart,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useClients } from '@/hooks/use-clients'
import { useActiveWorkspace } from '@/hooks/use-workspaces'
import { cn } from '@/lib/utils'
import { ClientModal } from '@/components/clients/client-modal'
import type { Client } from '@/types/client'

const STATUS_CONFIG = {
  lead: { label: 'Lead', color: 'text-amber-400 bg-amber-500/10 border-amber-500/30' },
  ativo: { label: 'Ativo', color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30' },
  inativo: { label: 'Inativo', color: 'text-slate-400 bg-slate-500/10 border-slate-500/30' },
  perdido: { label: 'Perdido', color: 'text-rose-400 bg-rose-500/10 border-rose-500/30' },
} as const

const STATUS_FILTERS = [
  { value: 'all', label: 'Todos' },
  { value: 'lead', label: 'Leads' },
  { value: 'ativo', label: 'Ativos' },
  { value: 'inativo', label: 'Inativos' },
  { value: 'perdido', label: 'Perdidos' },
]

export function ClientsPage() {
  const workspace = useActiveWorkspace()
  const workspaceId = workspace?.id
  const {
    data,
    loading,
    error,
    notice,
    operationError,
    query,
    setQuery,
    statusFilter,
    setStatusFilter,
    filtered,
    create,
    update,
    remove,
  } = useClients(workspaceId)

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Client | null>(null)

  const kpis = useMemo(() => [
    { label: 'Total', value: data?.clients.length ?? 0, icon: Users, accent: 'text-blue-400' },
    { label: 'Leads', value: data?.totalLeads ?? 0, icon: UserPlus, accent: 'text-amber-400' },
    { label: 'Ativos', value: data?.totalAtivos ?? 0, icon: UserCheck, accent: 'text-emerald-400' },
    { label: 'Perdidos', value: data?.totalPerdidos ?? 0, icon: UserMinus, accent: 'text-rose-400' },
  ], [data])

  const topSpenders = useMemo(() => {
    const clients = data?.clients ?? []
    return [...clients].sort((a, b) => b.total_spent - a.total_spent).slice(0, 5)
  }, [data?.clients])

  if (!workspaceId) {
    return <div className="p-6 text-sm text-muted-foreground">Selecione um workspace para acessar Gestão de Clientes.</div>
  }

  return (
    <div className="min-h-full bg-background p-4 text-foreground md:p-6 lg:p-8">
      <div className="mx-auto max-w-[1400px] space-y-5">
        <header className="rounded-2xl border border-border bg-card/80 p-4 shadow-sm backdrop-blur-sm md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.25em] text-muted-foreground">CRM</p>
              <h1 className="mt-1 text-3xl font-semibold text-foreground">Gestão de Clientes</h1>
              <p className="text-sm text-muted-foreground">
                Todos os leads e pacientes da sua clínica em um só lugar.
              </p>
            </div>
            <Button
              className="bg-primary text-primary-foreground hover:bg-primary/90"
              onClick={() => { setEditing(null); setModalOpen(true) }}
            >
              <Plus className="mr-2 h-4 w-4" />
              Novo Cliente
            </Button>
          </div>
        </header>

        {notice && (
          <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-800 dark:text-emerald-300">
            {notice}
          </div>
        )}
        {operationError && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
            {operationError}
          </div>
        )}
        {error && (
          <div className="rounded-lg border border-destructive/35 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        )}

        {/* KPIs */}
        <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {kpis.map((kpi) => (
            <motion.div key={kpi.label} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
              <Card className="border-border bg-card/80">
                <CardContent className="flex items-center gap-4 p-4">
                  <div className={cn('rounded-xl bg-muted/40 p-2.5', kpi.accent)}>
                    <kpi.icon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">{kpi.label}</p>
                    <p className="text-2xl font-semibold text-foreground">{kpi.value}</p>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </section>

        {/* Top Clientes */}
        {topSpenders.length > 0 && (
          <Card className="border-border bg-card/80">
            <CardContent className="p-4">
              <div className="mb-3 flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-emerald-400" />
                <span className="text-sm font-medium text-foreground">Top Clientes por Faturamento</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {topSpenders.map((c, i) => (
                  <div key={c.id} className="flex items-center gap-2 rounded-lg border border-border bg-muted/30 px-3 py-1.5 text-sm">
                    <span className="font-semibold text-primary">{i + 1}.</span>
                    <span className="text-foreground">{c.full_name}</span>
                    <span className="text-muted-foreground">R$ {c.total_spent.toLocaleString('pt-BR')}</span>
                    <span className="text-xs text-muted-foreground">({c.total_visits} visitas)</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Filtros */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative max-w-md flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por nome, telefone, email ou médico..."
              className="pl-8"
            />
          </div>
          <div className="flex gap-1.5">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setStatusFilter(f.value)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-sm transition',
                  statusFilter === f.value
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground'
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Lista */}
        <div className="space-y-2">
          {loading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-20 animate-pulse rounded-xl bg-muted/40" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center rounded-2xl border border-dashed border-border bg-muted/15 p-12 text-center">
              <Heart className="h-10 w-10 text-muted-foreground" />
              <p className="mt-3 text-sm text-muted-foreground">
                {query || statusFilter !== 'all'
                  ? 'Nenhum cliente encontrado com esses filtros.'
                  : 'Nenhum cliente cadastrado. Clique em "Novo Cliente" ou agende uma consulta — o lead será criado automaticamente.'}
              </p>
            </div>
          ) : (
            filtered.map((client) => (
              <motion.div
                key={client.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-xl border border-border bg-card/80 p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-foreground">{client.full_name}</h3>
                      <span className={cn(
                        'rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase',
                        STATUS_CONFIG[client.status].color
                      )}>
                        {STATUS_CONFIG[client.status].label}
                      </span>
                      {client.tags.map((tag) => (
                        <span key={tag} className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] text-primary">
                          {tag}
                        </span>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      {client.phone && (
                        <span className="flex items-center gap-1"><Phone className="h-3 w-3" />{client.phone}</span>
                      )}
                      {client.email && (
                        <span className="flex items-center gap-1"><Mail className="h-3 w-3" />{client.email}</span>
                      )}
                      {client.city && (
                        <span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{client.city}{client.state ? `, ${client.state}` : ''}</span>
                      )}
                      {client.preferred_doctor && (
                        <span>Médico: {client.preferred_doctor}</span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-x-4 text-xs text-muted-foreground">
                      <span>{client.total_visits} visita{client.total_visits !== 1 ? 's' : ''}</span>
                      <span>R$ {client.total_spent.toLocaleString('pt-BR')} total</span>
                      {client.last_visit_at && (
                        <span>Última visita: {format(parseISO(client.last_visit_at), 'dd/MM/yyyy')}</span>
                      )}
                      <span>Origem: {client.source}</span>
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-muted-foreground"
                      onClick={() => { setEditing(client); setModalOpen(true) }}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-destructive hover:bg-destructive/10"
                      onClick={() => {
                        if (!window.confirm(`Excluir ${client.full_name}?`)) return
                        void remove(client.id)
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </motion.div>
            ))
          )}
        </div>

        <p className="text-center text-xs text-muted-foreground">
          {filtered.length} de {data?.clients.length ?? 0} clientes
        </p>
      </div>

      <ClientModal
        open={modalOpen}
        client={editing}
        onClose={() => { setModalOpen(false); setEditing(null) }}
        onSubmit={async (payload) => {
          if (editing) {
            await update(editing.id, payload)
          } else {
            await create({ workspace_id: workspaceId, ...payload } as Omit<Client, 'id' | 'created_at' | 'updated_at'>)
          }
        }}
      />
    </div>
  )
}
