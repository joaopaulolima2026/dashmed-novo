import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import type { MedicalAppointment, MedicalMeeting } from '@/types/agenda'

export function AgendaCalendar({
  selectedDate,
  appointments,
  meetings,
  onSelectDate,
}: {
  selectedDate: Date
  appointments: MedicalAppointment[]
  meetings: MedicalMeeting[]
  onSelectDate: (value: Date) => void
}) {
  const [monthCursor, setMonthCursor] = useState(startOfMonth(selectedDate))

  useEffect(() => {
    setMonthCursor(startOfMonth(selectedDate))
  }, [selectedDate])

  const monthDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(monthCursor), { weekStartsOn: 0 })
    const end = endOfWeek(endOfMonth(monthCursor), { weekStartsOn: 0 })
    return eachDayOfInterval({ start, end })
  }, [monthCursor])

  return (
    <div className="rounded-2xl border border-border bg-card/80 p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          className="rounded-lg p-1 text-muted-foreground transition hover:bg-muted hover:text-foreground"
          onClick={() => setMonthCursor((prev) => subMonths(prev, 1))}
          aria-label="Mês anterior"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <h3 className="font-medium capitalize text-foreground">{format(monthCursor, 'MMMM yyyy')}</h3>
        <button
          type="button"
          className="rounded-lg p-1 text-muted-foreground transition hover:bg-muted hover:text-foreground"
          onClick={() => setMonthCursor((prev) => addMonths(prev, 1))}
          aria-label="Próximo mês"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="mb-2 grid grid-cols-7 text-center text-xs text-muted-foreground">
        {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {monthDays.map((day) => {
          const dayAppointments = appointments.filter((a) => isSameDay(new Date(a.starts_at), day))
          const dayMeetings = meetings.filter((m) => isSameDay(new Date(m.starts_at), day))
          return (
            <button
              key={day.toISOString()}
              type="button"
              onClick={() => onSelectDate(day)}
              className={`relative flex h-11 flex-col items-center justify-center rounded-lg text-sm transition ${
                isSameDay(day, selectedDate)
                  ? 'bg-primary text-primary-foreground shadow-md shadow-primary/25'
                  : isToday(day)
                    ? 'border border-primary/50 text-primary hover:bg-muted'
                    : isSameMonth(day, monthCursor)
                      ? 'text-foreground hover:bg-muted'
                      : 'text-muted-foreground/70 hover:bg-muted/50'
              }`}
            >
              {format(day, 'd')}
              {(dayAppointments.length > 0 || dayMeetings.length > 0) && (
                <span className="absolute bottom-1 flex justify-center gap-0.5">
                  {dayAppointments.length > 0 ? (
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                        isSameDay(day, selectedDate) ? 'bg-primary-foreground' : 'bg-primary'
                      }`}
                      title="Consultas"
                    />
                  ) : null}
                  {dayMeetings.length > 0 ? (
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-violet-500" title="Reuniões" />
                  ) : null}
                </span>
              )}
            </button>
          )
        })}
      </div>

      <div className="mt-4 space-y-2">
        <button
          type="button"
          className="w-full rounded-lg border border-border bg-background py-2 text-xs text-muted-foreground transition hover:bg-muted hover:text-foreground"
          onClick={() => {
            const today = new Date()
            setMonthCursor(startOfMonth(today))
            onSelectDate(today)
          }}
        >
          Ir para Hoje
        </button>
        <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center text-[10px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" /> consultas
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-violet-500" /> reuniões
          </span>
        </p>
      </div>
    </div>
  )
}
