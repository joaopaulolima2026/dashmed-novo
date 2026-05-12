import { useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { FinanceTransactionType } from '@/types/finance'
import { cn } from '@/lib/utils'

export interface CategoryModalPayload {
  name: string
  type: FinanceTransactionType
  color: string
}

interface CategoryModalProps {
  open: boolean
  onClose: () => void
  /** Nomes já usados no workspace (comparação case-insensitive no submit). */
  existingNamesLower: string[]
  onSubmit: (payload: CategoryModalPayload) => Promise<void>
}

const INCOME_COLORS = ['#22c55e', '#06b6d4', '#10b981', '#84cc16'] as const
const EXPENSE_COLORS = ['#ef4444', '#f97316', '#a855f7', '#ec4899'] as const

const INPUT_BLOCK = 'flex flex-col gap-1'

export function CategoryModal({ open, onClose, existingNamesLower, onSubmit }: CategoryModalProps) {
  const [name, setName] = useState('')
  const [type, setType] = useState<FinanceTransactionType>('expense')
  const [color, setColor] = useState<string>(EXPENSE_COLORS[2])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    setName('')
    setType('expense')
    setColor(EXPENSE_COLORS[2])
  }, [open])

  if (!open) return null

  const palette = type === 'income' ? INCOME_COLORS : EXPENSE_COLORS

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px] dark:bg-black/60">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-lg">
        <header className="mb-4 flex items-start justify-between gap-2">
          <h3 className="text-lg font-semibold text-foreground">Nova categoria</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-2 py-1 text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground"
            aria-label="Fechar"
          >
            ×
          </button>
        </header>

        <div className="space-y-4">
          <div className={INPUT_BLOCK}>
            <label htmlFor="cat-name" className="text-xs text-muted-foreground">
              Nome
            </label>
            <Input
              id="cat-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Consultas, Aluguel, Marketing"
              autoComplete="off"
            />
          </div>

          <fieldset className="space-y-2">
            <legend className="text-xs text-muted-foreground">Tipo</legend>
            <div className="flex gap-3">
              <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
                <input
                  type="radio"
                  name="cat-type"
                  className="accent-primary"
                  checked={type === 'income'}
                  onChange={() => {
                    setType('income')
                    setColor(INCOME_COLORS[0])
                  }}
                />
                Receita
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
                <input
                  type="radio"
                  name="cat-type"
                  className="accent-primary"
                  checked={type === 'expense'}
                  onChange={() => {
                    setType('expense')
                    setColor(EXPENSE_COLORS[2])
                  }}
                />
                Despesa
              </label>
            </div>
          </fieldset>

          <div className={INPUT_BLOCK}>
            <span className="text-xs text-muted-foreground">Cor no gráfico</span>
            <div className="flex flex-wrap gap-2 pt-1">
              {palette.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Cor ${c}`}
                  onClick={() => setColor(c)}
                  className={cn(
                    'h-9 w-9 rounded-full ring-2 ring-offset-2 ring-offset-card transition',
                    color === c ? 'ring-primary' : 'ring-transparent hover:ring-muted-foreground/30'
                  )}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
        </div>

        {error ? <p className="mt-3 text-xs text-destructive">{error}</p> : null}

        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose} className="text-muted-foreground" disabled={saving}>
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={saving}
            className="bg-primary text-primary-foreground hover:bg-primary/90"
            onClick={async () => {
              const n = name.trim()
              if (!n) {
                setError('Informe o nome da categoria.')
                return
              }
              const lower = n.toLowerCase()
              if (existingNamesLower.includes(lower)) {
                setError('Já existe uma categoria com esse nome.')
                return
              }
              setError(null)
              setSaving(true)
              try {
                await onSubmit({ name: n, type, color })
                onClose()
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Erro ao criar categoria.')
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
