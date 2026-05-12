/** Valor monetário em pt-BR → número (ex.: "R$ 950,00", "950,00"). */
export function parseBRLInput(raw: string): number {
  const t = raw.trim().replace(/^\s*R\$\s*/i, '').replace(/\s/g, '')
  if (!t) return 0
  const normalized = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t
  const n = Number.parseFloat(normalized)
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0
}

export function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
