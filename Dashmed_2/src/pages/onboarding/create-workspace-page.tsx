import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Loader2 } from 'lucide-react'

import { DashmedTrademarkBanner } from '@/components/brand/dashmed-trademark'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/hooks/use-auth'
import { loadWorkspaces } from '@/hooks/use-workspaces'
import { supabase } from '@/lib/supabase'
import { generateSlug } from '@/lib/utils'
import { useWorkspaceStore } from '@/stores/workspace-store'

export function CreateWorkspacePage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const setActiveWorkspace = useWorkspaceStore((s) => s.setActiveWorkspace)

  const [name, setName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!user) return

    setLoading(true)
    setError(null)

    const slug = generateSlug(name)
    const { data, error: insertError } = await supabase
      .from('workspaces')
      .insert({ name: name.trim(), slug, owner_id: user.id })
      .select()
      .single()

    if (insertError || !data) {
      setError(insertError?.message ?? 'Não foi possível criar o workspace.')
      setLoading(false)
      return
    }

    await loadWorkspaces(user.id)
    setActiveWorkspace(data.id)
    navigate('/', { replace: true })
  }

  return (
    <main className="flex min-h-svh items-center justify-center bg-background p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="flex justify-center px-2">
          <DashmedTrademarkBanner className="mx-auto w-full max-w-md" />
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Crie seu primeiro workspace</CardTitle>
            <CardDescription>
              O workspace é o ambiente do seu negócio dentro do Dashmed. Você
              poderá convidar membros e personalizar a marca depois.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="workspace-name">Nome do workspace</Label>
                <Input
                  id="workspace-name"
                  placeholder="Ex.: Clínica Dashmed"
                  required
                  minLength={2}
                  maxLength={60}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={loading}
                  autoFocus
                />
                <p className="text-xs text-muted-foreground">
                  Pode ser o nome da sua empresa, marca ou time.
                </p>
              </div>

              {error && (
                <div className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {error}
                </div>
              )}

              <Button type="submit" className="w-full" disabled={loading}>
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Criar workspace
              </Button>
            </form>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-muted-foreground">
          Conectado como <span className="font-medium">{user?.email}</span>
          <span className="mx-1.5">·</span>
          <button
            type="button"
            onClick={() => supabase.auth.signOut()}
            className="font-medium text-foreground hover:underline"
          >
            Sair
          </button>
        </p>
      </div>
    </main>
  )
}
