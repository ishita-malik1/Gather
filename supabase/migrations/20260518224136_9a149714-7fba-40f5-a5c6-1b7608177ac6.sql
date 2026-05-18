CREATE POLICY "Admin clears round votes" ON public.event_votes
FOR DELETE TO authenticated
USING (public.is_group_admin(group_id, auth.uid()));

CREATE POLICY "Admin clears round submissions" ON public.availability_submissions
FOR DELETE TO authenticated
USING (public.is_group_admin(group_id, auth.uid()));