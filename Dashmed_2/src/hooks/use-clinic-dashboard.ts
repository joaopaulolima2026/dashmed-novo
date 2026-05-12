import {
  addMinutes,
  eachDayOfInterval,
  endOfDay,
  endOfMonth,
  endOfYear,
  format,
  isWithinInterval,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfYear,
  subDays,
  subMonths,
} from 'date-fns'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { recurrenceAmountsOnDate, sumRecurrencesInPeriod } from '@/lib/finance-recurrence'
import { getClinicDashboardData } from '@/services/clinic-dashboard-service'
import type { MedicalAppointment } from '@/types/agenda'
import type {
  ClinicDashboardSourceData,
  DashboardFilters,
  DashboardInsight,
  DashboardViewMode,
  KPIItem,
  PeriodPreset,
} from '@/types/clinic-dashboard'
import type { FinanceTransaction } from '@/types/finance'

const STORAGE_PREFIX = 'dashmed:clinic-dashboard'

const INITIAL_FILTERS: DashboardFilters = {
  preset: 'last30d',
  month: 'all',
  year: 'all',
  customStart: null,
  customEnd: null,
  compareEnabled: true,
  selectedMonths: [],
  searchQuery: '',
}

function appointmentMatchesSearch(row: MedicalAppointment, q: string): boolean {
  if (!q.trim()) return true
  const needle = q.trim().toLowerCase()
  const hay = `${row.patient_name} ${row.doctor_name} ${row.notes ?? ''}`.toLowerCase()
  return hay.includes(needle)
}

function transactionMatchesSearch(row: FinanceTransaction, q: string): boolean {
  if (!q.trim()) return true
  const needle = q.trim().toLowerCase()
  return `${row.description} ${row.cost_center ?? ''}`.toLowerCase().includes(needle)
}

/** Consulta agendada cujo horário já passou — tratada como falta (ausência). */
function isNoShowAppointment(row: MedicalAppointment): boolean {
  if (row.status !== 'agendada') return false
  const start = parseISO(row.starts_at)
  const end = addMinutes(start, row.duration_minutes)
  return end.getTime() < Date.now()
}

function buildTrendFromSeries(values: number[], buckets = 8): number[] {
  if (values.length === 0) return Array.from({ length: buckets }, () => 0)
  if (values.length <= buckets) return values
  const slice = values.slice(-buckets * 2)
  const groupSize = Math.max(1, Math.ceil(slice.length / buckets))
  const grouped: number[] = []
  for (let i = 0; i < slice.length; i += groupSize) {
    const chunk = slice.slice(i, i + groupSize)
    grouped.push(chunk.reduce((sum, v) => sum + v, 0) / chunk.length)
  }
  return grouped.slice(-buckets)
}

function formatDelta(value: number, previous: number, suffix = ''): string {
  if (previous === 0) {
    return value === 0 ? '— sem histórico' : 'novo período'
  }
  const delta = ((value - previous) / previous) * 100
  const sign = delta >= 0 ? '+' : ''
  return `${sign}${delta.toFixed(1)}%${suffix}`
}

function getIntervalByPreset(preset: PeriodPreset, filters: DashboardFilters) {
  const now = new Date()
  switch (preset) {
    case 'today':
      return { start: startOfDay(now), end: endOfDay(now) }
    case 'yesterday': {
      const target = subDays(now, 1)
      return { start: startOfDay(target), end: endOfDay(target) }
    }
    case 'last7d':
      return { start: startOfDay(subDays(now, 6)), end: endOfDay(now) }
    case 'last30d':
      return { start: startOfDay(subDays(now, 29)), end: endOfDay(now) }
    case 'thisMonth':
      return { start: startOfMonth(now), end: endOfDay(now) }
    case 'lastMonth': {
      const prev = subMonths(now, 1)
      return { start: startOfMonth(prev), end: endOfMonth(prev) }
    }
    case 'thisYear':
      return { start: startOfYear(now), end: endOfYear(now) }
    case 'custom':
      return {
        start: filters.customStart ? startOfDay(new Date(filters.customStart)) : startOfDay(now),
        end: filters.customEnd ? endOfDay(new Date(filters.customEnd)) : endOfDay(now),
      }
  }
}

function formatCurrency(value: number) {
  return `R$ ${value.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}`
}

