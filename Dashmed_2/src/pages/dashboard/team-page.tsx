import { useState } from 'react'
import {
  Loader2,
  MailPlus,
  Shield,
  UserMinus,
  Users,
  type LucideIcon,
} from 'lucide-react'

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from '@/components/ui/avatar'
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
import {
  loadWorkspaces,
  useActiveWorkspace,
} from '@/hooks/use-workspaces'
import { useWorkspaceMembers } from '@/hooks/use-workspace-members'
import { supabase } from '@/lib/supabase'
import type { WorkspaceRole } from '@/types/database'

function roleLabelPt(role: WorkspaceRole): string {
  if (role === 'owner') return 'Dono'
  if (role === 'admin') return 'Administrador'
  return 'Membro'
}

function inviteErrorMessage(code: string): string {
  switch (code) {
    case 'empty_email':
      return 'Indique um e-mail.'
    case 'not_admin':
      return 'Só donos e administradores podem convidar.'
    case 'invalid_role':
      return 'Papel inválido.'
    case 'user_not_found':
      return 'Não existe conta registada com esse e-mail neste projeto.'
    case 'cannot_invite_self':
      return 'Não pode convidar-se a si próprio.'
    case 'target_is_owner':
      return 'Esta pessoa já é a dona do workspace.'
    case 'workspace_not_found':
      return 'Workspace inválido.'
    default:
      return 'Não foi possível convidar.'
  }
}

function displayName(member: {
  user_id: string
  profile: { full_name: string | null; avatar_url: string | null } | null
}) {
  const n = member.profile?.full_name?.trim()
  if (n) return n
  return `Utilizador ${member.user_id.slice(0, 8)}`
}

