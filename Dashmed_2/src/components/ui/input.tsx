import * as React from 'react'

import { cn } from '@/lib/utils'

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          [
            'flex h-9 w-full rounded-md border px-3 py-1 text-sm shadow-sm transition-colors',
            'border-input bg-background/60 text-foreground',
            'placeholder:text-muted-foreground/80',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
            'disabled:cursor-not-allowed disabled:opacity-50',
            'file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground',
            // Dark theme: aumenta contraste do campo (fundo e borda).
            'dark:bg-muted/25 dark:border-border/70 dark:placeholder:text-muted-foreground/70',
            'hover:border-border/80 dark:hover:border-border',
          ].join(' '),
          className
        )}
        ref={ref}
        {...props}
      />
    )
  }
)
Input.displayName = 'Input'

export { Input }
