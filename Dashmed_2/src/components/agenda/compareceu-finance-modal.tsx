import { X, DollarSign, CheckCircle2, XCircle } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { formatBRL } from '@/lib/brl'
import {
  collectibleAmountOnAttendance,
  grossConsultationEstimate,
  netConsultationAfterDiscount,
} from '@/lib/agenda-arrival-finance'
import type { MedicalAppointment } from '@/types/agenda'

const PAYMENT_LABEL: Record<MedicalAppointment['payment_status'], string> = {
  pendente: 'Pendente',
  parcial: 'Parcial',
  pago: 'Pago',
}

function paymentPrompt(appointment: MedicalAppointment): boolean {
  return appointment.payment_status === 'pendente'
}

export function CompareceuFinanceModal({
  open,
  appointment,
  busy,
  onClose,
  onConfirm,
}: {
  open: boolean
  appointment: MedicalAppointment | null
  busy: boolean
  onClose: () => void
  onConfirm: (paid: boolean) => void | Promise<void>
}) {
  if (!open || !appointment) return null

  const gross = grossConsultationEstimate(appointment)
  const netAfterDisc = netConsultationAfterDiscount(appointment)
  const collectible = collectibleAmountOnAttendance(appointment)
  const hasValue = collectible > 0
  const alreadyLinked = Boolean(appointment.arrival_finance_transaction_id)
  const alreadyPaidish = appointment.payment_status !== 'pendente'
  const askPayment = paymentPrompt(appointment) && hasValue && !alreadyLinked

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm md:p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#0a0a0c] shadow-2xl ring-1 ring-white/[0.04]">
        <header className="flex items-start justify-between gap-3 border-b border-slate-800/90 px-4 pb-3 pt-4 md:px-5 md:pt-5">
          <div>
            <div className="flex items-center gap-2 text-white">
              <DollarSign className="h-5 w-5 text-emerald-400" aria-hidden />
              <h3 className="text-lg font-semibold tracking-tight">Comparecimento</h3>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Confirme o comparecimento e, se aplicável, se o pagamento foi recebido — o valor entra no Financeiro
              automaticamente.
            </p>
          </div>
          <button
            type="button"
            aria-label="Fechar"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            onClick={onClose}
            disabled={busy}
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="space-y-3 px-4 py-4 md:px-5">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Paciente</p>
            <p className="text-sm font-semibold text-white">{appointment.patient_name}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500">Pagamento na agenda:</span>
            <span className="rounded-full bg-slate-800 px-2 py-0.5 font-medium text-slate-200">
              {PAYMENT_LABEL[appointment.payment_status]}
            </span>
          </div>

          {gross > 0 && (
            <div className="rounded-lg border border-slate-800 bg-[#121214] px-3 py-2.5 text-sm">
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                Valores (estimado · líquido · a receber)
              </p>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 tabular-nums text-slate-200">
                <span>{formatBRL(gross)}</span>
                <span className="text-slate-500">→</span>
                <span>{formatBRL(netAfterDisc)}</span>
                {appointment.deposit_option === 'paid' && Number(appointment.deposit_amount) > 0 ? (
                  <>
                    <span className="text-slate-500">→</span>
                    <span className="font-semibold text-emerald-300">{formatBRL(collectible)}</span>
                    <span className="text-[10px] uppercase text-slate-500">(desconta sinal)</span>
                  </>
                ) : collectible !== netAfterDisc ? null : (
                  <span className="text-[10px] text-slate-500">(sem sinal)</span>
                )}
              </div>
            </div>
          )}

          {!hasValue ? (
            <p className="text-xs text-amber-400/90">
              Esta consulta está sem valor líquido cadastrado. O comparecimento será registrado sem lançamento no
              Financeiro.
            </p>
          ) : alreadyLinked ? (
            <p className="text-xs text-emerald-400/90">
              Já existe receita vinculada a esta consulta. Ao confirmar, apenas atualizamos o comparecimento na agenda.
            </p>
          ) : alreadyPaidish ? (
            <p className="text-xs text-emerald-400/90">
              O status de pagamento na consulta já é parcial ou pago: ao confirmar geramos o lançamento de receita no
              Financeiro (se ainda não existir).
            </p>
          ) : null}

          {askPayment ? (
            <p className="text-xs text-slate-400">
              O paciente <span className="text-slate-200">pagou</span> o valor neste atendimento?
            </p>
          ) : null}
        </div>

        <footer className="flex flex-col gap-2 border-t border-slate-800/90 px-4 py-4 md:flex-row md:flex-wrap md:justify-end md:px-5">
          <Button
            type="button"
            variant="ghost"
            className="text-slate-400 hover:bg-slate-800 hover:text-white"
            onClick={onClose}
            disabled={busy}
          >
            Cancelar
          </Button>
          {askPayment ? (
            <>
              <Button
                type="button"
                variant="outline"
                className="border-rose-400/50 text-rose-300 hover:bg-rose-950/40"
                disabled={busy}
                onClick={() => void onConfirm(false)}
              >
                <XCircle className="mr-1.5 h-4 w-4" />
                Não pagou
              </Button>
              <Button
                type="button"
                className="bg-emerald-600 font-medium text-white hover:bg-emerald-500"
                disabled={busy}
                onClick={() => void onConfirm(true)}
              >
                <CheckCircle2 className="mr-1.5 h-4 w-4" />
                Pagou
              </Button>
            </>
          ) : (
            <Button
              type="button"
              className="bg-emerald-600 font-medium text-white hover:bg-emerald-500"
              disabled={busy}
              onClick={() => {
                const paidForSettlement = !hasValue ? false : alreadyPaidish
                void onConfirm(paidForSettlement)
              }}
            >
              {busy ? 'Salvando…' : 'Confirmar comparecimento'}
            </Button>
          )}
        </footer>
      </div>
    </div>
  )
}