export function TeamPage() {
  const { user } = useAuth()
  const workspace = useActiveWorkspace()
  const { members, loading, error, reload } = useWorkspaceMembers(workspace?.id)

  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<'admin' | 'member'>('member')
  const [inviteBusy, setInviteBusy] = useState(false)
  const [actionMsg, setActionMsg] = useState<string | null>(null)
  const [actionErr, setActionErr] = useState<string | null>(null)
  const [rowBusyId, setRowBusyId] = useState<string | null>(null)

  const canManage =
    workspace?.role === 'owner' || workspace?.role === 'admin'

  async function refreshWorkspacesIfSelf(targetUserId: string) {
    if (user?.id === targetUserId) {
      await loadWorkspaces(user.id)
    }
  }

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault()
    if (!workspace || !inviteEmail.trim()) return

    setInviteBusy(true)
    setActionErr(null)
    setActionMsg(null)

    const { data, error: rpcErr } = await supabase.rpc(
      'invite_workspace_member_by_email',
      {
        p_workspace_id: workspace.id,
        p_email: inviteEmail.trim(),
        p_role: inviteRole as WorkspaceRole,
      }
    )

    setInviteBusy(false)

    if (rpcErr) {
      setActionErr(rpcErr.message)
      return
    }

    const result = data as { ok?: boolean; error?: string } | null
    if (!result?.ok) {
      setActionErr(inviteErrorMessage(result?.error ?? 'unknown'))
      return
    }

    setActionMsg('Membro adicionado ao workspace.')
    setInviteEmail('')
    await reload()
  }

  async function handleRoleChange(userId: string, next: 'admin' | 'member') {
    if (!workspace) return
    setRowBusyId(userId)
    setActionErr(null)
    setActionMsg(null)

    const { error: upErr } = await supabase
      .from('workspace_members')
      .update({ role: next })
      .eq('workspace_id', workspace.id)
      .eq('user_id', userId)

    setRowBusyId(null)

    if (upErr) {
      setActionErr(upErr.message)
      return
    }

    setActionMsg('Papel atualizado.')
    await reload()
  }

  async function handleRemoveMember(userId: string) {
    if (!workspace) return
    setRowBusyId(userId)
    setActionErr(null)
    setActionMsg(null)

    const { error: delErr } = await supabase
      .from('workspace_members')
      .delete()
      .eq('workspace_id', workspace.id)
      .eq('user_id', userId)

    setRowBusyId(null)

    if (delErr) {
      setActionErr(delErr.message)
      return
    }

    setActionMsg(
      userId === user?.id
        ? 'Saiu deste workspace.'
        : 'Membro removido.'
    )
    await refreshWorkspacesIfSelf(userId)
    await reload()
  }

  if (!workspace) {
    return (
      <div className="flex items-center justify-center p-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 pb-10 sm:p-6 lg:p-8">
      <PageIntro
        icon={Users}
        title="Equipe"
        description="Convide contas existentes por e-mail e defina administradores ou membros. O convidado precisa já ter feito signup no Dashmed."
      />

      {actionMsg && (
        <div className="rounded-lg border border-primary/30 bg-primary/5 px-4 py-2 text-sm">
          {actionMsg}
        </div>
      )}
      {actionErr && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-2 text-sm text-destructive">
          {actionErr}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-2 text-sm text-destructive">
          {error}
        </div>
      )}

      {canManage && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <MailPlus className="h-5 w-5 text-muted-foreground" />
              Convidar por e-mail
            </CardTitle>
            <CardDescription>
              O e-mail tem de corresponder a uma conta já criada (mesmo projeto
              Supabase Auth).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleInvite} className="flex flex-col gap-4 sm:flex-row sm:items-end">
              <div className="min-w-0 flex-1 space-y-2">
                <Label htmlFor="invite-email">E-mail</Label>
                <Input
                  id="invite-email"
                  type="email"
                  autoComplete="off"
                  placeholder="colega@empresa.com"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  disabled={inviteBusy}
                />
              </div>
              <div className="w-full space-y-2 sm:w-44">
                <Label htmlFor="invite-role">Papel</Label>
                <select
                  id="invite-role"
                  value={inviteRole}
                  disabled={inviteBusy}
                  onChange={(e) =>
                    setInviteRole(e.target.value as 'admin' | 'member')
                  }
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <option value="member">Membro</option>
                  <option value="admin">Administrador</option>
                </select>
              </div>
              <Button type="submit" disabled={inviteBusy || !inviteEmail.trim()}>
                {inviteBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <MailPlus className="h-4 w-4" />
                )}
                Convidar
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Shield className="h-5 w-5 text-muted-foreground" />
            Membros ({members.length})
          </CardTitle>
          <CardDescription>
            O dono do workspace não pode ser removido nem ter o papel alterado
            por aqui.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-0 p-0">
          {loading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <ul className="divide-y">
              {members.map((m) => {
                const isSelf = m.user_id === user?.id
                const isOwnerRow = m.role === 'owner'
                const busy = rowBusyId === m.user_id

                return (
                  <li
                    key={m.user_id}
                    className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar className="h-10 w-10">
                        <AvatarImage
                          src={m.profile?.avatar_url ?? undefined}
                          alt=""
                        />
                        <AvatarFallback>
                          {displayName(m)
                            .slice(0, 2)
                            .toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="truncate font-medium leading-tight">
                          {displayName(m)}
                          {isSelf && (
                            <span className="ml-2 text-xs font-normal text-muted-foreground">
                              (você)
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {roleLabelPt(m.role)}
                          {m.joined_at && (
                            <>
                              <span className="mx-1">·</span>
                              desde{' '}
                              {new Date(m.joined_at).toLocaleDateString('pt-BR')}
                            </>
                          )}
                        </p>
                      </div>
                    </div>

                    {canManage && !isOwnerRow && (
                      <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                        <select
                          value={m.role === 'admin' ? 'admin' : 'member'}
                          disabled={busy}
                          onChange={(e) =>
                            void handleRoleChange(
                              m.user_id,
                              e.target.value as 'admin' | 'member'
                            )
                          }
                          className="flex h-9 rounded-md border border-input bg-transparent px-2 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                        >
                          <option value="member">Membro</option>
                          <option value="admin">Administrador</option>
                        </select>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busy}
                          onClick={() => void handleRemoveMember(m.user_id)}
                          className="gap-1 text-destructive hover:bg-destructive/10 hover:text-destructive"
                        >
                          {busy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <UserMinus className="h-3.5 w-3.5" />
                          )}
                          {isSelf ? 'Sair' : 'Remover'}
                        </Button>
                      </div>
                    )}

                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function PageIntro({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon
  title: string
  description: string
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2">
        <Icon className="h-8 w-8 text-muted-foreground" />
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      </div>
      <p className="text-sm text-muted-foreground">{description}</p>
    </div>
  )
}
