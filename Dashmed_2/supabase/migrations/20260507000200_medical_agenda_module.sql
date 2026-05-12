-- ============================================================================
-- Medical agenda module (multi-tenant + RLS)
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type WHERE typname = 'appointment_type'
  ) THEN
    CREATE TYPE public.appointment_type AS ENUM ('consulta', 'retorno', 'exame', 'avaliacao');
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type WHERE typname = 'appointment_status'
  ) THEN
    CREATE TYPE public.appointment_status AS ENUM ('agendada', 'concluida', 'cancelada');
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type WHERE typname = 'payment_status'
  ) THEN
    CREATE TYPE public.payment_status AS ENUM ('pendente', 'parcial', 'pago');
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS public.medical_appointments (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id      uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  patient_name      text NOT NULL,
  doctor_name       text NOT NULL,
  appointment_type  public.appointment_type NOT NULL,
  status            public.appointment_status NOT NULL DEFAULT 'agendada',
  payment_status    public.payment_status NOT NULL DEFAULT 'pendente',
  starts_at         timestamptz NOT NULL,
  duration_minutes  integer NOT NULL DEFAULT 30,
  notes             text,
  created_by        uuid REFERENCES auth.users(id),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.medical_meetings (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id      uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  title             text NOT NULL,
  participants      text[] NOT NULL DEFAULT '{}',
  starts_at         timestamptz NOT NULL,
  duration_minutes  integer NOT NULL DEFAULT 30,
  description       text,
  created_by        uuid REFERENCES auth.users(id),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS medical_appointments_workspace_date_idx
  ON public.medical_appointments(workspace_id, starts_at);

CREATE INDEX IF NOT EXISTS medical_meetings_workspace_date_idx
  ON public.medical_meetings(workspace_id, starts_at);

DROP TRIGGER IF EXISTS set_medical_appointments_updated_at ON public.medical_appointments;
CREATE TRIGGER set_medical_appointments_updated_at
  BEFORE UPDATE ON public.medical_appointments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS set_medical_meetings_updated_at ON public.medical_meetings;
CREATE TRIGGER set_medical_meetings_updated_at
  BEFORE UPDATE ON public.medical_meetings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.medical_appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medical_meetings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ma_select_members ON public.medical_appointments;
CREATE POLICY ma_select_members ON public.medical_appointments
  FOR SELECT USING (public.is_workspace_member(workspace_id));
DROP POLICY IF EXISTS ma_insert_admins ON public.medical_appointments;
CREATE POLICY ma_insert_admins ON public.medical_appointments
  FOR INSERT WITH CHECK (public.is_workspace_admin(workspace_id));
DROP POLICY IF EXISTS ma_update_admins ON public.medical_appointments;
CREATE POLICY ma_update_admins ON public.medical_appointments
  FOR UPDATE USING (public.is_workspace_admin(workspace_id));
DROP POLICY IF EXISTS ma_delete_admins ON public.medical_appointments;
CREATE POLICY ma_delete_admins ON public.medical_appointments
  FOR DELETE USING (public.is_workspace_admin(workspace_id));

DROP POLICY IF EXISTS mm_select_members ON public.medical_meetings;
CREATE POLICY mm_select_members ON public.medical_meetings
  FOR SELECT USING (public.is_workspace_member(workspace_id));
DROP POLICY IF EXISTS mm_insert_admins ON public.medical_meetings;
CREATE POLICY mm_insert_admins ON public.medical_meetings
  FOR INSERT WITH CHECK (public.is_workspace_admin(workspace_id));
DROP POLICY IF EXISTS mm_update_admins ON public.medical_meetings;
CREATE POLICY mm_update_admins ON public.medical_meetings
  FOR UPDATE USING (public.is_workspace_admin(workspace_id));
DROP POLICY IF EXISTS mm_delete_admins ON public.medical_meetings;
CREATE POLICY mm_delete_admins ON public.medical_meetings
  FOR DELETE USING (public.is_workspace_admin(workspace_id));
