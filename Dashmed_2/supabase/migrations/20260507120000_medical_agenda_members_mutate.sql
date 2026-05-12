-- Allow workspace members (not only admins) to manage agenda rows — reception/staff need CRUD.

DROP POLICY IF EXISTS ma_insert_admins ON public.medical_appointments;
DROP POLICY IF EXISTS ma_update_admins ON public.medical_appointments;
DROP POLICY IF EXISTS ma_delete_admins ON public.medical_appointments;

CREATE POLICY ma_insert_members ON public.medical_appointments
  FOR INSERT WITH CHECK (public.is_workspace_member(workspace_id));
CREATE POLICY ma_update_members ON public.medical_appointments
  FOR UPDATE USING (public.is_workspace_member(workspace_id));
CREATE POLICY ma_delete_members ON public.medical_appointments
  FOR DELETE USING (public.is_workspace_member(workspace_id));

DROP POLICY IF EXISTS mm_insert_admins ON public.medical_meetings;
DROP POLICY IF EXISTS mm_update_admins ON public.medical_meetings;
DROP POLICY IF EXISTS mm_delete_admins ON public.medical_meetings;

CREATE POLICY mm_insert_members ON public.medical_meetings
  FOR INSERT WITH CHECK (public.is_workspace_member(workspace_id));
CREATE POLICY mm_update_members ON public.medical_meetings
  FOR UPDATE USING (public.is_workspace_member(workspace_id));
CREATE POLICY mm_delete_members ON public.medical_meetings
  FOR DELETE USING (public.is_workspace_member(workspace_id));
