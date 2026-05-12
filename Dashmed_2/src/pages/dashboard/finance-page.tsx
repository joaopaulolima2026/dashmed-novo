import {
  addMonths,
  eachDayOfInterval,
  differenceInCalendarDays,
  endOfDay,
  format,
  parseISO,
  startOfDay,
  startOfMonth,
  subDays,
} from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { motion } from 'framer-motion'
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarRange,
  CheckCircle2,
  Landmark,
  Pencil,
  Plus,
  Repeat2,
  Search,
  Trash2,
  TrendingUp,
  Wallet,
  XCircle,
} from 'lucide-react'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { AccountModal } from '@/components/finance/account-modal'
import { CategoryModal } from '@/components/finance/category-modal'
import { RecurrenceModal } from '@/components/finance/recurrence-modal'
import { TransactionModal } from '@/components/finance/transaction-modal'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useFinanceDashboard } from '@/hooks/use-finance-dashboard'
import { monthlyRecurringNet, sumRecurrencesInPeriod } from '@/lib/finance-recurrence'
import { useActiveWorkspace } from '@/hooks/use-workspaces'
import { cn } from '@/lib/utils'
import type { DateRangeFilter, FinanceAccount, FinanceRecurrence, FinanceTransaction } from '@/types/finance'

const chartAxisStroke = 'var(--muted-foreground)'
const chartTooltipStyle: CSSProperties = {
  background: 'var(--popover)',
  border: '1px solid var(--border)',
  borderRadius: '8px',
  color: 'var(--popover-foreground)',
}

function chartTooltipMoney(value: unknown): string {
  if (value === undefined || value === null || value === '') return '—'
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return '—'
  return `R$ ${n.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`
}

/** Coloca transação no bucket certo usando data de calendário local (evita desvio UTC). */
function transactionInBucket(txDateIso: string, bucket: { start: Date; end: Date }): boolean {
  const k = format(parseISO(txDateIso), 'yyyy-MM-dd')
  const k0 = format(bucket.start, 'yyyy-MM-dd')
  const k1 = format(bucket.end, 'yyyy-MM-dd')
  return k >= k0 && k <= k1
}

/** Poucos pontos no eixo X: no máx. `maxBuckets` faixas contíguas por dia. */
function buildLineChartBuckets(periodStart: Date, periodEnd: Date, maxBuckets = 10) {
  const dayList = eachDayOfInterval({
    start: startOfDay(periodStart),
    end: startOfDay(periodEnd),
  })
  if (dayList.length === 0) {
    return [
      {
        start: startOfDay(periodStart),
        end: endOfDay(periodEnd),
        label: format(periodStart, 'dd/MM', { locale: ptBR }),
      },
    ]
  }
  if (dayList.length <= maxBuckets) {
    return dayList.map((d) => ({
      start: startOfDay(d),
      end: endOfDay(d),
      label: format(d, 'dd/MM', { locale: ptBR }),
    }))
  }
  const chunk = Math.ceil(dayList.length / maxBuckets)
  const buckets: { start: Date; end: Date; label: string }[] = []
  for (let i = 0; i < dayList.length; i += chunk) {
    const chunkDays = dayList.slice(i, i + chunk)
    const start = startOfDay(chunkDays[0])
    const end = endOfDay(chunkDays[chunkDays.length - 1])
    const label =
      chunkDays.length === 1
        ? format(start, 'dd/MM', { locale: ptBR })
        : `${format(start, 'dd/MM', { locale: ptBR })} – ${format(end, 'dd/MM', { locale: ptBR })}`
    buckets.push({ start, end, label })
  }
  return buckets
}

type FinanceTabId =
  | 'dashboard'
  | 'transactions'
  | 'signals'
  | 'accounts'
  | 'categories'
  | 'recurrences'
  | 'reports'
  | 'budgets'
  | 'forecast'

const TABS: Array<{ id: FinanceTabId; label: string }> = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'transactions', label: 'Transações' },
  { id: 'signals', label: 'Sinais' },
  { id: 'accounts', label: 'Contas' },
  { id: 'categories', label: 'Categorias' },
  { id: 'recurrences', label: 'Recorrências' },
  { id: 'reports', label: 'Relatórios' },
  { id: 'budgets', label: 'Orçamentos' },
  { id: 'forecast', label: 'Previsões' },
]

const PERIOD_OPTIONS: Array<{ value: DateRangeFilter; label: string }> = [
  { value: '7d', label: '7 dias' },
  { value: '30d', label: '30 dias' },
  { value: '90d', label: '90 dias' },
  { value: '12m', label: '12 meses' },
]

