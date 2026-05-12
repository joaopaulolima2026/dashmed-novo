/** Normaliza e valida cor hex (#rgb ou #rrggbb). */

export function normalizeHexColor(raw: string): string | null {
  let s = raw.trim()
  if (!s) return null
  if (!s.startsWith('#')) s = `#${s}`
  const reShort = /^#([0-9a-f]{3})$/i
  const reLong = /^#([0-9a-f]{6})$/i
  if (reShort.test(s)) {
    const [, h] = s.match(reShort) ?? []
    if (!h) return null
    const [r, g, b] = h.split('') as [string, string, string]
    s = `#${r}${r}${g}${g}${b}${b}`.toLowerCase()
  } else if (reLong.test(s)) {
    s = s.toLowerCase()
  } else {
    return null
  }
  return s
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const h = hex.slice(1)
  const n = Number.parseInt(h, 16)
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}

function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0')
  return `#${c(r)}${c(g)}${c(b)}`
}

/** Cor de texto com contraste legível sobre o primário. */
export function contrastForegroundOnPrimary(hex: string): string {
  const { r, g, b } = hexToRgb(hex)
  const yiq = (r * 299 + g * 587 + b * 114) / 1000
  return yiq >= 156 ? '#171717' : '#fafafa'
}

/** Primário um pouco mais claro quando o tema escuro está ativo. */
export function primaryForAppearance(hex: string, isDark: boolean): string {
  if (!isDark) return hex
  const { r, g, b } = hexToRgb(hex)
  const lift = (c: number) => c + (255 - c) * 0.14
  return rgbToHex(lift(r), lift(g), lift(b))
}
