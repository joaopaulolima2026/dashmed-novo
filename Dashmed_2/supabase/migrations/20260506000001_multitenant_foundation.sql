-- ============================================================================
-- Dashmed — Fase 2: Fundação Multi-Tenant
-- ============================================================================
-- Cria: profiles, workspaces, workspace_members, workspace_settings
-- + RLS policies isolando dados por workspace
-- + Triggers para profile-on-signup, owner-as-member, settings-on-workspace
-- ============================================================================

-- ----------------------------------------------------------------------------
-- ENUMS
-- ----------------------------------------------------------------------------

create type public.workspace_role as enum ('owner', 'admin', 'member');
create type public.theme_mode as enum ('light', 'dark', 'system');

-- ----------------------------------------------------------------------------
-- PROFILES (1:1 com auth.users)
-- ----------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  avatar_url text,
  locale text not null default 'pt-BR',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Cria profile automaticamente ao registrar usuário no auth.users
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.email),
    new.raw_user_meta_data->>'avatar_url'
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- WORKSPACES
-- ----------------------------------------------------------------------------

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  owner_id uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index workspaces_owner_id_idx on public.workspaces(owner_id);

-- ----------------------------------------------------------------------------
-- WORKSPACE_MEMBERS (N:N entre users e workspaces)
-- ----------------------------------------------------------------------------

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.workspace_role not null default 'member',
  invited_by uuid references auth.users(id) on delete set null,
  invited_at timestamptz not null default now(),
  joined_at timestamptz,
  primary key (workspace_id, user_id)
);

create index workspace_members_user_id_idx on public.workspace_members(user_id);

-- Ao criar workspace, inserir owner como membro com role 'owner'
create or replace function public.add_owner_as_member()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.workspace_members (workspace_id, user_id, role, joined_at)
  values (new.id, new.owner_id, 'owner', now());
  return new;
end;
$$;

create trigger on_workspace_created_add_owner
  after insert on public.workspaces
  for each row execute function public.add_owner_as_member();

-- ----------------------------------------------------------------------------
-- WORKSPACE_SETTINGS (branding por tenant)
-- ----------------------------------------------------------------------------

create table public.workspace_settings (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  primary_color text not null default '#7c3aed',
  logo_url text,
  brand_name text,
  theme_mode public.theme_mode not null default 'system',
  updated_at timestamptz not null default now()
);

-- Ao criar workspace, criar settings padrão com brand_name = nome do workspace
create or replace function public.create_workspace_settings()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.workspace_settings (workspace_id, brand_name)
  values (new.id, new.name);
  return new;
end;
$$;

create trigger on_workspace_created_init_settings
  after insert on public.workspaces
  for each row execute function public.create_workspace_settings();

-- ----------------------------------------------------------------------------
-- HELPER FUNCTIONS (usadas nas RLS policies)
-- SECURITY DEFINER bypassa RLS, evitando recursão.
-- ----------------------------------------------------------------------------

create or replace function public.is_workspace_member(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.workspace_members
    where workspace_id = p_workspace_id
      and user_id = auth.uid()
  );
$$;

create or replace function public.is_workspace_admin(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.workspace_members
    where workspace_id = p_workspace_id
      and user_id = auth.uid()
      and role in ('owner', 'admin')
  );
$$;

-- ----------------------------------------------------------------------------
-- ROW LEVEL SECURITY
-- ----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.workspace_settings enable row level security;

-- PROFILES
create policy "profiles_select_own"
  on public.profiles for select
  using (id = auth.uid());

create policy "profiles_update_own"
  on public.profiles for update
  using (id = auth.uid())
  with check (id = auth.uid());

-- WORKSPACES
create policy "workspaces_select_members"
  on public.workspaces for select
  using (public.is_workspace_member(id));

create policy "workspaces_insert_self_as_owner"
  on public.workspaces for insert
  with check (owner_id = auth.uid());

create policy "workspaces_update_admins"
  on public.workspaces for update
  using (public.is_workspace_admin(id))
  with check (public.is_workspace_admin(id));

create policy "workspaces_delete_owner"
  on public.workspaces for delete
  using (owner_id = auth.uid());

-- WORKSPACE_MEMBERS
create policy "members_select_same_workspace"
  on public.workspace_members for select
  using (public.is_workspace_member(workspace_id));

create policy "members_insert_admins"
  on public.workspace_members for insert
  with check (public.is_workspace_admin(workspace_id));

create policy "members_update_admins"
  on public.workspace_members for update
  using (public.is_workspace_admin(workspace_id))
  with check (public.is_workspace_admin(workspace_id));

create policy "members_delete_admins_or_self"
  on public.workspace_members for delete
  using (
    public.is_workspace_admin(workspace_id)
    or user_id = auth.uid()
  );

-- WORKSPACE_SETTINGS
create policy "settings_select_members"
  on public.workspace_settings for select
  using (public.is_workspace_member(workspace_id));

create policy "settings_update_admins"
  on public.workspace_settings for update
  using (public.is_workspace_admin(workspace_id))
  with check (public.is_workspace_admin(workspace_id));

-- ----------------------------------------------------------------------------
-- TRIGGER GENÉRICO updated_at
-- ----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger workspaces_updated_at
  before update on public.workspaces
  for each row execute function public.set_updated_at();

create trigger workspace_settings_updated_at
  before update on public.workspace_settings
  for each row execute function public.set_updated_at();