export function FinancePage() {
  const workspace = useActiveWorkspace()
  const workspaceId = workspace?.id
  const {
    data,
    loading,
    error,
    notice,
    operationError,
    period,
    setPeriod,
    createAccount,
    createCategory,
    createRecurrence,
    createTransaction,
    updateAccount,
    deleteAccount,
    updateRecurrence,
    deleteRecurrence,
    updateTransaction,
    deleteTransaction,
  } = useFinanceDashboard(workspaceId)

  const [query, setQuery] = useState('')
  const [openTransactionModal, setOpenTransactionModal] = useState(false)
  const [openAccountModal, setOpenAccountModal] = useState(false)
  const [accountBeingEdited, setAccountBeingEdited] = useState<FinanceAccount | null>(null)
  const [openRecurrenceModal, setOpenRecurrenceModal] = useState(false)
  const [recurrenceBeingEdited, setRecurrenceBeingEdited] = useState<FinanceRecurrence | null>(null)
  const [openCategoryModal, setOpenCategoryModal] = useState(false)
  const [activeTab, setActiveTab] = useState<FinanceTabId>('dashboard')

  const categoryNamesLower = useMemo(
    () => (data?.categories ?? []).map((c) => c.name.trim().toLowerCase()),
    [data?.categories]
  )

  const sectionRefs = useRef<Record<FinanceTabId, HTMLElement | null>>({
    dashboard: null,
    transactions: null,
    signals: null,
    accounts: null,
    categories: null,
    recurrences: null,
    reports: null,
    budgets: null,
    forecast: null,
  })

  const registerSection = useCallback(
    (id: FinanceTabId) => (node: HTMLElement | null) => {
      sectionRefs.current[id] = node
    },
    []
  )

  const handleSelectTab = useCallback((id: FinanceTabId) => {
    setActiveTab(id)
    const node = sectionRefs.current[id]
    if (node) {
      node.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }, [])

  const periodStart = useMemo(() => {
    const now = new Date()
    if (period === '7d') return startOfDay(subDays(now, 7))
    if (period === '30d') return startOfDay(subDays(now, 30))
    if (period === '90d') return startOfDay(subDays(now, 90))
    return startOfDay(subDays(now, 365))
  }, [period])

  const periodEnd = useMemo(() => endOfDay(new Date()), [period])

  const transactions = useMemo(() => {
    const items = data?.transactions ?? []
    return items.filter((item) => {
      const t = parseISO(item.transaction_date)
      const dateOk = t >= periodStart && t <= periodEnd
      const textOk = `${item.description} ${item.cost_center ?? ''}`
        .toLowerCase()
        .includes(query.toLowerCase())
      return dateOk && textOk
    })
  }, [data?.transactions, periodStart, periodEnd, query])

  const recurrenceTotals = useMemo(
    () => sumRecurrencesInPeriod(data?.recurrences ?? [], periodStart, periodEnd),
    [data?.recurrences, periodStart, periodEnd]
  )

  const summary = useMemo(() => {
    const txIncome = transactions.filter((t) => t.type === 'income').reduce((sum, t) => sum + t.amount, 0)
    const txExpense = transactions.filter((t) => t.type === 'expense').reduce((sum, t) => sum + t.amount, 0)
    const txFixed = transactions
      .filter((t) => t.type === 'expense' && (t.cost_center ?? '').toLowerCase().includes('fixo'))
      .reduce((sum, t) => sum + t.amount, 0)
    const recIncome = recurrenceTotals.income
    const recExpense = recurrenceTotals.expense
    const income = txIncome + recIncome
    const expense = txExpense + recExpense
    const fixedCosts = txFixed + recExpense
    const variableCosts = Math.max(expense - fixedCosts, 0)
    const accountsBalance = (data?.accounts ?? []).reduce((sum, a) => sum + Number(a.balance), 0)
    const net = income - expense
    const transactionNet = txIncome - txExpense
    const periodDays = Math.max(differenceInCalendarDays(periodEnd, periodStart) + 1, 1)
    const monthlyTxRunRate = transactionNet / (periodDays / 30)
    return {
      income,
      expense,
      fixedCosts,
      variableCosts,
      accountsBalance,
      net,
      transactionNet,
      recurringIncome: recIncome,
      recurringExpense: recExpense,
      periodDays,
      monthlyTxRunRate,
    }
  }, [data?.accounts, transactions, recurrenceTotals, periodEnd, periodStart])

  const charts = useMemo(() => {
    const buckets = buildLineChartBuckets(periodStart, periodEnd, 10)
    const recurrences = data?.recurrences ?? []

    const incomeExpenseSeries = buckets.map((b) => {
      let income = 0
      let expense = 0
      for (const tx of transactions) {
        if (!transactionInBucket(tx.transaction_date, b)) continue
        if (tx.type === 'income') income += Number(tx.amount)
        else expense += Number(tx.amount)
      }
      const rec = sumRecurrencesInPeriod(recurrences, b.start, b.end)
      income += rec.income
      expense += rec.expense
      return {
        label: b.label,
        income,
        expense,
        net: income - expense,
      }
    })

    const byCostCenterTx: Array<{ name: string; value: number }> = []
    const ccMap = new Map<string, number>()
    for (const tx of transactions) {
      if (tx.type !== 'expense') continue
      const key = (tx.cost_center ?? '').trim() || 'Não informado'
      ccMap.set(key, (ccMap.get(key) ?? 0) + Number(tx.amount))
    }
    for (const [name, value] of ccMap) {
      if (value > 0) byCostCenterTx.push({ name, value })
    }
    byCostCenterTx.sort((a, b) => b.value - a.value)
    const byCostCenter = byCostCenterTx.slice(0, 10)

    const categoryRowsTx: Array<{ name: string; value: number }> = []
    for (const cat of data?.categories ?? []) {
      const value = transactions
        .filter((tx) => tx.category_id === cat.id && tx.type === 'expense')
        .reduce((sum, tx) => sum + Number(tx.amount), 0)
      if (value > 0) categoryRowsTx.push({ name: cat.name, value })
    }
    const uncategorized = transactions
      .filter((tx) => tx.type === 'expense' && !tx.category_id)
      .reduce((sum, tx) => sum + Number(tx.amount), 0)
    if (uncategorized > 0) {
      categoryRowsTx.push({ name: 'Sem categoria', value: uncategorized })
    }
    categoryRowsTx.sort((a, b) => b.value - a.value)
    const byCategory = categoryRowsTx.slice(0, 10)

    const recNetMonth = monthlyRecurringNet(recurrences)
    const cashFlow = Array.from({ length: 7 }).map((_, idx) => {
      const monthDate = addMonths(startOfMonth(new Date()), idx)
      return {
        month: format(monthDate, 'MMM', { locale: ptBR }),
        trend: summary.accountsBalance + summary.monthlyTxRunRate * idx,
        recurring: summary.accountsBalance + recNetMonth * idx,
      }
    })

    const hasIncomeExpenseData = incomeExpenseSeries.some((p) => p.income > 0 || p.expense > 0)
    const hasCostCenterTx = byCostCenter.length > 0
    const hasCategoryTx = byCategory.length > 0
    const recurrenceExpense = recurrenceTotals.expense

    return {
      incomeExpenseSeries,
      byCostCenter,
      byCategory,
      cashFlow,
      hasIncomeExpenseData,
      hasCostCenterTx,
      hasCategoryTx,
      recurrenceExpense,
    }
  }, [
    data?.categories,
    data?.recurrences,
    periodEnd,
    periodStart,
    recurrenceTotals.expense,
    summary.accountsBalance,
    summary.monthlyTxRunRate,
    transactions,
  ])

  const totalPages = Math.max(Math.ceil(transactions.length / 6), 1)
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState<'desc' | 'asc'>('desc')

  useEffect(() => {
    setPage(1)
  }, [query, period])
  const pagedTransactions = useMemo(() => {
    const sorted = [...transactions].sort((a, b) => {
      const value = parseISO(a.transaction_date).getTime() - parseISO(b.transaction_date).getTime()
      return sort === 'asc' ? value : -value
    })
    const start = (page - 1) * 6
    return sorted.slice(start, start + 6)
  }, [transactions, sort, page])

  const handleExportCsv = useCallback(() => {
    if (transactions.length === 0) return
    const header = ['Data', 'Descrição', 'Tipo', 'Valor', 'Status', 'Conta', 'Categoria', 'Centro de Custo']
    const rows = transactions.map((tx) => {
      const account = data?.accounts.find((a) => a.id === tx.account_id)?.name ?? ''
      const category = data?.categories.find((c) => c.id === tx.category_id)?.name ?? ''
      return [
        format(parseISO(tx.transaction_date), 'dd/MM/yyyy'),
        escapeCsv(tx.description),
        tx.type === 'income' ? 'Receita' : 'Despesa',
        tx.amount.toFixed(2).replace('.', ','),
        tx.status,
        escapeCsv(account),
        escapeCsv(category),
        escapeCsv(tx.cost_center ?? ''),
      ].join(';')
    })
    const csv = [header.join(';'), ...rows].join('\n')
    const blob = new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `transacoes-${format(new Date(), 'yyyyMMdd-HHmm')}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }, [data?.accounts, data?.categories, transactions])

  if (!workspaceId) {
    return <div className="p-6 text-sm text-muted-foreground">Selecione um workspace para acessar o módulo financeiro.</div>
  }

  return (
    <div className="min-h-full bg-background p-4 text-foreground md:p-6 lg:p-8">
      <div className="mx-auto max-w-[1400px] space-y-5">
        <header className="rounded-2xl border border-border bg-card/80 p-4 shadow-sm backdrop-blur-sm md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.25em] text-muted-foreground">Dashboard</p>
              <h1 className="mt-1 text-3xl font-semibold text-foreground">Financeiro</h1>
              <p className="text-sm text-muted-foreground">
                Gestão completa de receitas e despesas com visão preditiva.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm"
                value={period}
                onChange={(event) => setPeriod(event.target.value as DateRangeFilter)}
              >
                {PERIOD_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <Button
                variant="outline"
                className="border-border bg-background disabled:opacity-50"
                onClick={handleExportCsv}
                disabled={transactions.length === 0}
                title={transactions.length === 0 ? 'Nenhuma transação para exportar' : 'Baixar CSV'}
              >
                Exportar
              </Button>
              <Button className="bg-primary text-primary-foreground hover:bg-primary/90" onClick={() => setOpenTransactionModal(true)}>
                <Plus className="mr-2 h-4 w-4" />
                Nova Transação
              </Button>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {TABS.map((tab) => {
              const isActive = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleSelectTab(tab.id)}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-sm transition',
                    isActive
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground'
                  )}
                >
                  {tab.label}
                </button>
              )
            })}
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

        <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <KpiCard title="Saldo Total" value={summary.accountsBalance} delta="+8.2%" color="emerald" icon={Wallet} />
          <KpiCard title="Receitas no período" value={summary.income} delta="+11.5%" color="greenAlt" icon={ArrowUpRight} />
          <KpiCard title="Despesas Variáveis" value={summary.variableCosts} delta="-2.1%" color="red" icon={ArrowDownRight} />
          <KpiCard title="Custos Fixos" value={summary.fixedCosts} delta="+0.9%" color="redAlt" icon={Landmark} />
          <KpiCard
            title="Resultado no período"
            value={summary.net}
            delta={summary.net >= 0 ? '+6.8%' : '-6.8%'}
            color="neonGreen"
            icon={TrendingUp}
          />
        </section>

        <section ref={registerSection('recurrences')} className="scroll-mt-24">
          <Card className="border-border bg-card/80">
            <CardHeader className="pb-2">
              <CardTitle className="text-base text-foreground">Transações Recorrentes</CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <SkeletonBlock />
              ) : (data?.recurrences ?? []).length === 0 ? (
                <div className="flex flex-col items-center rounded-xl border border-dashed border-border bg-muted/15 p-8 text-center">
                  <Repeat2 className="h-8 w-8 text-muted-foreground" />
                  <p className="mt-2 text-sm text-muted-foreground">Nenhuma recorrência cadastrada.</p>
                  <Button
                    className="mt-4 bg-muted text-foreground hover:bg-muted/80"
                    onClick={() => {
                      setRecurrenceBeingEdited(null)
                      setOpenRecurrenceModal(true)
                    }}
                  >
                    Adicionar recorrência
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  {data?.recurrences.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-start justify-between gap-2 rounded-lg border border-border bg-muted/35 p-3 text-sm"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="font-medium text-foreground">{item.title}</p>
                        <p className="text-xs text-muted-foreground">
                          Dia {item.day_of_month} ·{' '}
                          <span className={item.type === 'income' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                            {item.type === 'income' ? 'Receita' : 'Despesa'}
                          </span>
                          {' · '}
                          R$ {Number(item.amount).toLocaleString('pt-BR')}
                          {' · '}
                          {item.is_active ? 'Ativa' : 'Pausada'}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-0.5">
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-muted-foreground"
                          aria-label="Editar recorrência"
                          onClick={() => {
                            setRecurrenceBeingEdited(item)
                            setOpenRecurrenceModal(true)
                          }}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-destructive hover:bg-destructive/10"
                          aria-label="Excluir recorrência"
                          onClick={() => {
                            if (
                              !window.confirm(
                                'Excluir esta recorrência? Transações vinculadas ficarão sem recorrência.'
                              )
                            ) {
                              return
                            }
                            setOpenRecurrenceModal(false)
                            setRecurrenceBeingEdited(null)
                            void deleteRecurrence(item.id)
                          }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    className="mt-2 w-full border-border bg-background"
                    onClick={() => {
                      setRecurrenceBeingEdited(null)
                      setOpenRecurrenceModal(true)
                    }}
                  >
                    <Plus className="mr-2 h-4 w-4" />
                    Nova recorrência
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </section>

        <section ref={registerSection('accounts')} className="grid gap-4 xl:grid-cols-3 scroll-mt-24">
          <Card className="border-border bg-card/80 xl:col-span-2">
            <CardHeader className="pb-2">
              <CardTitle className="text-base text-foreground">Contas Bancárias</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 md:grid-cols-2">
              {!loading && (data?.accounts ?? []).length === 0 ? (
                <p className="col-span-full text-sm text-muted-foreground">
                  Nenhuma conta cadastrada. Use &quot;+ Nova Conta&quot; para adicionar.
                </p>
              ) : null}
              {(data?.accounts ?? []).map((account) => (
                <motion.div
                  key={account.id}
                  layout
                  className="rounded-xl border border-border bg-muted/25 p-4 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground">{account.name}</p>
                      <p className="text-xs text-muted-foreground">{account.bank_name}</p>
                    </div>
                    <div className="flex shrink-0 gap-0.5">
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-muted-foreground"
                        aria-label="Editar conta"
                        onClick={() => {
                          setAccountBeingEdited(account)
                          setOpenAccountModal(true)
                        }}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-destructive hover:bg-destructive/10"
                        aria-label="Excluir conta"
                        onClick={() => {
                          if (
                            !window.confirm(
                              'Excluir esta conta? Transações vinculadas ficarão sem conta.'
                            )
                          ) {
                            return
                          }
                          setOpenAccountModal(false)
                          setAccountBeingEdited(null)
                          void deleteAccount(account.id)
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  <p className="mt-4 text-2xl font-semibold text-foreground">
                    R$ {Number(account.balance).toLocaleString('pt-BR')}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Criado por {account.created_by ?? 'sistema'}
                  </p>
                </motion.div>
              ))}
              <button
                type="button"
                className="rounded-xl border border-dashed border-border bg-muted/20 p-4 text-sm text-muted-foreground hover:border-primary/50"
                onClick={() => {
                  setAccountBeingEdited(null)
                  setOpenAccountModal(true)
                }}
              >
                + Nova Conta
              </button>
            </CardContent>
          </Card>

          <Card
            ref={registerSection('categories')}
            className="border-border bg-card/80 scroll-mt-24"
          >
            <CardHeader className="pb-2">
              <CardTitle className="text-base text-foreground">Nova Categoria</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                type="button"
                className="w-full bg-muted text-foreground hover:bg-muted/80"
                onClick={() => setOpenCategoryModal(true)}
              >
                Criar categoria
              </Button>
              <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
                Total de categorias: {data?.categories.length ?? 0}
              </div>
            </CardContent>
          </Card>
        </section>

        <section
          ref={(node) => {
            registerSection('signals')(node)
            registerSection('reports')(node)
            registerSection('budgets')(node)
          }}
          className="grid gap-4 xl:grid-cols-3 scroll-mt-24"
        >
          <ChartCard title="Receitas e despesas">
            {!charts.hasIncomeExpenseData ? (
              <div className="flex h-[240px] items-center justify-center text-sm text-muted-foreground">
                Sem lançamentos no período.
              </div>
            ) : (
              <div className="h-[260px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={charts.incomeExpenseSeries}
                    margin={{ top: 8, right: 12, left: 4, bottom: 16 }}
                  >
                    <CartesianGrid
                      stroke="var(--border)"
                      strokeOpacity={0.35}
                      strokeDasharray="3 3"
                    />
                    <XAxis
                      dataKey="label"
                      stroke={chartAxisStroke}
                      tick={{ fontSize: 11 }}
                      tickLine={false}
                      axisLine={{ stroke: 'var(--border)' }}
                      interval={0}
                      height={48}
                    />
                    <YAxis
                      stroke={chartAxisStroke}
                      fontSize={11}
                      width={44}
                      tickFormatter={(v) =>
                        Number(v).toLocaleString('pt-BR', { notation: 'compact', maximumFractionDigits: 1 })
                      }
                    />
                    <Tooltip
                      contentStyle={chartTooltipStyle}
                      formatter={(value, name) => [chartTooltipMoney(value), name === 'income' ? 'Receitas' : 'Despesas']}
                      labelFormatter={(label) => String(label)}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Line
                      name="Receitas"
                      type="monotone"
                      dataKey="income"
                      stroke="#22c55e"
                      strokeWidth={2}
                      dot={charts.incomeExpenseSeries.length <= 12 ? { r: 3, strokeWidth: 1 } : false}
                      activeDot={{ r: 5 }}
                    />
                    <Line
                      name="Despesas"
                      type="monotone"
                      dataKey="expense"
                      stroke="#ef4444"
                      strokeWidth={2}
                      dot={charts.incomeExpenseSeries.length <= 12 ? { r: 3, strokeWidth: 1 } : false}
                      activeDot={{ r: 5 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </ChartCard>
          <ChartCard title="Despesas por centro de custo">
            {charts.hasCostCenterTx ? (
              <div className="h-[260px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    layout="vertical"
                    data={charts.byCostCenter}
                    margin={{ left: 8, right: 20, top: 8, bottom: 8 }}
                  >
                    <CartesianGrid
                      horizontal={false}
                      stroke="var(--border)"
                      strokeOpacity={0.35}
                      strokeDasharray="3 3"
                    />
                    <XAxis
                      type="number"
                      stroke={chartAxisStroke}
                      fontSize={11}
                      tickFormatter={(v) =>
                        Number(v).toLocaleString('pt-BR', { notation: 'compact', maximumFractionDigits: 1 })
                      }
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={118}
                      stroke={chartAxisStroke}
                      tick={{ fontSize: 11 }}
                    />
                    <Tooltip
                      contentStyle={chartTooltipStyle}
                      formatter={(value) => chartTooltipMoney(value)}
                    />
                    <Bar dataKey="value" fill="#8b5cf6" name="Despesa" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="flex min-h-[200px] flex-col items-center justify-center gap-2 px-3 text-center text-sm text-muted-foreground">
                <p>Nenhuma despesa lançada com centro de custo neste período.</p>
                {charts.recurrenceExpense > 0 ? (
                  <p className="max-w-sm text-xs leading-relaxed">
                    Há {chartTooltipMoney(charts.recurrenceExpense)} em <span className="text-foreground">recorrências</span> no
                    período (refletido nos cartões acima). Ao registrar despesas na tabela, preencha o centro de custo para
                    ver a distribuição aqui.
                  </p>
                ) : null}
              </div>
            )}
          </ChartCard>
          <ChartCard title="Despesas por categoria">
            {charts.hasCategoryTx ? (
              <div className="h-[260px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    layout="vertical"
                    data={charts.byCategory}
                    margin={{ left: 8, right: 20, top: 8, bottom: 8 }}
                  >
                    <CartesianGrid
                      horizontal={false}
                      stroke="var(--border)"
                      strokeOpacity={0.35}
                      strokeDasharray="3 3"
                    />
                    <XAxis
                      type="number"
                      stroke={chartAxisStroke}
                      fontSize={11}
                      tickFormatter={(v) =>
                        Number(v).toLocaleString('pt-BR', { notation: 'compact', maximumFractionDigits: 1 })
                      }
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={118}
                      stroke={chartAxisStroke}
                      tick={{ fontSize: 11 }}
                    />
                    <Tooltip
                      contentStyle={chartTooltipStyle}
                      formatter={(value) => chartTooltipMoney(value)}
                    />
                    <Bar dataKey="value" fill="#06b6d4" name="Despesa" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="flex min-h-[200px] flex-col items-center justify-center gap-2 px-3 text-center text-sm text-muted-foreground">
                <p>Nenhuma despesa classificada por categoria neste período.</p>
                {charts.recurrenceExpense > 0 ? (
                  <p className="max-w-sm text-xs leading-relaxed">
                    Recorrências somam {chartTooltipMoney(charts.recurrenceExpense)} — são planejadas à parte. Categorize as
                    despesas nas transações para ver o gráfico.
                  </p>
                ) : null}
              </div>
            )}
          </ChartCard>
        </section>

        <ChartCard title="Saldo das contas" sectionRef={registerSection('forecast')}>
          <div className="h-[280px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.cashFlow} margin={{ left: 4, right: 12, top: 8, bottom: 8 }}>
              <CartesianGrid
                stroke="var(--border)"
                strokeOpacity={0.35}
                strokeDasharray="3 3"
              />
              <XAxis dataKey="month" stroke={chartAxisStroke} fontSize={11} />
              <YAxis
                stroke={chartAxisStroke}
                fontSize={11}
                tickFormatter={(v) =>
                  Number(v).toLocaleString('pt-BR', { notation: 'compact', maximumFractionDigits: 1 })
                }
              />
              <Tooltip
                contentStyle={chartTooltipStyle}
                formatter={(value) => chartTooltipMoney(value)}
                labelFormatter={(label) => `Mês ${label}`}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Area
                name="Tendência (transações)"
                type="monotone"
                dataKey="trend"
                stroke="#3b82f6"
                fill="#3b82f633"
              />
              <Area
                name="Projeção (recorrências)"
                type="monotone"
                dataKey="recurring"
                stroke="#10b981"
                fill="#10b98122"
              />
            </AreaChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            Projeção usa o saldo atual das contas e o efeito mensal líquido das recorrências ativas; a linha azul segue o ritmo
            estimado só com transações do período filtrado.
          </p>
        </ChartCard>

        <Card ref={registerSection('transactions')} className="scroll-mt-24 border-border bg-card/80">
          <CardHeader className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base text-foreground">Transações Recentes</CardTitle>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  className="border-border bg-background"
                  onClick={() => setSort((s) => (s === 'desc' ? 'asc' : 'desc'))}
                >
                  Ordenar {sort === 'desc' ? 'mais recentes' : 'mais antigas'}
                </Button>
                <Button
                  className="bg-primary text-primary-foreground hover:bg-primary/90"
                  onClick={() => setOpenTransactionModal(true)}
                >
                  <Plus className="mr-1 h-4 w-4" />
                  Nova transação
                </Button>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative max-w-md flex-1">
                <Search className="pointer-events-none absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Filtrar por descrição ou centro de custo"
                  className="pl-8"
                />
              </div>
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {loading ? (
              <SkeletonBlock />
            ) : (
              <table className="w-full min-w-[900px] text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="pb-2">Data</th>
                    <th className="pb-2">Descrição</th>
                    <th className="pb-2">Categoria</th>
                    <th className="pb-2">Conta</th>
                    <th className="pb-2">Tipo</th>
                    <th className="pb-2">Valor</th>
                    <th className="pb-2">Custos</th>
                    <th className="pb-2">Status</th>
                    <th className="pb-2 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedTransactions.map((tx) => (
                    <tr key={tx.id} className="border-t border-border text-foreground">
                      <td className="py-3">{format(parseISO(tx.transaction_date), 'dd/MM/yyyy')}</td>
                      <td>{tx.description}</td>
                      <td>{data?.categories.find((c) => c.id === tx.category_id)?.name ?? '-'}</td>
                      <td>{data?.accounts.find((a) => a.id === tx.account_id)?.name ?? '-'}</td>
                      <td
                        className={
                          tx.type === 'income'
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-rose-700 dark:text-rose-300'
                        }
                      >
                        {tx.type === 'income' ? 'Receita' : 'Despesa'}
                      </td>
                      <td>R$ {tx.amount.toLocaleString('pt-BR')}</td>
                      <td>{tx.cost_center ?? '-'}</td>
                      <td><StatusBadge tx={tx} /></td>
                      <td className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8 text-xs text-muted-foreground hover:bg-muted"
                            onClick={() =>
                              updateTransaction(tx.id, {
                                status: tx.status === 'completed' ? 'pending' : 'completed',
                              })
                            }
                          >
                            Toggle
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8 text-xs text-destructive hover:bg-destructive/10"
                            onClick={() => deleteTransaction(tx.id)}
                          >
                            Excluir
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
              <span>{transactions.length} registros encontrados</span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 border-border bg-background"
                  onClick={() => setPage((p) => Math.max(p - 1, 1))}
                >
                  Anterior
                </Button>
                <span>
                  Página {page} de {totalPages}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 border-border bg-background"
                  onClick={() => setPage((p) => Math.min(p + 1, totalPages))}
                >
                  Próxima
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <RecurrenceModal
        open={openRecurrenceModal}
        recurrence={recurrenceBeingEdited}
        onClose={() => {
          setOpenRecurrenceModal(false)
          setRecurrenceBeingEdited(null)
        }}
        onSubmit={async (payload) => {
          if (recurrenceBeingEdited) {
            await updateRecurrence(recurrenceBeingEdited.id, payload)
          } else {
            await createRecurrence({
              workspace_id: workspaceId,
              ...payload,
            })
          }
        }}
      />

      <AccountModal
        open={openAccountModal}
        account={accountBeingEdited}
        onClose={() => {
          setOpenAccountModal(false)
          setAccountBeingEdited(null)
        }}
        onSubmit={async (payload) => {
          if (accountBeingEdited) {
            await updateAccount(accountBeingEdited.id, payload)
          } else {
            await createAccount({
              workspace_id: workspaceId,
              created_by: null,
              ...payload,
            })
          }
        }}
      />

      <CategoryModal
        open={openCategoryModal}
        onClose={() => setOpenCategoryModal(false)}
        existingNamesLower={categoryNamesLower}
        onSubmit={async (payload) => {
          await createCategory({
            workspace_id: workspaceId,
            ...payload,
          })
        }}
      />

      <TransactionModal
        open={openTransactionModal}
        onClose={() => setOpenTransactionModal(false)}
        accounts={data?.accounts ?? []}
        categories={data?.categories ?? []}
        onSubmit={async (payload) => {
          await createTransaction({
            workspace_id: workspaceId,
            recurrence_id: null,
            created_by: null,
            ...payload,
          })
        }}
      />
    </div>
  )
}

function KpiCard({
  title,
  value,
  delta,
  color,
  icon: Icon,
}: {
  title: string
  value: number
  delta: string
  color: 'emerald' | 'greenAlt' | 'red' | 'redAlt' | 'cyan' | 'neonGreen'
  icon: typeof Wallet
}) {
  const glow = {
    emerald: 'shadow-[0_0_35px_rgba(16,185,129,0.18)]',
    greenAlt: 'shadow-[0_0_35px_rgba(34,197,94,0.12)]',
    red: 'shadow-[0_0_35px_rgba(244,63,94,0.18)]',
    redAlt: 'shadow-[0_0_35px_rgba(239,68,68,0.14)]',
    cyan: 'shadow-[0_0_35px_rgba(6,182,212,0.18)]',
    neonGreen: 'shadow-[0_0_40px_rgba(57,255,20,0.35)]',
  }[color]

  const neonCard = color === 'neonGreen'

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <Card
        className={cn(
          'border-border bg-card/80',
          glow,
          neonCard && 'border-lime-500/50 bg-lime-400/15 dark:border-lime-300/80 dark:bg-lime-400/20'
        )}
      >
        <CardContent className="p-4">
          <div className="flex items-center justify-between">
            <p
              className={cn(
                'text-xs uppercase tracking-wide text-muted-foreground',
                neonCard && 'text-lime-900 dark:text-lime-50'
              )}
            >
              {title}
            </p>
            <Icon
              className={cn('h-4 w-4 text-muted-foreground', neonCard && 'text-lime-900 dark:text-lime-50')}
            />
          </div>
          <p className={cn('mt-2 text-2xl font-semibold text-foreground', neonCard && 'text-lime-900 dark:text-lime-50')}>
            R$ {value.toLocaleString('pt-BR')}
          </p>
          <p
            className={cn('mt-1 text-xs text-muted-foreground', neonCard && 'text-lime-800/90 dark:text-lime-100/90')}
          >
            {delta} vs período anterior
          </p>
        </CardContent>
      </Card>
    </motion.div>
  )
}

function ChartCard({
  title,
  description,
  children,
  sectionRef,
}: {
  title: string
  description?: string
  children: ReactNode
  sectionRef?: (node: HTMLElement | null) => void
}) {
  return (
    <Card ref={sectionRef} className="scroll-mt-24 border-border bg-card/80">
      <CardHeader className="pb-2">
        <CardTitle className="text-base text-foreground">{title}</CardTitle>
        {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

function escapeCsv(value: string): string {
  if (value.includes(';') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

function SkeletonBlock() {
  return (
    <div className="space-y-2">
      <div className="h-10 animate-pulse rounded-md bg-muted" />
      <div className="h-10 animate-pulse rounded-md bg-muted/80" />
      <div className="h-10 animate-pulse rounded-md bg-muted/60" />
    </div>
  )
}

function StatusBadge({ tx }: { tx: FinanceTransaction }) {
  if (tx.status === 'completed') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-xs text-emerald-800 dark:text-emerald-300">
        <CheckCircle2 className="h-3 w-3" />
        Concluído
      </span>
    )
  }
  if (tx.status === 'cancelled') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-destructive/35 bg-destructive/10 px-2 py-0.5 text-xs text-destructive">
        <XCircle className="h-3 w-3" />
        Cancelado
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-xs text-amber-900 dark:text-amber-300">
      <CalendarRange className="h-3 w-3" />
      Pendente
    </span>
  )
}
