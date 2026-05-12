export const WORKSPACE_LOGOS_BUCKET = 'workspace-logos' as const

/** Caminho no bucket a partir da URL pública do Supabase Storage. */
export function storageObjectPathFromPublicLogoUrl(
  publicUrl: string,
  supabaseUrl: string
): string | null {
  const root = supabaseUrl.replace(/\/$/, '')
  const prefix = `${root}/storage/v1/object/public/${WORKSPACE_LOGOS_BUCKET}/`
  if (!publicUrl.startsWith(prefix)) return null
  return publicUrl.slice(prefix.length)
}

const extByMime: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
}

export function extensionForImageMime(mime: string): string | null {
  return extByMime[mime] ?? null
}
