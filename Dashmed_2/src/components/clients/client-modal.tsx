import { X } from 'lucide-react'
import { useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { Client, ClientSource, ClientStatus } from '@/types/client'

const SOURCE_OPTIONS: { value: ClientSource; label: string }[] = [
  { value: 'agenda', label: 'Agenda' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'indicacao', label: 'Indicação' },
  { value: 'site', label: 'Site' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'outro', label: 'Outro' },
]

const STATUS_OPTIONS: { value: ClientStatus; label: string }[] = [
  { value: 'lead', label: 'Lead' },
  { value: 'ativo', label: 'Ativo' },
  { value: 'inativo', label: 'Inativo' },
  { value: 'perdido', label: 'Perdido' },
]

type FormState = {
  full_name: string
  phone: string
  email: string
  cpf: string
  birth_date: string
  gender: string
  address: string
  city: string
  state: string
  zip_code: string
  source: ClientSource
  status: ClientStatus
  tags: string
  notes: string
  preferred_doctor: string
}

function emptyForm(): FormState {
  return {
    full_name: '',
    phone: '',
    email: '',
    cpf: '',
    birth_date: '',
    gender: '',
    address: '',
    city: '',
    state: '',
    zip_code: '',
    source: 'agenda',
    status: 'lead',
    tags: '',
    notes: '',
    preferred_doctor: '',
  }
}

function fromClient(c: Client): FormState {
  return {
    full_name: c.full_name,
    phone: c.phone ?? '',
    email: c.email ?? '',
    cpf: c.cpf ?? '',
    birth_date: c.birth_date ?? '',
    gender: c.gender ?? '',
    address: c.address ?? '',
    city: c.city ?? '',
    state: c.state ?? '',
    zip_code: c.zip_code ?? '',
    source: c.source,
    status: c.status,
    tags: c.tags.join(', '),
    notes: c.notes ?? '',
    preferred_doctor: c.preferred_doctor ?? '',
  }
}

export function ClientModal({
  open,
  client,
  onClose,
  onSubmit,
}: {
  open: boolean
  client: Client | null
  onClose: () => void
  onSubmit: (data: Partial<Client>) => Promise<void>
}) {
  const [form, setForm] = useState<FormState>(emptyForm)
  const [busy, setBusy] = useState(false)
  const isEdit = Boolean(client)

  useEffect(() => {
    if (open) setForm(client ? fromClient(client) : emptyForm())
  }, [open, client])

  if (!open) return null

  const set = (key: keyof FormState, value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }))

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.full_name.trim()) return
    setBusy(true)
    try {
      await onSubmit({
        full_name: form.full_name.trim(),
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        cpf: form.cpf.trim() || null,
        birth_date: form.birth_date || null,
        gender: (form.gender as 'M' | 'F' | 'outro') || null,
        address: form.address.trim() || null,
        city: form.city.trim() || null,
        state: form.state.trim() || null,
        zip_code: form.zip_code.trim() || null,
        source: form.source,
        status: form.status,
        tags: form.tags ? form.tags.split(',').map((t) => t.trim()).filter(Boolean) : [],
        notes: form.notes.trim() || null,
        preferred_doctor: form.preferred_doctor.trim() || null,
      })
      onClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm md:p-6">
      <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-[#0a0a0c] shadow-2xl ring-1 ring-white/[0.04]">
        <header className="flex items-center justify-between border-b border-slate-800/90 px-5 py-4">
          <h3 className="text-lg font-semibold text-white">
            {isEdit ? 'Editar Cliente' : 'Novo Cliente'}
          </h3>
          <button
            type="button"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            onClick={onClose}
            disabled={busy}
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="max-h-[70vh] overflow-y-auto px-5 py-4 space-y-3">
          <div>
            <Label className="text-xs text-slate-400">Nome completo *</Label>
            <Input value={form.full_name} onChange={(e) => set('full_name', e.target.value)} required />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-slate-400">Telefone</Label>
              <Input value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="(11) 99999-9999" />
            </div>
            <div>
              <Label className="text-xs text-slate-400">Email</Label>
              <Input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-slate-400">CPF</Label>
              <Input value={form.cpf} onChange={(e) => set('cpf', e.target.value)} placeholder="000.000.000-00" />
            </div>
            <div>
              <Label className="text-xs text-slate-400">Data de nascimento</Label>
              <Input type="date" value={form.birth_date} onChange={(e) => set('birth_date', e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label className="text-xs text-slate-400">Gênero</Label>
              <select
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                value={form.gender}
                onChange={(e) => set('gender', e.target.value)}
              >
                <option value="">—</option>
                <option value="M">Masculino</option>
                <option value="F">Feminino</option>
                <option value="outro">Outro</option>
              </select>
            </div>
            <div>
              <Label className="text-xs text-slate-400">Status</Label>
              <select
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                value={form.status}
                onChange={(e) => set('status', e.target.value)}
              >
                {STATUS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
            <div>
              <Label className="text-xs text-slate-400">Origem</Label>
              <select
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                value={form.source}
                onChange={(e) => set('source', e.target.value)}
              >
                {SOURCE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <Label className="text-xs text-slate-400">Endereço</Label>
            <Input value={form.address} onChange={(e) => set('address', e.target.value)} />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label className="text-xs text-slate-400">Cidade</Label>
              <Input value={form.city} onChange={(e) => set('city', e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-slate-400">Estado</Label>
              <Input value={form.state} onChange={(e) => set('state', e.target.value)} maxLength={2} placeholder="SP" />
            </div>
            <div>
              <Label className="text-xs text-slate-400">CEP</Label>
              <Input value={form.zip_code} onChange={(e) => set('zip_code', e.target.value)} placeholder="00000-000" />
            </div>
          </div>

          <div>
            <Label className="text-xs text-slate-400">Médico preferido</Label>
            <Input value={form.preferred_doctor} onChange={(e) => set('preferred_doctor', e.target.value)} />
          </div>

          <div>
            <Label className="text-xs text-slate-400">Tags (separadas por vírgula)</Label>
            <Input value={form.tags} onChange={(e) => set('tags', e.target.value)} placeholder="VIP, convênio, particular" />
          </div>

          <div>
            <Label className="text-xs text-slate-400">Observações</Label>
            <textarea
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
              rows={2}
              value={form.notes}
              onChange={(e) => set('notes', e.target.value)}
            />
          </div>
        </form>

        <footer className="flex justify-end gap-2 border-t border-slate-800/90 px-5 py-4">
          <Button variant="ghost" className="text-slate-400" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button
            className="bg-emerald-600 text-white hover:bg-emerald-500"
            disabled={busy || !form.full_name.trim()}
            onClick={(e) => { e.preventDefault(); void handleSubmit(e as unknown as React.FormEvent) }}
          >
            {busy ? 'Salvando…' : isEdit ? 'Salvar' : 'Cadastrar'}
          </Button>
        </footer>
      </div>
    </div>
  )
}
