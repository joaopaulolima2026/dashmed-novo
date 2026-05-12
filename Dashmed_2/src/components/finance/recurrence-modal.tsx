import { useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { FinanceRecurrence, FinanceTransactionType } from '@/types/finance'

const INPUT_BLOCK = 'flex flex-col gap-1'
const SELECT_CLASS =
  'w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm'

export interface RecurrenceModalPayload {
  title: string
  amount: number
  type: FinanceTransactionType
  day_of_month: number
  is_active: boolean
}

interface RecurrenceModalProps {
  open: boolean
  onClose: () => void
  recurrence: FinanceRecurrence | null
  onSubmit: (payload: RecurrenceModalPayload) => Promise<void>
}

export function RecurrenceModal({ open, onClose, recurrence, onSubmit }: RecurrenceModalProps) {
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [type, setType] = useState<FinanceTransactionType>('expense')
  const [dayOfMonth, setDayOfMonth] = useState('1')
  const [isActive, setIsActive] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    if (recurrence) {
      setTitle(recurrence.title)
      setAmount(String(recurrence.amount))
      setType(recurrence.type)
      setDayOfMonth(String(recurrence.day_of_month))
      setIsActive(recurrence.is_active)
    } else {
      setTitle('')
      setAmount('')
      setType('expense')
      setDayOfMonth('1')
      setIsActive(true)
    }
  }, [open, recurrence])

  if (!open) return null

  const modalTitle = recurrence ? 'Editar recorrência' : 'Nova recorrência'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px] dark:bg-black/60">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-lg">
        <header className="mb-4 flex items-start justify-between gap-2">
          <h3 className="text-lg font-semibold text-foreground">{modalTitle}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-2 py-1 text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground"
            aria-label="Fechar"
          >
            ×
          </button>
        </header>

        <div className="space-y-3">
          <div className={INPUT_BLOCK}>
            <label className="text-xs text-muted-foreground">Descrição</label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Aluguel,Software" />
          </div>
          <div className={INPUT_BLOCK}>
            <label className="text-xs text-muted-foreground">Valor (R$)</label>
            <Input
              type="number"
              step="0.01"
              min={0}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
          <div className={INPUT_BLOCK}>
            <label className="text-xs text-muted-foreground">Tipo</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as FinanceTransactionType)}
              className={SELECT_CLASS}
            >
              <option value="expense">Despesa</option>
              <option value="income">Receita</option>
            </select>
          </div>
          <div className={INPUT_BLOCK}>
            <label className="text-xs text-muted-foreground">Dia do mês (vencimento)</label>
            <Input
              type="number"
              min={1}
              max={31}
              value={dayOfMonth}
              onChange={(e) => setDayOfMonth(e.target.value)}
            />
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded border-input"
            />
            Recorrência ativa
          </label>
        </div>

        {error && <p className="mt-3 text-xs text-destructive">{error}</p>}

        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose} className="text-muted-foreground">
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={saving}
            className="bg-primary text-primary-foreground hover:bg-primary/90"
            onClick={async () => {
              const t = title.trim()
              if (!t) {
                setError('Informe uma descrição.')
                return
              }
              const amt = Number(amount.replace(',', '.'))
              if (!Number.isFinite(amt) || amt <= 0) {
                setError('Valor inválido.')
                return
              }
              const day = Number.parseInt(dayOfMonth, 10)
              if (!Number.isInteger(day) || day < 1 || day > 31) {
                setError('Dia deve ser entre 1 e 31.')
                return
              }
              setError(null)
              setSaving(true)
              try {
                await onSubmit({
                  title: t,
                  amount: amt,
                  type,
                  day_of_month: day,
                  is_active: isActive,
                })
                onClose()
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Erro ao salvar.')
              } finally {
                setSaving(false)
              }
            }}
          >
            {saving ? 'Salvando...' : 'Salvar'}
          </Button>
        </div>
      </div>
    </div>
  )
}
