import { cn } from '@/lib/utils'
import { useId } from 'react'

interface DashmedMonogramProps {
  className?: string
  title?: string
}

/**
 * Monograma DM conforme o asset (sólido + gradiente diagonal).
 * Versão escura replica o gelo→azul sobre fundo escuro; na UI clara o gradiente escurece
 * para não “sumir” o topo sobre branco.
 */
export function DashmedMonogram({ className, title = 'DashMed' }: DashmedMonogramProps) {
  const rid = useId().replace(/:/g, '')
  const lightFill = `dashmed-fill-l-${rid}`
  const darkFill = `dashmed-fill-d-${rid}`

  return (
    <svg
      viewBox="0 0 52 56"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('shrink-0 select-none', className)}
      role="img"
      aria-label={title}
    >
      <title>{title}</title>

      {/* Tema claro */}
      <g className="dark:hidden">
        <defs>
          <linearGradient
            id={lightFill}
            x1="11"
            y1="13"
            x2="46"
            y2="47"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#7dd3fc" />
            <stop offset="42%" stopColor="#0284c7" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>
        </defs>
        {/* Haste com entalhe (evenodd) */}
        <path
          fill={`url(#${lightFill})`}
          fillRule="evenodd"
          d="M10.12 47.94L10.12 13.06L19.96 13.06L19.96 47.94L10.12 47.94ZM12.02 26.72L18.08 26.72L18.08 35.78L12.02 35.78L12.02 26.72Z"
        />
        {/* D: topo + lado curvo + soleira */}
        <path
          fill={`url(#${lightFill})`}
          d="M19.96 13.06L31.55 13.06C43.92 13.62 46.94 26.55 43.94 35.94C41.94 43.94 37.95 47.94 27.94 47.94L21.46 47.94L21.46 43.94L29.94 43.94C37.94 43.94 41.94 41.94 43.94 37.94C43.94 29.94 39.94 17.94 31.94 17.94L19.96 17.94L19.96 13.06Z"
        />
        {/* Pilar direito do M (mesmo gradiente do corpo) */}
        <path
          fill={`url(#${lightFill})`}
          d="M40.5 46.94L40.5 21.94L46.94 13.94L46.94 46.94L40.5 46.94Z"
        />
      </g>

      {/* Tema escuro */}
      <g className="hidden dark:block">
        <defs>
          <linearGradient
            id={darkFill}
            x1="11"
            y1="13"
            x2="46"
            y2="47"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#ecfeff" />
            <stop offset="38%" stopColor="#7dd3fc" />
            <stop offset="100%" stopColor="#0284c7" />
          </linearGradient>
        </defs>
        <path
          fill={`url(#${darkFill})`}
          fillRule="evenodd"
          d="M10.12 47.94L10.12 13.06L19.96 13.06L19.96 47.94L10.12 47.94ZM12.02 26.72L18.08 26.72L18.08 35.78L12.02 35.78L12.02 26.72Z"
        />
        <path
          fill={`url(#${darkFill})`}
          d="M19.96 13.06L31.55 13.06C43.92 13.62 46.94 26.55 43.94 35.94C41.94 43.94 37.95 47.94 27.94 47.94L21.46 47.94L21.46 43.94L29.94 43.94C37.94 43.94 41.94 41.94 43.94 37.94C43.94 29.94 39.94 17.94 31.94 17.94L19.96 17.94L19.96 13.06Z"
        />
        <path fill={`url(#${darkFill})`} d="M40.5 46.94L40.5 21.94L46.94 13.94L46.94 46.94L40.5 46.94Z" />
      </g>
    </svg>
  )
}
