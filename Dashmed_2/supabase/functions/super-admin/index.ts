// Super-admin actions: enable/disable IA por workspace, criar cliente novo (user + workspace).
//
// Autorização: o JWT do chamador é validado e o email precisa estar em SUPER_ADMIN_EMAILS
// (env var, comma-separated). Não roda anonimamente — a função NÃO usa --no-verify-jwt.
//
// Endpoints (POST):
//   { action: 'list_workspaces' }
//   { action: 'set_ai_enabled', workspace_id, enabled }
//   { action: 'create_customer', email, password, workspace_name, ai_enabled }
//
// Deploy:
//   supabase functions deploy super-admin
//   supabase secrets set SUPER_ADMIN_EMAILS=imperiustecnologia@gmail.com

import { createClient } from 'jsr:@supabase/supabase-js@2'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
const ADMIN_EMAILS = (Deno.env.get('SUPER_ADMIN_EMAILS') ?? '')
  .split(',')
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean)

const sb = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
})

function corsHeaders(): HeadersInit {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  }
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders() },
  })
}

async function authedSuperAdminEmail(req: Request): Promise<string | null> {
  const authHeader = req.headers.get('Authorization') ?? ''
  if (!authHeader.startsWith('Bearer ')) return null
  const token = authHeader.slice('Bearer '.length)
  const callerSb = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false },
  })
  const { data, error } = await callerSb.auth.getUser()
  if (error || !data?.user?.email) return null
  const email = data.user.email.toLowerCase()
  if (!ADMIN_EMAILS.includes(email)) return null
  return email
}

interface WorkspaceListItem {
  id: string
  name: string
  ai_enabled: boolean
  owner_email: string | null
  member_count: number
  created_at: string
}

async function listWorkspaces(): Promise<WorkspaceListItem[]> {
  const { data: workspaces } = await sb
    .from('workspaces')
    .select('id, name, ai_enabled, created_at')
    .order('created_at', { ascending: false })
  if (!workspaces) return []

  /* Resolve owner email + member count em paralelo. */
  const items = await Promise.all(
    workspaces.map(async (w) => {
      const { data: members } = await sb
        .from('workspace_members')
        .select('user_id, role')
        .eq('workspace_id', w.id)
      const owner = members?.find((m) => m.role === 'owner')
      let ownerEmail: string | null = null
      if (owner?.user_id) {
        const { data: u } = await sb.auth.admin.getUserById(owner.user_id as string)
        ownerEmail = u?.user?.email ?? null
      }
      return {
        id: w.id as string,
        name: w.name as string,
        ai_enabled: Boolean(w.ai_enabled),
        owner_email: ownerEmail,
        member_count: members?.length ?? 0,
        created_at: w.created_at as string,
      }
    })
  )
  return items
}

async function setAiEnabled(workspaceId: string, enabled: boolean): Promise<void> {
  const { error } = await sb
    .from('workspaces')
    .update({ ai_enabled: enabled })
    .eq('id', workspaceId)
  if (error) throw new Error(error.message)
}

interface AiGlobalSettings {
  enabled: boolean
  model: string
  temperature: number
  behavior_rules: string
}

async function getAiGlobalSettings(): Promise<AiGlobalSettings> {
  const { data, error } = await sb
    .from('ai_global_settings')
    .select('enabled, model, temperature, behavior_rules')
    .eq('id', 'global')
    .maybeSingle()
  if (error || !data) {
    return { enabled: true, model: 'gpt-4o', temperature: 0.5, behavior_rules: '' }
  }
  return {
    enabled: Boolean(data.enabled),
    model: (data.model as string) || 'gpt-4o',
    temperature: Number(data.temperature) || 0.5,
    behavior_rules: (data.behavior_rules as string | null) ?? '',
  }
}

async function setAiGlobalSettings(
  patch: Partial<AiGlobalSettings>,
  updatedBy: string
): Promise<AiGlobalSettings> {
  const update: Record<string, unknown> = { updated_by: updatedBy }
  if (typeof patch.enabled === 'boolean') update.enabled = patch.enabled
  if (typeof patch.model === 'string' && patch.model.trim()) update.model = patch.model.trim()
  if (typeof patch.temperature === 'number') {
    const t = Math.max(0, Math.min(1, patch.temperature))
    update.temperature = t
  }
  if (typeof patch.behavior_rules === 'string') update.behavior_rules = patch.behavior_rules
  const { error } = await sb.from('ai_global_settings').update(update).eq('id', 'global')
  if (error) throw new Error(error.message)
  return await getAiGlobalSettings()
}

