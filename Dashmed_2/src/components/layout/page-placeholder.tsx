import type { LucideIcon } from 'lucide-react'

interface PagePlaceholderProps {
  icon: LucideIcon
  title: string
  description: string
  upcoming?: string
}

export function PagePlaceholder({
  icon: Icon,
  title,
  description,
  upcoming,
}: PagePlaceholderProps) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 p-10 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <Icon className="h-7 w-7" />
      </div>
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="max-w-md text-sm text-muted-foreground">{description}</p>
      </div>
      {upcoming && (
        <div className="rounded-md border bg-card px-3 py-1.5 text-xs text-muted-foreground">
          🚧 {upcoming}
        </div>
      )}
    </div>
  )
}
