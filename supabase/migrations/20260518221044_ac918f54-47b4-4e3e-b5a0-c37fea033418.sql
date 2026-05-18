
-- ============ PROFILES ============
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  name TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Profiles viewable by authenticated users"
  ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users update own profile"
  ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id);
CREATE POLICY "Users insert own profile"
  ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, name, avatar_url)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data->>'avatar_url'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============ GROUPS ============
CREATE TABLE public.groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  frequency TEXT NOT NULL CHECK (frequency IN ('monthly','quarterly','bi-monthly')),
  admin_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  round_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;

-- ============ GROUP MEMBERS ============
CREATE TABLE public.group_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (group_id, user_id)
);
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;

-- SECURITY DEFINER helper to avoid RLS recursion
CREATE OR REPLACE FUNCTION public.is_group_member(_group_id UUID, _user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.group_members
    WHERE group_id = _group_id AND user_id = _user_id
  );
$$;

CREATE OR REPLACE FUNCTION public.is_group_admin(_group_id UUID, _user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.groups
    WHERE id = _group_id AND admin_id = _user_id
  );
$$;

-- Groups policies
CREATE POLICY "Members view their groups"
  ON public.groups FOR SELECT TO authenticated
  USING (public.is_group_member(id, auth.uid()));
CREATE POLICY "Authenticated users create groups"
  ON public.groups FOR INSERT TO authenticated
  WITH CHECK (admin_id = auth.uid());
CREATE POLICY "Admin updates group"
  ON public.groups FOR UPDATE TO authenticated
  USING (admin_id = auth.uid());
CREATE POLICY "Admin deletes group"
  ON public.groups FOR DELETE TO authenticated
  USING (admin_id = auth.uid());

-- Group members policies
CREATE POLICY "Members view co-members"
  ON public.group_members FOR SELECT TO authenticated
  USING (public.is_group_member(group_id, auth.uid()));
CREATE POLICY "Users join groups as themselves"
  ON public.group_members FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
CREATE POLICY "Admin removes members, users leave"
  ON public.group_members FOR DELETE TO authenticated
  USING (public.is_group_admin(group_id, auth.uid()) OR user_id = auth.uid());

-- ============ INVITES ============
CREATE TABLE public.invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  invite_code TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.invites ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Auth users can look up invites by code"
  ON public.invites FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin creates invites"
  ON public.invites FOR INSERT TO authenticated
  WITH CHECK (public.is_group_admin(group_id, auth.uid()));

-- ============ PREFERENCES ============
CREATE TABLE public.preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  group_id UUID REFERENCES public.groups(id) ON DELETE CASCADE,
  location TEXT,
  budget_max INTEGER NOT NULL DEFAULT 60,
  dietary TEXT,
  interests TEXT[] NOT NULL DEFAULT '{}',
  travel_radius TEXT NOT NULL DEFAULT 'nearby' CHECK (travel_radius IN ('walkable','nearby','city')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, group_id)
);
ALTER TABLE public.preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own prefs + co-member prefs"
  ON public.preferences FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR (group_id IS NOT NULL AND public.is_group_member(group_id, auth.uid()))
  );
CREATE POLICY "Users insert own prefs"
  ON public.preferences FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
CREATE POLICY "Users update own prefs"
  ON public.preferences FOR UPDATE TO authenticated
  USING (user_id = auth.uid());

-- ============ ROUNDS ============
CREATE TABLE public.rounds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  round_number INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'availability'
    CHECK (status IN ('availability','voting','confirmed','failed')),
  winning_event JSONB,
  confirmed_slot TEXT,
  event_ideas JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.rounds ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members view rounds"
  ON public.rounds FOR SELECT TO authenticated
  USING (public.is_group_member(group_id, auth.uid()));
CREATE POLICY "Members create rounds"
  ON public.rounds FOR INSERT TO authenticated
  WITH CHECK (public.is_group_member(group_id, auth.uid()));
CREATE POLICY "Members update rounds"
  ON public.rounds FOR UPDATE TO authenticated
  USING (public.is_group_member(group_id, auth.uid()));

-- ============ AVAILABILITY SUBMISSIONS ============
CREATE TABLE public.availability_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  round_id UUID NOT NULL REFERENCES public.rounds(id) ON DELETE CASCADE,
  available_slots JSONB NOT NULL DEFAULT '[]'::jsonb,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (round_id, user_id)
);
ALTER TABLE public.availability_submissions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members view submissions in their groups"
  ON public.availability_submissions FOR SELECT TO authenticated
  USING (public.is_group_member(group_id, auth.uid()));
CREATE POLICY "Users submit own availability"
  ON public.availability_submissions FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND public.is_group_member(group_id, auth.uid()));
CREATE POLICY "Users update own availability"
  ON public.availability_submissions FOR UPDATE TO authenticated
  USING (user_id = auth.uid());

-- ============ EVENT VOTES ============
CREATE TABLE public.event_votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  round_id UUID NOT NULL REFERENCES public.rounds(id) ON DELETE CASCADE,
  event_index INTEGER NOT NULL CHECK (event_index BETWEEN 0 AND 4),
  liked BOOLEAN NOT NULL,
  voted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (round_id, user_id, event_index)
);
ALTER TABLE public.event_votes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members view votes in their groups"
  ON public.event_votes FOR SELECT TO authenticated
  USING (public.is_group_member(group_id, auth.uid()));
CREATE POLICY "Users cast own votes"
  ON public.event_votes FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND public.is_group_member(group_id, auth.uid()));

-- ============ REALTIME ============
ALTER PUBLICATION supabase_realtime ADD TABLE public.availability_submissions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.event_votes;
ALTER PUBLICATION supabase_realtime ADD TABLE public.rounds;
ALTER PUBLICATION supabase_realtime ADD TABLE public.group_members;
