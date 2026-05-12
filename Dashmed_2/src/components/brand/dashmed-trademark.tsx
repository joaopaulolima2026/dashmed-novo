import { DashmedMonogram } from '@/components/brand/dashmed-monogram'
import { cn } from '@/lib/utils'

interface DashmedTrademarkBannerProps {
  className?: string
}

/**
 * Marca completa em telas públicas: monograma + wordmark.
 * Contêiner e cores de texto alternam com tema claro / escuro.
 */
export function DashmedTrademarkBanner({ className }: DashmedTrademarkBannerProps) {
  return (
    <div
      className={cn(
        'flex w-full items-center justify-center gap-3 rounded-2xl border px-6 py-4 shadow-sm sm:gap-4 sm:px-7 sm:py-5',
        'border-slate-200/90 bg-gradient-to-br from-white via-slate-50/80 to-white',
        'dark:border-white/[0.08] dark:from-[#070b14] dark:via-[#0c1524] dark:to-[#050a10]',
        'dark:shadow-[0_14px_46px_-14px_rgba(0,0,0,0.55)] dark:ring-1 dark:ring-white/[0.06]',
        className
      )}
    >
      <DashmedMonogram className="h-10 w-10 sm:h-[2.75rem] sm:w-[2.75rem]" />
      <div className="min-w-0 text-left">
        <p className="text-[1.375rem] font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
          DashMed
        </p>
      </div>
    </div>
  )
}
