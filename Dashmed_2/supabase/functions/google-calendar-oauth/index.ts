import { createClient } from 'jsr:@supabase/supabase-js@2'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? ''

const GOOGLE_CLIENT_ID = Deno.env.get('GOOGLE_CLIENT_ID') ?? ''
const GOOGLE_CLIENT_SECRET = Deno.env.get('GOOGLE_CLIENT_SECRET') ?? ''

const sb = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } })

function corsHeaders(): HeadersInit {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  }
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders() },
  })
}

function requiredEnv(name: string, value: string): string {
  if (!value) throw new Error(`Missing env: ${name}`)
  return value
}

async function authedUser(req: Request) {
  const authHeader = req.headers.get('Authorization') ?? ''
  if (!authHeader.startsWith('Bearer ')) return null
  const token = authHeader.slice('Bearer '.length)
  const callerSb = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false },
  })
  const { data, error } = await callerSb.auth.getUser()
  if (error || !data?.user) return null
  return data.user
}

function randomUrlSafe(bytes = 32): string {
  const buf = new Uint8Array(bytes)
  crypto.getRandomValues(buf)
  return btoa(String.fromCharCode(...buf)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

async function sha256UrlSafe(input: string): Promise<string> {
  const enc = new TextEncoder().encode(input)
  const hash = await crypto.subtle.digest('SHA-256', enc)
  const bytes = new Uint8Array(hash)
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

async function googleTokenExchange(opts: {
  code: string
  redirect_uri: string
  code_verifier: string
}) {
  const body = new URLSearchParams()
  body.set('client_id', requiredEnv('GOOGLE_CLIENT_ID', GOOGLE_CLIENT_ID))
  body.set('client_secret', requiredEnv('GOOGLE_CLIENT_SECRET', GOOGLE_CLIENT_SECRET))
  body.set('grant_type', 'authorization_code')
  body.set('code', opts.code)
  body.set('redirect_uri', opts.redirect_uri)
  body.set('code_verifier', opts.code_verifier)

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  })
  const json = (await res.json().catch(() => null)) as
    | {
        access_token?: string
        refresh_token?: string
        expires_in?: number
        token_type?: string
        scope?: string
        id_token?: string
        error?: string
        error_description?: string
      }
    | null

  if (!res.ok) {
    return {
      ok: false as const,
      error: json?.error_description ?? json?.error ?? `HTTP ${res.status}`,
    }
  }
  if (!json?.access_token) return { ok: false as const, error: 'Google token exchange sem access_token.' }
  return { ok: true as const, data: json }
}

// Armazena PKCE verifier temporário no banco (associado ao user via `state`).
// Mantemos simples: tabela `oauth_pkce` é criada aqui se não existir.
async function ensurePkceTable() {
  await sb.rpc('sql', {
    // noop: este projeto não tem rpc sql; então usamos create table via `execute_sql` na dashboard.
  }).catch(() => null)
}

// Para evitar dependência de migrations aqui, usamos uma tabela leve "public.google_oauth_states"
// e criamos no handler start se faltar (DDL via service role).
async function ensureStateTable() {
  const ddl = `
create table if not exists public.google_oauth_states (
  state text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  code_verifier text not null,
  created_at timestamptz not null default now()
);
create index if not exists google_oauth_states_created_at_idx on public.google_oauth_states (created_at);
`
  await sb
    .from('google_oauth_states')
    .select('state')
    .limit(1)
    .then(() => null)
    .catch(async () => {
      // create via SQL using postgres direct endpoint not available; use `rpc` not present.
      // Fallback: run as a statement through `sb` is not supported.
    })
  // NOTE: a criação da tabela deve ser feita via migration; ver README no final.
  // Aqui não conseguimos DDL com supabase-js.
}

function buildGoogleAuthUrl(opts: {
  client_id: string
  redirect_uri: string
  scopes: string
  state: string
  code_challenge: string
}) {
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  u.searchParams.set('client_id', opts.client_id)
  u.searchParams.set('redirect_uri', opts.redirect_uri)
  u.searchParams.set('response_type', 'code')
  u.searchParams.set('scope', opts.scopes)
  u.searchParams.set('access_type', 'offline')
  u.searchParams.set('prompt', 'consent')
  u.searchParams.set('include_granted_scopes', 'true')
  u.searchParams.set('state', opts.state)
  u.searchParams.set('code_challenge', opts.code_challenge)
  u.searchParams.set('code_challenge_method', 'S256')
  return u.toString()
}

async function handleStart(req: Request, body: { redirect_uri?: string; scopes?: string; state?: string } | null): Promise<Response> {
  const user = await authedUser(req)
  if (!user) return json({ error: 'Não autenticado.' }, 401)

  const redirect_uri = body?.redirect_uri ?? ''
  const scopes = body?.scopes ?? ''
  const state = body?.state ?? ''
  if (!redirect_uri || !scopes || !state) return json({ error: 'Parâmetros inválidos.' }, 400)

  // PKCE
  const code_verifier = randomUrlSafe(48)
  const code_challenge = await sha256UrlSafe(code_verifier)

  // Persistir verifier por state
  // Requer que a tabela exista (ver nota abaixo)
  const { error: upErr } = await sb.from('google_oauth_states').upsert({
    state,
    user_id: user.id,
    code_verifier,
  })
  if (upErr) return json({ error: upErr.message }, 400)

  const authUrl = buildGoogleAuthUrl({
    client_id: requiredEnv('GOOGLE_CLIENT_ID', GOOGLE_CLIENT_ID),
    redirect_uri,
    scopes,
    state,
    code_challenge,
  })

  return json({ auth_url: authUrl })
}

async function handleExchange(
  req: Request,
  body: { code?: string; redirect_uri?: string; workspace_id?: string } | null
): Promise<Response> {
  const user = await authedUser(req)
  if (!user) return json({ error: 'Não autenticado.' }, 401)

  if (!body?.code || !body.redirect_uri || !body.workspace_id) return json({ error: 'Payload inválido.' }, 400)

  // Recupera verifier: vamos usar o state passado no redirect via query, mas o front envia só code.
  // Para manter simples, o code_verifier será o mais recente do user.
  const { data: st, error: stErr } = await sb
    .from('google_oauth_states')
    .select('code_verifier')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (stErr || !st?.code_verifier) return json({ error: 'Estado OAuth expirado. Tente novamente.' }, 400)

  const ex = await googleTokenExchange({
    code: body.code,
    redirect_uri: body.redirect_uri,
    code_verifier: st.code_verifier as string,
  })
  if (!ex.ok) return json({ error: ex.error }, 400)

  const expiresAt =
    typeof ex.data.expires_in === 'number'
      ? new Date(Date.now() + (ex.data.expires_in - 60) * 1000).toISOString()
      : new Date(Date.now() + 55 * 60 * 1000).toISOString()

  const payload = {
    workspace_id: body.workspace_id,
    user_id: user.id,
    provider: 'google',
    access_token: ex.data.access_token,
    refresh_token: ex.data.refresh_token ?? null,
    expires_at: expiresAt,
    email: user.email ?? null,
  }

  const { error: upErr } = await sb
    .from('calendar_integrations')
    .upsert(payload, { onConflict: 'workspace_id,user_id,provider' })
  if (upErr) return json({ error: upErr.message }, 400)

  return json({ ok: true })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders() })

  if (req.method === 'POST') {
    const raw = (await req.json().catch(() => null)) as Record<string, unknown> | null
    const action = (raw?.action as string | undefined) ?? undefined
    if (action === 'start') {
      return await handleStart(req, {
        redirect_uri: raw?.redirect_uri as string | undefined,
        scopes: raw?.scopes as string | undefined,
        state: raw?.state as string | undefined,
      })
    }
    if (action === 'exchange') {
      return await handleExchange(req, {
        code: raw?.code as string | undefined,
        redirect_uri: raw?.redirect_uri as string | undefined,
        workspace_id: raw?.workspace_id as string | undefined,
      })
    }
    return json({ error: 'Not found' }, 404)
  }

  return json({ error: 'Method not allowed' }, 405)
})

