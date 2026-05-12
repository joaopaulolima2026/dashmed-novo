import { addDays, format, isSameDay } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { ChevronLeft, ChevronRight } from 'lucide-react'

export function AgendaDayNavigator({
  selectedDate,
  onSelectDate,
}: {
  selectedDate: Date
  onSelectDate: (d: Date) => void
}) {
  const today = new Date()

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card/80 px-4 py-3 shadow-sm">
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label="Dia anterior"
          className="rounded-lg p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground"
          onClick={() => onSelectDate(addDays(selectedDate, -1))}
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <button
          type="button"
          aria-label="Próximo dia"
          className="rounded-lg p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground"
          onClick={() => onSelectDate(addDays(selectedDate, 1))}
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
      <p className="min-w-0 flex-1 text-center text-base font-semibold capitalize text-foreground sm:text-lg">
        {format(selectedDate, "EEEE, d 'de' MMMM yyyy", { locale: ptBR })}
      </p>
      <button
        type="button"
        disabled={isSameDay(selectedDate, today)}
        className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
        onClick={() => onSelectDate(today)}
      >
        Hoje
      </button>
    </div>
  )
}
