import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export function MeetingModal({
  open,
  onClose,
  onSubmit,
}: {
  open: boolean
  onClose: () => void
  onSubmit: (payload: {
    title: string
    participants: string[]
    starts_at: string
    duration_minutes: number
    description: string
  }) => Promise<void>
}) {
  const [title, setTitle] = useState('')
  const [participants, setParticipants] = useState('')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [duration, setDuration] = useState(30)
  const [description, setDescription] = useState('')
  const [error, setError] = useState<string | null>(null)

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px] dark:bg-black/60">
      <div className="w-full max-w-xl rounded-2xl border border-border bg-card p-4 shadow-lg">
        <h3 className="text-lg font-semibold text-foreground">Nova Reunião</h3>
        <div className="mt-3 grid gap-2 md:grid-cols-2">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Título"
          />
          <Input
            value={participants}
            onChange={(e) => setParticipants(e.target.value)}
            placeholder="Participantes (separados por vírgula)"
          />
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          <Input
            type="number"
            min={10}
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
          />
        </div>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Descrição"
          className="mt-2 h-20 w-full rounded-lg border border-input bg-background p-2 text-sm text-foreground shadow-sm"
        />
        {error && <p className="mt-2 text-xs text-destructive">{error}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} className="text-muted-foreground">
            Cancelar
          </Button>
          <Button
            className="bg-primary text-primary-foreground hover:bg-primary/90"
            onClick={async () => {
              if (!title || !date || !time) {
                setError('Preencha os campos obrigatórios.')
                return
              }
              setError(null)
              await onSubmit({
                title,
                participants: participants
                  .split(',')
                  .map((item) => item.trim())
                  .filter(Boolean),
                starts_at: new Date(`${date}T${time}:00`).toISOString(),
                duration_minutes: duration,
                description,
              })
              onClose()
            }}
          >
            Salvar reunião
          </Button>
        </div>
      </div>
    </div>
  )
}