interface CreateCustomerInput {
  email: string
  password: string
  workspace_name: string
  ai_enabled?: boolean
}

async function createCustomer(input: CreateCustomerInput): Promise<{
  user_id: string
  workspace_id: string
}> {
  /* 1. Cria user via Admin API (já confirma email — cliente recebe e-mail/senha por fora). */
  const { data: created, error: createErr } = await sb.auth.admin.createUser({
    email: input.email.trim().toLowerCase(),
    password: input.password,
    email_confirm: true,
  })
  if (createErr || !created?.user) throw new Error(createErr?.message ?? 'Falha ao criar usuário')
  const userId = created.user.id

  /* 2. Cria workspace. */
  const { data: ws, error: wsErr } = await sb
    .from('workspaces')
    .insert({
      name: input.workspace_name.trim() || 'Meu workspace',
      ai_enabled: Boolean(input.ai_enabled),
    })
    .select('id')
    .single()
  if (wsErr || !ws) {
    /* rollback do user pra não deixar lixo */
    await sb.auth.admin.deleteUser(userId).catch(() => {})
    throw new Error(wsErr?.message ?? 'Falha ao criar workspace')
  }

  /* 3. Vincula como owner. */
  const { error: memberErr } = await sb
    .from('workspace_members')
    .insert({ workspace_id: ws.id, user_id: userId, role: 'owner' })
  if (memberErr) {
    await sb.from('workspaces').delete().eq('id', ws.id).catch(() => {})
    await sb.auth.admin.deleteUser(userId).catch(() => {})
    throw new Error(memberErr.message)
  }

  return { user_id: userId, workspace_id: ws.id as string }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders() })
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405)

  const callerEmail = await authedSuperAdminEmail(req)
  if (!callerEmail) return json({ error: 'forbidden' }, 403)

  /* Pega user.id do super-admin chamador pra audit trail no updated_by. */
  const authHeader = req.headers.get('Authorization') ?? ''
  const callerToken = authHeader.startsWith('Bearer ') ? authHeader.slice('Bearer '.length) : ''
  const callerSb = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${callerToken}` } },
    auth: { persistSession: false },
  })
  const callerUserId = (await callerSb.auth.getUser()).data?.user?.id ?? ''

  let body: { action?: string } & Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return json({ error: 'invalid json' }, 400)
  }

  try {
    switch (body.action) {
      case 'list_workspaces': {
        const items = await listWorkspaces()
        return json({ workspaces: items })
      }
      case 'set_ai_enabled': {
        const id = String(body.workspace_id ?? '')
        if (!id) return json({ error: 'workspace_id required' }, 400)
        await setAiEnabled(id, Boolean(body.enabled))
        return json({ ok: true })
      }
      case 'get_ai_global_settings': {
        const s = await getAiGlobalSettings()
        return json({ settings: s })
      }
      case 'set_ai_global_settings': {
        const patch: Partial<AiGlobalSettings> = {}
        if (typeof body.enabled === 'boolean') patch.enabled = body.enabled
        if (typeof body.model === 'string') patch.model = body.model
        if (typeof body.temperature === 'number') patch.temperature = body.temperature
        if (typeof body.behavior_rules === 'string') patch.behavior_rules = body.behavior_rules
        const updated = await setAiGlobalSettings(patch, callerUserId)
        return json({ settings: updated })
      }
      case 'create_customer': {
        const email = String(body.email ?? '').trim()
        const password = String(body.password ?? '')
        const workspace_name = String(body.workspace_name ?? '').trim()
        if (!email || !password || password.length < 6) {
          return json({ error: 'email/password obrigatórios (senha mínima 6 caracteres)' }, 400)
        }
        const result = await createCustomer({
          email,
          password,
          workspace_name,
          ai_enabled: Boolean(body.ai_enabled),
        })
        return json(result)
      }
      default:
        return json({ error: 'unknown action' }, 400)
    }
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 500)
  }
})
