/**
 * Assets em `public/brand/` (cópias estáveis dos arquivos na pasta `/logo` na raiz).
 * Login e telas públicas: componente `DashmedTrademarkBanner` (SVG + wordmark).
 * Dentro do app, `dashboardLogoSrc` alterna URL do workspace; fallback usa `DASHMED_DEFAULT_MARK_SRC`
 * só para deteção — o UI renderiza `DashmedMonogram` em vez do PNG.
 */

/** Deteção de fallback Dashmed (sidebar/switcher); ícone real: `DashmedMonogram` */
export const DASHMED_DEFAULT_MARK_SRC = '/brand/dashmed-mark.png'

export function dashboardLogoSrc(workspaceLogoUrl: string | null | undefined): string {
  const trimmed = workspaceLogoUrl?.trim()
  return trimmed ? trimmed : DASHMED_DEFAULT_MARK_SRC
}

/** Mesmo caminho que `dashboardLogoSrc` devolve quando não há logo do workspace. */
export function isDefaultDashmedMark(src: string): boolean {
  if (!src) return false
  return src === DASHMED_DEFAULT_MARK_SRC || src.endsWith('/dashmed-mark.png')
}