export function useClinicDashboard(workspaceId: string | undefined) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<DashboardViewMode>('day')
  const [filters, setFilters] = useState<DashboardFilters>(INITIAL_FILTERS)
  const [data, setData] = useState<ClinicDashboardSourceData | null>(null)

  useEffect(() => {
    if (!workspaceId) return
    const raw = localStorage.getItem(`${STORAGE_PREFIX}:${workspaceId}:filters`)
    if (!raw) return
    try {
      setFilters(JSON.parse(raw) as DashboardFilters)
    } catch {
      setFilters(INITIAL_FILTERS)
    }
  }, [workspaceId])

  useEffect(() => {
    if (!workspaceId) return
    localStorage.setItem(`${STORAGE_PREFIX}:${workspaceId}:filters`, JSON.stringify(filters))
  }, [filters, workspaceId])

  const refresh = useCallback(async () => {
    if (!workspaceId) return
    setLoading(true)
    setError(null)
    try {
      const payload = await getClinicDashboardData(workspaceId)
      setData(payload)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar dashboard.')
    } finally {
      setLoading(false)
    }
  }, [workspaceId])

  useEffect(() => {
    refresh()
  }, [refresh])

  const interval = useMemo(
    () => getIntervalByPreset(filters.preset, filters),
    [filters]
  )

  const previousInterval = useMemo(() => {
    const currentDays = Math.max(
      Math.ceil((interval.end.getTime() - interval.start.getTime()) / (1000 * 60 * 60 * 24)),
      1
    )
    const prevEnd = subDays(interval.start, 1)
    const prevStart = subDays(prevEnd, currentDays)
    return { start: startOfDay(prevStart), end: endOfDay(prevEnd) }
  }, [interval.end, interval.start])

  const filteredAppointments = useMemo(() => {
    const rows = data?.appointments ?? []
    return rows.filter((row) => {
      const date = parseISO(row.starts_at)
      if (!isWithinInterval(date, interval)) return false
      if (filters.year !== 'all' && date.getFullYear() !== filters.year) return false
      if (filters.month !== 'all' && date.getMonth() !== filters.month) return false
      if (filters.selectedMonths.length > 0 && !filters.selectedMonths.includes(date.getMonth())) return false
      if (!appointmentMatchesSearch(row, filters.searchQuery)) return false
      return true
    })
  }, [data?.appointments, filters.month, filters.searchQuery, filters.selectedMonths, filters.year, interval])

  const filteredTransactions = useMemo(() => {
    const rows = data?.transactions ?? []
    return rows.filter((row) => {
      const date = parseISO(row.transaction_date)
      if (!isWithinInterval(date, interval)) return false
      if (filters.year !== 'all' && date.getFullYear() !== filters.year) return false
      if (filters.month !== 'all' && date.getMonth() !== filters.month) return false
      if (filters.selectedMonths.length > 0 && !filters.selectedMonths.includes(date.getMonth())) return false
      if (!transactionMatchesSearch(row, filters.searchQuery)) return false
      return true
    })
  }, [data?.transactions, filters.month, filters.searchQuery, filters.selectedMonths, filters.year, interval])

  const dayMetrics = useMemo(() => {
    const today = new Date()
    const todayAppointments = filteredAppointments.filter((item) =>
      isWithinInterval(parseISO(item.starts_at), {
        start: startOfDay(today),
        end: endOfDay(today),
      })
    )
    const concluida = todayAppointments.filter((item) => item.status === 'concluida').length
    const cancelamentos = todayAppointments.filter((item) => item.status === 'cancelada').length
    const faltas = todayAppointments.filter((item) => isNoShowAppointment(item)).length
    const faturamentoDiaTx = filteredTransactions
      .filter((item) => isWithinInterval(parseISO(item.transaction_date), { start: startOfDay(today), end: endOfDay(today) }))
      .filter((item) => item.type === 'income')
      .reduce((sum, item) => sum + item.amount, 0)
    const despesasDiaTx = filteredTransactions
      .filter((item) => isWithinInterval(parseISO(item.transaction_date), { start: startOfDay(today), end: endOfDay(today) }))
      .filter((item) => item.type === 'expense')
      .reduce((sum, item) => sum + item.amount, 0)
    const hojeRec = recurrenceAmountsOnDate(data?.recurrences ?? [], today)
    const faturamentoDia = faturamentoDiaTx + hojeRec.income
    const despesasDia = despesasDiaTx + hojeRec.expense
    const novosPacientes = new Set(todayAppointments.map((item) => item.patient_name)).size
    const denomCompare = todayAppointments.filter((item) => item.status !== 'cancelada').length
    const comparecimento = denomCompare === 0 ? 0 : (concluida / denomCompare) * 100
    return {
      consultasHoje: todayAppointments.length,
      concluidas: concluida,
      faltas,
      cancelamentos,
      faturamentoDia,
      lucroEstimado: faturamentoDia - despesasDia,
      pacientesNovos: novosPacientes,
      taxaComparecimento: comparecimento,
    }
  }, [data?.recurrences, filteredAppointments, filteredTransactions])

  const revenueOverTime = useMemo(() => {
    const days = eachDayOfInterval({ start: interval.start, end: interval.end }).slice(-14)
    const recurrences = data?.recurrences ?? []
    return days.map((day) => {
      const label = format(day, 'dd/MM')
      const incomeTx = filteredTransactions
        .filter((tx) => format(parseISO(tx.transaction_date), 'dd/MM') === label && tx.type === 'income')
        .reduce((sum, tx) => sum + tx.amount, 0)
      const expenseTx = filteredTransactions
        .filter((tx) => format(parseISO(tx.transaction_date), 'dd/MM') === label && tx.type === 'expense')
        .reduce((sum, tx) => sum + tx.amount, 0)
      const rec = recurrenceAmountsOnDate(recurrences, day)
      const income = incomeTx + rec.income
      const expense = expenseTx + rec.expense
      const consultas = filteredAppointments.filter(
        (a) => format(parseISO(a.starts_at), 'dd/MM') === label
      ).length
      return { label, income, expense, net: income - expense, consultas }
    })
  }, [data?.recurrences, filteredAppointments, filteredTransactions, interval.end, interval.start])

  const analyticsMetrics = useMemo<KPIItem[]>(() => {
    const recTotals = sumRecurrencesInPeriod(data?.recurrences ?? [], interval.start, interval.end)
    const txGross = filteredTransactions.filter((t) => t.type === 'income').reduce((sum, t) => sum + t.amount, 0)
    const txExpense = filteredTransactions.filter((t) => t.type === 'expense').reduce((sum, t) => sum + t.amount, 0)
    const gross = txGross + recTotals.income
    const expense = txExpense + recTotals.expense
    const net = gross - expense
    const margin = gross === 0 ? 0 : (net / gross) * 100
    const newPatients = new Set(filteredAppointments.map((a) => a.patient_name)).size
    const retention = filteredAppointments.length === 0 ? 0 : ((filteredAppointments.length - newPatients) / filteredAppointments.length) * 100
    const ticket = filteredAppointments.length === 0 ? 0 : txGross / filteredAppointments.length
    const conversion = filteredAppointments.length === 0 ? 0 : (filteredAppointments.filter((a) => a.status === 'concluida').length / filteredAppointments.length) * 100
    const occupation = filteredAppointments.length === 0 ? 0 : (filteredAppointments.filter((a) => a.status !== 'cancelada').length / filteredAppointments.length) * 100

    const prevTransactions = (data?.transactions ?? []).filter((row) =>
      isWithinInterval(parseISO(row.transaction_date), previousInterval)
    )
    const prevRecTotals = sumRecurrencesInPeriod(
      data?.recurrences ?? [],
      previousInterval.start,
      previousInterval.end
    )
    const prevTxGross = prevTransactions.filter((t) => t.type === 'income').reduce((sum, t) => sum + t.amount, 0)
    const prevTxExpense = prevTransactions.filter((t) => t.type === 'expense').reduce((sum, t) => sum + t.amount, 0)
    const prevGross = prevTxGross + prevRecTotals.income
    const prevExpense = prevTxExpense + prevRecTotals.expense
    const prevNet = prevGross - prevExpense

    const prevAppointments = (data?.appointments ?? []).filter((row) =>
      isWithinInterval(parseISO(row.starts_at), previousInterval)
    )
    const prevPatients = new Set(prevAppointments.map((a) => a.patient_name)).size
    const prevTicket = prevAppointments.length === 0 ? 0 : prevTxGross / prevAppointments.length
    const prevOccupation =
      prevAppointments.length === 0
        ? 0
        : (prevAppointments.filter((a) => a.status !== 'cancelada').length / prevAppointments.length) * 100

    const incomeSeries = revenueOverTime.map((p) => p.income)
    const expenseSeries = revenueOverTime.map((p) => p.expense)
    const netSeries = revenueOverTime.map((p) => p.net)
    const consultasSeries = revenueOverTime.map((p) => p.consultas)
    const ticketSeries = revenueOverTime.map((p) => (p.consultas === 0 ? 0 : p.income / p.consultas))

    return [
      {
        label: 'Faturamento Bruto',
        value: formatCurrency(gross),
        delta: formatDelta(gross, prevGross),
        trend: buildTrendFromSeries(incomeSeries),
        tooltip: 'Receita no período: transações lançadas + recorrências ativas.',
      },
      {
        label: 'Lucro Líquido',
        value: formatCurrency(net),
        delta:
          gross === 0
            ? formatDelta(net, prevNet)
            : `${margin.toFixed(1)}% margem`,
        trend: buildTrendFromSeries(netSeries),
        tooltip: 'Receita menos despesas (inclui recorrências no período).',
      },
      {
        label: 'Despesas',
        value: formatCurrency(expense),
        delta:
          gross === 0
            ? formatDelta(expense, prevExpense)
            : `${((expense / gross) * 100).toFixed(1)}% da receita`,
        trend: buildTrendFromSeries(expenseSeries),
        tooltip: 'Despesas lançadas + recorrências de despesa no período.',
      },
      {
        label: 'Novos Pacientes',
        value: `${newPatients}`,
        delta:
          filteredAppointments.length === 0
            ? formatDelta(newPatients, prevPatients)
            : `${retention.toFixed(1)}% retenção`,
        trend: buildTrendFromSeries(consultasSeries),
        tooltip: 'Pacientes únicos no período.',
      },
      {
        label: 'Ticket Médio',
        value: formatCurrency(ticket),
        delta:
          filteredAppointments.length === 0
            ? formatDelta(ticket, prevTicket)
            : `${conversion.toFixed(1)}% conversão`,
        trend: buildTrendFromSeries(ticketSeries),
        tooltip: 'Faturamento transacional dividido por consultas (sem recorrências).',
      },
      {
        label: 'Ocupação da Agenda',
        value: `${occupation.toFixed(1)}%`,
        delta:
          filteredAppointments.length === 0
            ? formatDelta(occupation, prevOccupation, '%')
            : `${filteredAppointments.filter((a) => a.status === 'cancelada').length} canceladas`,
        trend: buildTrendFromSeries(consultasSeries),
        tooltip: 'Proporção de slots utilizados.',
      },
    ]
  }, [
    data?.appointments,
    data?.recurrences,
    data?.transactions,
    filteredAppointments,
    filteredTransactions,
    interval.end,
    interval.start,
    previousInterval,
    revenueOverTime,
  ])

  const charts = useMemo(() => {

    const doctorMap = new Map<string, { revenue: number; consultas: number; concluida: number; cancelada: number }>()
    filteredAppointments.forEach((item) => {
      const current = doctorMap.get(item.doctor_name) ?? { revenue: 0, consultas: 0, concluida: 0, cancelada: 0 }
      current.consultas += 1
      if (item.status === 'concluida') current.concluida += 1
      if (item.status === 'cancelada') current.cancelada += 1
      const appointmentRevenue = filteredTransactions
        .filter((tx) => tx.description.toLowerCase().includes(item.patient_name.toLowerCase()) && tx.type === 'income')
        .reduce((sum, tx) => sum + tx.amount, 0)
      current.revenue += appointmentRevenue
      doctorMap.set(item.doctor_name, current)
    })
    const doctorPerformance = [...doctorMap.entries()].map(([name, value]) => ({
      name,
      faturamento: value.revenue,
      consultas: value.consultas,
      retorno: value.consultas === 0 ? 0 : (value.concluida / value.consultas) * 100,
      cancelamentos: value.cancelada,
    }))

    const patientStats = [
      {
        name: 'Novos',
        value: new Set(filteredAppointments.map((a) => a.patient_name)).size,
      },
      {
        name: 'Recorrentes',
        value: Math.max(filteredAppointments.length - new Set(filteredAppointments.map((a) => a.patient_name)).size, 0),
      },
      {
        name: 'Abandonos',
        value: filteredAppointments.filter((a) => a.status === 'cancelada').length,
      },
    ]

    const heatmap = Array.from({ length: 7 }).map((_, weekDay) =>
      Array.from({ length: 8 }).map((__, hourBlock) => {
        const hour = 8 + hourBlock * 2
        const count = filteredAppointments.filter((a) => {
          const date = parseISO(a.starts_at)
          return date.getDay() === weekDay && date.getHours() >= hour && date.getHours() < hour + 2
        }).length
        return { weekDay, hour, count }
      })
    )

    return { revenueOverTime, doctorPerformance, patientStats, heatmap }
  }, [filteredAppointments, filteredTransactions, revenueOverTime])

  const insights = useMemo<DashboardInsight[]>(() => {
    const recTotals = sumRecurrencesInPeriod(data?.recurrences ?? [], interval.start, interval.end)
    const txGross = filteredTransactions.filter((t) => t.type === 'income').reduce((sum, t) => sum + t.amount, 0)
    const gross = txGross + recTotals.income
    const prevRecTotals = sumRecurrencesInPeriod(
      data?.recurrences ?? [],
      previousInterval.start,
      previousInterval.end
    )
    const prevTxGross = (data?.transactions ?? [])
      .filter((row) => isWithinInterval(parseISO(row.transaction_date), previousInterval))
      .filter((row) => row.type === 'income')
      .reduce((sum, row) => sum + row.amount, 0)
    const prevGross = prevTxGross + prevRecTotals.income
    const delta = prevGross === 0 ? 0 : ((gross - prevGross) / prevGross) * 100

    const byWeekday = new Map<number, number>()
    filteredAppointments.forEach((a) => {
      const d = parseISO(a.starts_at).getDay()
      byWeekday.set(d, (byWeekday.get(d) ?? 0) + 1)
    })
    const weakestDay = [...byWeekday.entries()].sort((a, b) => a[1] - b[1])[0]
    const bestDoctor = charts.doctorPerformance.sort((a, b) => b.retorno - a.retorno)[0]

    return [
      {
        id: 'profit',
        title: delta < 0 ? 'Lucro em queda no período' : 'Lucro estável no período',
        description: `Variação de ${delta.toFixed(1)}% em relação ao período anterior.`,
        priority: delta < -10 ? 'high' : 'medium',
        score: Math.max(40 + delta, 10),
        cta: 'Revisar mix de serviços',
      },
      {
        id: 'weekday',
        title: 'Ocupação por dia da semana',
        description: weakestDay ? `Dia com menor ocupação: ${['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'][weakestDay[0]]}.` : 'Sem dados de ocupação.',
        priority: 'medium',
        score: 68,
        cta: 'Criar campanha no dia fraco',
      },
      {
        id: 'doctor',
        title: 'Melhor performance médica',
        description: bestDoctor
          ? `${bestDoctor.name} possui maior taxa de conversão (${bestDoctor.retorno.toFixed(1)}%).`
          : 'Sem dados de médicos para análise.',
        priority: 'low',
        score: 82,
        cta: 'Replicar estratégia de atendimento',
      },
    ]
  }, [
    charts.doctorPerformance,
    data?.recurrences,
    data?.transactions,
    filteredAppointments,
    filteredTransactions,
    interval.end,
    interval.start,
    previousInterval,
  ])

  const totalTransactions = data?.transactions.length ?? 0
  const recTotalsPeriod = sumRecurrencesInPeriod(data?.recurrences ?? [], interval.start, interval.end)
  const hasFinancialDataInPeriod =
    filteredTransactions.length > 0 || recTotalsPeriod.income + recTotalsPeriod.expense > 0
  const hasFinancialDataAnywhere = totalTransactions > 0 || (data?.recurrences?.length ?? 0) > 0

  return {
    loading,
    error,
    viewMode,
    setViewMode,
    filters,
    setFilters,
    refresh,
    interval,
    dayMetrics,
    analyticsMetrics,
    insights,
    charts,
    filteredAppointments,
    filteredTransactions,
    hasFinancialDataInPeriod,
    hasFinancialDataAnywhere,
  }
}
