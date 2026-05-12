import { useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { FinanceAccount } from '@/types/finance'

const INPUT_BLOCK = 'flex flex-col gap-1'

export interface AccountModalPayload {
  name: string
  bank_name: string
  balance: number
}

interface AccountModalProps {
  open: boolean
  onClose: () => void
  /** null = nova conta */
  account: FinanceAccount | null
  onSubmit: (payload: AccountModalPayload) => Promise<void>
}

export function AccountModal({ open, onClose, account, onSubmit }: AccountModalProps) {
  const [name, setName] = useState('')
  const [bankName, setBankName] = useState('')
  const [balance, setBalance] = useState('0')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    if (account) {
      setName(account.name)
      setBankName(account.bank_name)
      setBalance(String(account.balance))
    } else {
      setName('')
      setBankName('')
      setBalance('0')
    }
  }, [open, account])

  if (!open) return null

  const title = account ? 'Editar conta' : 'Nova conta'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px] dark:bg-black/60">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-lg">
        <header className="mb-4 flex items-start justify-between gap-2">
          <h3 className="text-lg font-semibold text-foreground">{title}</h3>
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
            <label className="text-xs text-muted-foreground">Nome da conta</label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Conta corrente PJ"
            />
          </div>
          <div className={INPUT_BLOCK}>
            <label className="text-xs text-muted-foreground">Banco ou instituição</label>
            <Input
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              placeholder="Ex.: Nubank, Itaú"
            />
          </div>
          <div className={INPUT_BLOCK}>
            <label className="text-xs text-muted-foreground">Saldo atual (R$)</label>
            <Input
              type="number"
              step="0.01"
              value={balance}
              onChange={(e) => setBalance(e.target.value)}
            />
          </div>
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
              const n = name.trim()
              const b = bankName.trim()
              if (!n || !b) {
                setError('Preencha nome e banco.')
                return
              }
              const bal = Number(balance.replace(',', '.'))
              if (!Number.isFinite(bal) || bal < 0) {
                setError('Saldo inválido.')
                return
              }
              setError(null)
              setSaving(true)
              try {
                await onSubmit({ name: n, bank_name: b, balance: bal })
                onClose()
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Erro ao salvar conta.')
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
