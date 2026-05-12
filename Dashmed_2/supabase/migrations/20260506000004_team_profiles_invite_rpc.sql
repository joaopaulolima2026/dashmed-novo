-- ============================================================================
-- Equipe: ver perfis de colegas no workspace + convite por e-mail + blindagem do owner
-- ============================================================================

-- Ver perfil de outros utilizadores quando partilham pelo menos um workspace
DROP POLICY IF EXISTS "profiles_select_coworkers" ON public.profiles;
CREATE POLICY "profiles_select_coworkers"
  ON public.profiles FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.workspace_members wm_self
      INNER JOIN public.workspace_members wm_peer
        ON wm_self.workspace_id = wm_peer.workspace_id
      WHERE wm_self.user_id = auth.uid()
        AND wm_peer.user_id = public.profiles.id
    )
  );

-- Actualizar apenas membros que não são "owner" (linha sintética do dono no trigger)
DROP POLICY IF EXISTS "members_update_admins" ON public.workspace_members;
CREATE POLICY "members_update_admins"
  ON public.workspace_members FOR UPDATE
  USING (
    public.is_workspace_admin(workspace_id)
    AND role <> 'owner'
  )
  WITH CHECK (
    public.is_workspace_admin(workspace_id)
    AND role <> 'owner'
  );

-- Apagar apenas membros que não são "owner"; dono não perde associação por engano
DROP POLICY IF EXISTS "members_delete_admins_or_self" ON public.workspace_members;
CREATE POLICY "members_delete_admins_or_self"
  ON public.workspace_members FOR DELETE
  USING (
    (
      public.is_workspace_admin(workspace_id)
      OR user_id = auth.uid()
    )
    AND role <> 'owner'
  );

-- Convite/atribuição: resolve e-mail em auth.users (SECURITY DEFINER; só admins)
CREATE OR REPLACE FUNCTION public.invite_workspace_member_by_email(
  p_workspace_id uuid,
  p_email text,
  p_role public.workspace_role
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid;
  v_owner uuid;
BEGIN
  IF COALESCE(trim(p_email), '') = '' THEN
    RETURN json_build_object('ok', false, 'error', 'empty_email');
  END IF;

  IF NOT public.is_workspace_admin(p_workspace_id) THEN
    RETURN json_build_object('ok', false, 'error', 'not_admin');
  END IF;

  IF p_role = 'owner'::public.workspace_role THEN
    RETURN json_build_object('ok', false, 'error', 'invalid_role');
  END IF;

  SELECT owner_id INTO v_owner
  FROM public.workspaces
  WHERE id = p_workspace_id;

  IF v_owner IS NULL THEN
    RETURN json_build_object('ok', false, 'error', 'workspace_not_found');
  END IF;

  SELECT u.id INTO v_uid
  FROM auth.users AS u
  WHERE lower(u.email) = lower(trim(p_email))
  LIMIT 1;

  IF v_uid IS NULL THEN
    RETURN json_build_object(
      'ok',
      false,
      'error',
      'user_not_found',
      'message',
      'Este e-mail não tem conta Dashmed / Supabase neste projeto.'
    );
  END IF;

  IF v_uid = auth.uid() THEN
    RETURN json_build_object('ok', false, 'error', 'cannot_invite_self');
  END IF;

  IF v_uid = v_owner THEN
    RETURN json_build_object('ok', false, 'error', 'target_is_owner');
  END IF;

  INSERT INTO public.workspace_members (
    workspace_id,
    user_id,
    role,
    invited_by,
    joined_at
  )
  VALUES (
    p_workspace_id,
    v_uid,
    p_role,
    auth.uid(),
    now()
  )
  ON CONFLICT (workspace_id, user_id) DO UPDATE SET
    role = EXCLUDED.role,
    invited_by = EXCLUDED.invited_by,
    joined_at = COALESCE(public.workspace_members.joined_at, now());

  RETURN json_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION public.invite_workspace_member_by_email(uuid, text, public.workspace_role)
  FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.invite_workspace_member_by_email(uuid, text, public.workspace_role)
  TO authenticated;
