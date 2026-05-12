-- ============================================================================
-- Módulo Gestão de Clientes (CRM leve)
-- Consolida leads/pacientes a partir dos agendamentos
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'client_status') THEN
    CREATE TYPE public.client_status AS ENUM ('lead', 'ativo', 'inativo', 'perdido');
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'client_source') THEN
    CREATE TYPE public.client_source AS ENUM ('agenda', 'whatsapp', 'indicacao', 'site', 'instagram', 'outro');
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS public.clients (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id     uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  full_name        text NOT NULL,
  phone            text,
  email            text,
  cpf              text,
  birth_date       date,
  gender           text CHECK (gender IN ('M', 'F', 'outro')),
  address          text,
  city             text,
  state            text,
  zip_code         text,
  source           public.client_source NOT NULL DEFAULT 'agenda',
  status           public.client_status NOT NULL DEFAULT 'lead',
  tags             text[] NOT NULL DEFAULT '{}',
  notes            text,
  first_visit_at   timestamptz,
  last_visit_at    timestamptz,
  total_visits     integer NOT NULL DEFAULT 0,
  total_spent      numeric(14,2) NOT NULL DEFAULT 0,
  preferred_doctor text,
  created_by       uuid REFERENCES auth.users(id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS clients_workspace_idx
  ON public.clients(workspace_id);
CREATE INDEX IF NOT EXISTS clients_workspace_name_idx
  ON public.clients(workspace_id, full_name);
CREATE INDEX IF NOT EXISTS clients_workspace_phone_idx
  ON public.clients(workspace_id, phone)
  WHERE phone IS NOT NULL;
CREATE INDEX IF NOT EXISTS clients_workspace_status_idx
  ON public.clients(workspace_id, status);

-- Unique por workspace + nome (evita duplicata do mesmo paciente)
CREATE UNIQUE INDEX IF NOT EXISTS clients_workspace_name_unique_idx
  ON public.clients(workspace_id, lower(trim(full_name)));

DROP TRIGGER IF EXISTS set_clients_updated_at ON public.clients;
CREATE TRIGGER set_clients_updated_at
  BEFORE UPDATE ON public.clients
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- RLS
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS clients_select_members ON public.clients;
CREATE POLICY clients_select_members ON public.clients
  FOR SELECT USING (public.is_workspace_member(workspace_id));

DROP POLICY IF EXISTS clients_insert_admins ON public.clients;
CREATE POLICY clients_insert_admins ON public.clients
  FOR INSERT WITH CHECK (public.is_workspace_admin(workspace_id));

DROP POLICY IF EXISTS clients_update_admins ON public.clients;
CREATE POLICY clients_update_admins ON public.clients
  FOR UPDATE USING (public.is_workspace_admin(workspace_id));

DROP POLICY IF EXISTS clients_delete_admins ON public.clients;
CREATE POLICY clients_delete_admins ON public.clients
  FOR DELETE USING (public.is_workspace_admin(workspace_id));

-- FK opcional: vincular appointment a um client
ALTER TABLE public.medical_appointments
  ADD COLUMN IF NOT EXISTS client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS medical_appointments_client_idx
  ON public.medical_appointments(client_id)
  WHERE client_id IS NOT NULL;
