-- ============================================================================
-- WhatsApp: instância por workspace (ligação Evolution API ↔ workspace)
-- ============================================================================

CREATE TABLE public.whatsapp_instances (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id  uuid        NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  instance_name text        NOT NULL,
  display_name  text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT whatsapp_instances_workspace_unique UNIQUE (workspace_id)
);

-- updated_at automático
CREATE TRIGGER set_whatsapp_instances_updated_at
  BEFORE UPDATE ON public.whatsapp_instances
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.whatsapp_instances ENABLE ROW LEVEL SECURITY;

-- Membros podem ver
CREATE POLICY "wi_select_members" ON public.whatsapp_instances
  FOR SELECT USING (public.is_workspace_member(workspace_id));

-- Owner pode ver mesmo antes de ser membro (PostgREST RETURNING fix)
CREATE POLICY "wi_select_owner" ON public.whatsapp_instances
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = workspace_id AND w.owner_id = auth.uid()
    )
  );

-- Só admins gerenciam instâncias
CREATE POLICY "wi_insert_admins" ON public.whatsapp_instances
  FOR INSERT WITH CHECK (public.is_workspace_admin(workspace_id));

CREATE POLICY "wi_update_admins" ON public.whatsapp_instances
  FOR UPDATE USING (public.is_workspace_admin(workspace_id));

CREATE POLICY "wi_delete_admins" ON public.whatsapp_instances
  FOR DELETE USING (public.is_workspace_admin(workspace_id));
