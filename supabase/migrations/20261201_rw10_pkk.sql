BEGIN;

-- Isolated TP PKK only. Does not alter legacy rw10_* policies.
-- Apply on the verified RW10 production project, never on a different linked project.
CREATE SCHEMA rw10_pkk_private;
REVOKE ALL ON SCHEMA rw10_pkk_private FROM PUBLIC, anon, authenticated;

CREATE TABLE rw10_pkk_private.pkk_members (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role = 'RW')
);
REVOKE ALL ON TABLE rw10_pkk_private.pkk_members FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.rw10_pkk_is_rw() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT EXISTS (
  SELECT 1 FROM rw10_pkk_private.pkk_members
  WHERE user_id = auth.uid() AND role = 'RW'
) $$;
REVOKE ALL ON FUNCTION public.rw10_pkk_is_rw() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rw10_pkk_is_rw() TO authenticated;

CREATE TABLE public.rw10_pkk_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  section text NOT NULL CHECK (section IN ('bagan', 'Pokja I', 'Pokja II', 'Pokja III', 'Pokja IV', 'galeri')),
  role text NOT NULL DEFAULT '' CHECK (length(role) <= 80),
  name text NOT NULL DEFAULT '' CHECK (length(name) <= 120),
  caption text NOT NULL DEFAULT '' CHECK (length(caption) <= 500),
  photo_path text NOT NULL DEFAULT '' CHECK (photo_path = '' OR photo_path ~ '^/pkk/[a-zA-Z0-9/_-]+\.(jpg|jpeg|png|webp)$'),
  published boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order BETWEEN 0 AND 9999),
  CONSTRAINT pkk_required_content CHECK (
    (section = 'galeri' AND length(btrim(caption)) > 0 AND photo_path <> '') OR
    (section <> 'galeri' AND length(btrim(name)) > 0)
  )
);
ALTER TABLE public.rw10_pkk_entries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.rw10_pkk_entries FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.rw10_pkk_entries TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.rw10_pkk_entries TO authenticated;

CREATE POLICY pkk_public_read ON public.rw10_pkk_entries
  FOR SELECT TO anon USING (published);
CREATE POLICY pkk_authenticated_read ON public.rw10_pkk_entries
  FOR SELECT TO authenticated USING (published OR (SELECT public.rw10_pkk_is_rw()));
CREATE POLICY pkk_rw_insert ON public.rw10_pkk_entries
  FOR INSERT TO authenticated WITH CHECK ((SELECT public.rw10_pkk_is_rw()));
CREATE POLICY pkk_rw_update ON public.rw10_pkk_entries
  FOR UPDATE TO authenticated USING ((SELECT public.rw10_pkk_is_rw())) WITH CHECK ((SELECT public.rw10_pkk_is_rw()));
CREATE POLICY pkk_rw_delete ON public.rw10_pkk_entries
  FOR DELETE TO authenticated USING ((SELECT public.rw10_pkk_is_rw()));

COMMIT;
