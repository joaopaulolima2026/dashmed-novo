-- ============================================================================
-- IA Assistant: configurações por workspace + estado opt-in por conversa.
-- Auto-reply via Edge Function evolution-webhook → OpenAI → Evolution sendText.
-- ============================================================================

-- ─── Settings por workspace (1:1) ───────────────────────────────────────────
create table public.ai_assistant_settings (
  workspace_id  uuid          primary key references public.workspaces(id) on delete cascade,
  enabled       boolean       not null default false,
  model         text          not null default 'gpt-4o',
  system_prompt text          not null default '',
  clinic_info   jsonb,
  temperature   numeric(3,2)  not null default 0.5,
  created_at    timestamptz   not null default now(),
  updated_at    timestamptz   not null default now()
);

create trigger set_ai_assistant_settings_updated_at
  before update on public.ai_assistant_settings
  for each row execute function public.set_updated_at();

alter table public.ai_assistant_settings enable row level security;

create policy "ais_select_members" on public.ai_assistant_settings
  for select using (public.is_workspace_member(workspace_id));

create policy "ais_select_owner" on public.ai_assistant_settings
  for select using (
    exists (
      select 1 from public.workspaces w
      where w.id = workspace_id and w.owner_id = auth.uid()
    )
  );

create policy "ais_insert_admins" on public.ai_assistant_settings
  for insert with check (public.is_workspace_admin(workspace_id));

create policy "ais_update_admins" on public.ai_assistant_settings
  for update using (public.is_workspace_admin(workspace_id))
  with check (public.is_workspace_admin(workspace_id));

create policy "ais_delete_admins" on public.ai_assistant_settings
  for delete using (public.is_workspace_admin(workspace_id));

-- ─── Estado IA por conversa (1:N, lazy: linha só quando ligar toggle) ───────
create table public.whatsapp_chat_ai_state (
  id            uuid          primary key default gen_random_uuid(),
  workspace_id  uuid          not null references public.workspaces(id) on delete cascade,
  instance_name text          not null,
  remote_jid    text          not null,
  ai_enabled    boolean       not null default false,
  created_at    timestamptz   not null default now(),
  updated_at    timestamptz   not null default now(),
  constraint whatsapp_chat_ai_state_unique unique (workspace_id, remote_jid)
);

create trigger set_whatsapp_chat_ai_state_updated_at
  before update on public.whatsapp_chat_ai_state
  for each row execute function public.set_updated_at();

create index whatsapp_chat_ai_state_lookup_idx
  on public.whatsapp_chat_ai_state (workspace_id, remote_jid)
  where ai_enabled = true;

alter table public.whatsapp_chat_ai_state enable row level security;

create policy "wcas_select_members" on public.whatsapp_chat_ai_state
  for select using (public.is_workspace_member(workspace_id));

create policy "wcas_select_owner" on public.whatsapp_chat_ai_state
  for select using (
    exists (
      select 1 from public.workspaces w
      where w.id = workspace_id and w.owner_id = auth.uid()
    )
  );

create policy "wcas_insert_members" on public.whatsapp_chat_ai_state
  for insert with check (public.is_workspace_member(workspace_id));

create policy "wcas_update_members" on public.whatsapp_chat_ai_state
  for update using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

create policy "wcas_delete_members" on public.whatsapp_chat_ai_state
  for delete using (public.is_workspace_member(workspace_id));
