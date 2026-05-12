import { useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type {
  FinanceAccount,
  FinanceCategory,
  FinanceTransactionStatus,
  FinanceTransactionType,
} from '@/types/finance'

export interface TransactionModalPayload {
  description: string
  amount: number
  type: FinanceTransactionType
  status: FinanceTransactionStatus
  account_id: string | null
  category_id: string | null
  cost_center: string | null
  transaction_date: string
}

interface TransactionModalProps {
  open: boolean
  onClose: () => void
  onSubmit: (payload: TransactionModalPayload) => Promise<void>
  accounts: FinanceAccount[]
  categories: FinanceCategory[]
}

const STATUS_OPTIONS: Array<{ value: FinanceTransactionStatus; label: string }> = [
  { value: 'completed', label: 'Concluída' },
  { value: 'pending', label: 'Pendente' },
  { value: 'cancelled', label: 'Cancelada' },
]

const SELECT_CLASS =
  'w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm'

export function TransactionModal({
  open,
  onClose,
  onSubmit,
  accounts,
  categories,
}: TransactionModalProps) {
  const [form, setForm] = useState({
    description: '',
    amount: '',
    type: 'income' as FinanceTransactionType,
    status: 'completed' as FinanceTransactionStatus,
    account_id: '',
    category_id: '',
    cost_center: '',
    transaction_date: new Date().toISOString().slice(0, 10),
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setForm({
        description: '',
        amount: '',
        type: 'income',
        status: 'completed',
        account_id: accounts[0]?.id ?? '',
        category_id: categories[0]?.id ?? '',
        cost_center: '',
        transaction_date: new Date().toISOString().slice(0, 10),
      })
      setError(null)
    }
  }, [open, accounts, categories])

  if (!open) return null

  const filteredCategories = categories.filter((category) => category.type === form.type)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px] dark:bg-black/60">
      <div className="w-full max-w-xl rounded-2xl border border-border bg-card p-5 shadow-lg">
        <header className="mb-4 flex items-start justify-between gap-2">
          <div>
            <h3 className="text-lg font-semibold text-foreground">Nova Transação</h3>
            <p className="text-xs text-muted-foreground">
              Registre receitas e despesas com precisão.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-2 py-1 text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground"
            aria-label="Fechar"
          >
            ×
          </button>
        </header>

        <div className="grid gap-2 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className="text-xs text-muted-foreground">Descrição</label>
            <Input
              value={form.description}
              onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
              placeholder="Ex.: Consulta clínica - João Silva"
            />
          </div>

          <div>
            <label className="text-xs text-muted-foreground">Tipo</label>
            <select
              value={form.type}
              onChange={(event) => {
                const next = event.target.value as FinanceTransactionType
                setForm((prev) => ({ ...prev, type: next, category_id: '' }))
              }}
              className={SELECT_CLASS}
            >
              <option value="income">Receita</option>
              <option value="expense">Despesa</option>
            </select>
          </div>

          <div>
            <label className="text-xs text-muted-foreground">Valor (R$)</label>
            <Input
              type="number"
              step="0.01"
              min={0}
              value={form.amount}
              onChange={(event) => setForm((prev) => ({ ...prev, amount: event.target.value }))}
              placeholder="0,00"
            />
          </div>

          <div>
            <label className="text-xs text-muted-foreground">Conta</label>
            <select
              value={form.account_id}
              onChange={(event) => setForm((prev) => ({ ...prev, account_id: event.target.value }))}
              className={SELECT_CLASS}
            >
              <option value="">— Sem conta —</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs text-muted-foreground">Categoria</label>
            <select
              value={form.category_id}
              onChange={(event) => setForm((prev) => ({ ...prev, category_id: event.target.value }))}
              className={SELECT_CLASS}
            >
              <option value="">— Sem categoria —</option>
              {filteredCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs text-muted-foreground">Status</label>
            <select
              value={form.status}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, status: event.target.value as FinanceTransactionStatus }))
              }
              className={SELECT_CLASS}
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs text-muted-foreground">Centro de custo</label>
            <Input
              value={form.cost_center}
              onChange={(event) => setForm((prev) => ({ ...prev, cost_center: event.target.value }))}
              placeholder="Operação, Marketing, ..."
            />
          </div>

          <div>
            <label className="text-xs text-muted-foreground">Data</label>
            <Input
              type="date"
              value={form.transaction_date}
              onChange={(event) => setForm((prev) => ({ ...prev, transaction_date: event.target.value }))}
            />
          </div>
        </div>

        {error && <p className="mt-3 text-xs text-destructive">{error}</p>}

        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} className="text-muted-foreground">
            Cancelar
          </Button>
          <Button
            disabled={saving}
            className="bg-primary text-primary-foreground hover:bg-primary/90"
            onClick={async () => {
              const amount = Number(form.amount)
              if (!form.description.trim()) {
                setError('Informe uma descrição.')
                return
              }
              if (!Number.isFinite(amount) || amount <= 0) {
                setError('Valor inválido.')
                return
              }
              if (!form.transaction_date) {
                setError('Informe a data.')
                return
              }
              setError(null)
              setSaving(true)
              try {
                await onSubmit({
                  description: form.description.trim(),
                  amount,
                  type: form.type,
                  status: form.status,
                  account_id: form.account_id || null,
                  category_id: form.category_id || null,
                  cost_center: form.cost_center.trim() || null,
                  transaction_date: new Date(`${form.transaction_date}T00:00:00`).toISOString(),
                })
                onClose()
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Erro ao salvar transação.')
              } finally {
                setSaving(false)
              }
            }}
          >
            {saving ? 'Salvando...' : 'Salvar transação'}
          </Button>
        </div>
      </div>
    </div>
  )
}
