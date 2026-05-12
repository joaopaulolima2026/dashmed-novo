-- ============================================================================
-- WhatsApp: cache de mensagens recebido via webhook Evolution
-- Substitui o polling de 3.5s no front por Realtime (postgres_changes).
-- ============================================================================

create table public.whatsapp_messages (
  id                uuid          primary key default gen_random_uuid(),
  workspace_id      uuid          not null references public.workspaces(id) on delete cascade,
  instance_name     text          not null,
  remote_jid        text          not null,
  wa_message_id     text          not null,
  from_me           boolean       not null default false,
  message_type      text,
  body              text,
  raw_message       jsonb,
  push_name         text,
  status            text,
  message_timestamp bigint        not null,
  created_at        timestamptz   not null default now(),
  updated_at        timestamptz   not null default now(),
  constraint whatsapp_messages_dedupe unique (instance_name, wa_message_id, from_me)
);

-- updated_at automático
create trigger set_whatsapp_messages_updated_at
  before update on public.whatsapp_messages
  for each row execute function public.set_updated_at();

create index whatsapp_messages_thread_idx
  on public.whatsapp_messages (workspace_id, remote_jid, message_timestamp desc);

create index whatsapp_messages_instance_idx
  on public.whatsapp_messages (instance_name, message_timestamp desc);

alter table public.whatsapp_messages enable row level security;

-- Membros do workspace podem ler
create policy "wm_select_members" on public.whatsapp_messages
  for select using (public.is_workspace_member(workspace_id));

-- Owner pode ler mesmo se ainda não membro (PostgREST RETURNING fix)
create policy "wm_select_owner" on public.whatsapp_messages
  for select using (
    exists (
      select 1 from public.workspaces w
      where w.id = workspace_id and w.owner_id = auth.uid()
    )
  );

-- INSERT/UPDATE/DELETE apenas via service_role (Edge Function webhook).
-- Service role ignora RLS, então não criamos policies para essas operações.

-- Ativa Realtime para a tabela
alter publication supabase_realtime add table public.whatsapp_messages;
