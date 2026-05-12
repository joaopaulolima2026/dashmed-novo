import { DashmedMonogram } from '@/components/brand/dashmed-monogram'
import { isDefaultDashmedMark } from '@/lib/dashmed-brand'
import { cn } from '@/lib/utils'

type MarkSize = 'sm' | 'md' | 'lg'

const FRAME: Record<MarkSize, { outer: string; padding: string }> = {
  sm: {
    outer: 'h-9 w-9 min-h-9 min-w-9',
    padding: 'p-1',
  },
  md: {
    outer: 'h-10 w-10 min-h-10 min-w-10',
    padding: 'p-1.5',
  },
  lg: {
    outer: 'h-12 w-12 min-h-12 min-w-12',
    padding: 'p-1.5',
  },
}

interface WorkspaceBrandMarkProps {
  src: string
  /** `sm` cabeçalho compacto · `md` switcher · `lg` sidebar */
  size?: MarkSize
  className?: string
}

/**
 * Logo no app: fallback Dashmed é vetor (`DashmedMonogram`) com moldura neutra em claro/escuro.
 * Logos do workspace continuam em `<img>`.
 */
export function WorkspaceBrandMark({ src, size = 'md', className }: WorkspaceBrandMarkProps) {
  const preset = FRAME[size]
  const useSvgDefault = isDefaultDashmedMark(src)

  if (useSvgDefault) {
    return (
      <span
        className={cn(
          'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-2xl transition-shadow',
          preset.outer,
          preset.padding,
          'border border-border/80 bg-background shadow-sm',
          'dark:border-border dark:bg-muted/25',
          className
        )}
      >
        <DashmedMonogram className="h-full w-full" />
      </span>
    )
  }

  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-2xl transition-shadow',
        preset.outer,
        preset.padding,
        'border border-border/80 bg-background shadow-sm',
        'dark:border-border dark:bg-muted/30',
        className
      )}
    >
      <img
        src={src}
        alt=""
        draggable={false}
        className="h-full w-full object-contain object-center select-none"
      />
    </span>
  )
}
