DROP POLICY IF EXISTS "Members view their groups" ON public.groups;
CREATE POLICY "Members and admins view their groups" ON public.groups
FOR SELECT TO authenticated
USING (is_group_member(id, auth.uid()) OR admin_id = auth.uid());