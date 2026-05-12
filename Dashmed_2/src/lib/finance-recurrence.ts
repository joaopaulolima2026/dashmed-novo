import {
  addMonths,
  endOfDay,
  getDaysInMonth,
  isWithinInterval,
  setDate,
  startOfMonth,
} from 'date-fns'

import type { FinanceRecurrence } from '@/types/finance'

/** Quantas vezes a recorrência “cai” no calendário dentro do intervalo [start, end]. */
export function countRecurrenceOccurrencesInRange(
  dayOfMonth: number,
  rangeStart: Date,
  rangeEnd: Date
): number {
  const interval = { start: rangeStart, end: rangeEnd }
  let count = 0
  let monthCursor = startOfMonth(rangeStart)
  const lastMonth = startOfMonth(rangeEnd)
  while (monthCursor <= lastMonth) {
    const dim = getDaysInMonth(monthCursor)
    const d = Math.min(Math.max(dayOfMonth, 1), dim)
    const hit = setDate(monthCursor, d)
    if (isWithinInterval(hit, interval)) {
      count += 1
    }
    monthCursor = addMonths(monthCursor, 1)
  }
  return count
}

/** Soma de receitas e despesas das recorrências ativas no período (valor × ocorrências). */
export function sumRecurrencesInPeriod(
  recurrences: FinanceRecurrence[],
  rangeStart: Date,
  rangeEnd: Date
): { income: number; expense: number } {
  const end = endOfDay(rangeEnd)
  let income = 0
  let expense = 0
  for (const r of recurrences) {
    if (!r.is_active) continue
    const hits = countRecurrenceOccurrencesInRange(r.day_of_month, rangeStart, end)
    if (hits === 0) continue
    const amt = Number(r.amount) * hits
    if (r.type === 'income') income += amt
    else expense += amt
  }
  return { income, expense }
}

/** Saldo mensal esperado só com recorrências ativas (1x cada por mês). */
export function monthlyRecurringNet(recurrences: FinanceRecurrence[]): number {
  return recurrences
    .filter((r) => r.is_active)
    .reduce((acc, r) => {
      const v = Number(r.amount)
      return r.type === 'income' ? acc + v : acc - v
    }, 0)
}

/** Valores de recorrências ativas num dia de calendário específico (vencimento nesse dia). */
export function recurrenceAmountsOnDate(
  recurrences: FinanceRecurrence[],
  day: Date
): { income: number; expense: number } {
  const dim = getDaysInMonth(day)
  const d = day.getDate()
  let income = 0
  let expense = 0
  for (const r of recurrences) {
    if (!r.is_active) continue
    const scheduled = Math.min(Math.max(r.day_of_month, 1), dim)
    if (scheduled !== d) continue
    const amt = Number(r.amount)
    if (r.type === 'income') income += amt
    else expense += amt
  }
  return { income, expense }
}
