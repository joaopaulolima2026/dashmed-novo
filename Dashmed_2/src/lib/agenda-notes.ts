/** Prefixo opcional na linha de `notes`: `Tel: (11) 99999-9999` */

export function extractTelFromNotes(notes: string | null | undefined): string {
  if (!notes?.trim()) return ''
  for (const line of notes.split('\n')) {
    const m = line.trim().match(/^Tel:\s*(.+)$/i)
    if (m?.[1]) return m[1].trim()
  }
  return ''
}

export function stripTelFromNotes(notes: string | null | undefined): string {
  if (!notes?.trim()) return ''
  return notes
    .split('\n')
    .filter((line) => !/^Tel:\s*/i.test(line.trim()))
    .join('\n')
    .trim()
}

export function mergeTelIntoNotes(phone: string, observation: string): string {
  const tel = phone.trim()
  const obs = observation.trim()
  const lines: string[] = []
  if (tel) lines.push(`Tel: ${tel}`)
  if (obs) lines.push(obs)
  return lines.join('\n')
}

export function appendNoteLinePreserveTel(notes: string | null | undefined, line: string): string {
  const tel = extractTelFromNotes(notes)
  const body = stripTelFromNotes(notes ?? '')
  const combined = [body.trim(), line.trim()].filter(Boolean).join('\n')
  return mergeTelIntoNotes(tel, combined)
}

/** Linha opcional nas `notes`: `ValorEstimado: 950.00` (fallback quando a coluna SQL não existe). */
export function stripValorEstimadoFromNotes(notes: string | null | undefined): string {
  if (!notes?.trim()) return ''
  return notes
    .split('\n')
    .filter((line) => !/^ValorEstimado:\s*[\d.]+\s*$/i.test(line.trim()))
    .join('\n')
    .trim()
}

export function extractValorEstimadoFromNotes(notes: string | null | undefined): number {
  if (!notes?.trim()) return 0
  let best = 0
  for (const line of notes.split('\n')) {
    const m = line.trim().match(/^ValorEstimado:\s*([\d.]+)\s*$/i)
    if (!m?.[1]) continue
    const n = Number.parseFloat(m[1])
    if (Number.isFinite(n)) best = Math.max(best, n)
  }
  return best
}

export function mergeValorEstimadoIntoNotes(notes: string | null | undefined, amount: number): string {
  const base = stripValorEstimadoFromNotes(notes ?? '').trim()
  if (!amount || amount <= 0) return base
  const line = `ValorEstimado: ${amount.toFixed(2)}`
  return base ? `${base}\n${line}` : line
}

/** Texto final de `notes` ao salvar o modal (Tel + observações + valor estimado embutido). */
export function buildAppointmentNotesForPersist(phone: string, observations: string, estimatedAmount: number): string {
  const obs = stripValorEstimadoFromNotes(observations).trim()
  const withTel = mergeTelIntoNotes(phone, obs)
  return mergeValorEstimadoIntoNotes(withTel, estimatedAmount)
}
