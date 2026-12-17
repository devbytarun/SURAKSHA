-- ============================================================
-- Suraksha Phase 2 Migration:
-- 1. Security hardening on existing triggers, RLS & RPCs
-- 2. Disasters, Disaster Locations, Organizations, Memberships,
--    Relief Projects, Relief Requirements & Audit Logs
-- 3. Strict cross-organization RLS & transactional RPCs
-- ============================================================

-- ============================================================
-- PART 1: EXISTING SECURITY HARDENING (Backward-Compatible)
-- ============================================================

-- 1A. Restrict self-signup metadata role allowlist (prevent ADMIN / REVIEWER escalation)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _requested TEXT;
  _role user_role;
  _verification verification_status;
BEGIN
  _requested := COALESCE(NEW.raw_user_meta_data ->> 'role', 'FAMILY');

  IF _requested IN ('FAMILY', 'VOLUNTEER', 'NGO', 'ARMY_RESCUE', 'HOSPITAL') THEN
    _role := _requested::user_role;
  ELSE
    -- Disallow self-selecting ADMIN / REVIEWER during public signup
    _role := 'FAMILY';
  END IF;

  IF _role = 'FAMILY' THEN
    _verification := 'APPROVED';
  ELSE
    _verification := 'PENDING';
  END IF;

  INSERT INTO public.profiles (
    auth_user_id,
    full_name,
    role,
    organization_name,
    organization_type,
    phone,
    verification_status
  ) VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''),
    _role,
    NEW.raw_user_meta_data ->> 'organization_name',
    NEW.raw_user_meta_data ->> 'organization_type',
    NEW.raw_user_meta_data ->> 'phone',
    _verification
  );

  RETURN NEW;
END;
$$;

-- 1B. Prevent users from mutating their own role or verification_status via direct table UPDATE
CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _caller_role user_role;
BEGIN
  -- Allow postgres/service_role and internal SECURITY DEFINER RPCs where auth.uid() is admin or null
  IF current_user IN ('postgres', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  SELECT role INTO _caller_role
  FROM public.profiles
  WHERE auth_user_id = (SELECT auth.uid())
  LIMIT 1;

  IF (
    NEW.role IS DISTINCT FROM OLD.role
    OR NEW.verification_status IS DISTINCT FROM OLD.verification_status
    OR NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id
  ) AND COALESCE(_caller_role::TEXT, '') != 'ADMIN' THEN
    RAISE EXCEPTION 'Unauthorized: role and verification_status cannot be self-modified';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_profile_sensitive_columns ON public.profiles;
CREATE TRIGGER protect_profile_sensitive_columns
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_profile_privilege_escalation();

-- 1C. Tighten overbroad RLS policies on legacy tables
DROP POLICY IF EXISTS "profiles_select_authenticated" ON public.profiles;
CREATE POLICY "profiles_select_scoped"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    auth_user_id = (SELECT auth.uid())
    OR (SELECT get_my_role()) IN ('ADMIN', 'REVIEWER')
  );

DROP POLICY IF EXISTS "status_history_insert" ON public.status_history;
CREATE POLICY "status_history_insert_restricted"
  ON public.status_history FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT get_my_role()) IN ('ADMIN', 'REVIEWER')
    OR case_id IN (
      SELECT id FROM public.cases WHERE created_by = (SELECT get_my_profile_id())
    )
  );

DROP POLICY IF EXISTS "match_candidates_insert" ON public.match_candidates;
CREATE POLICY "match_candidates_insert_restricted"
  ON public.match_candidates FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT get_my_role()) IN ('REVIEWER', 'ADMIN')
  );

-- 1D. Harden get_match_candidates RPC authorization
CREATE OR REPLACE FUNCTION public.get_match_candidates(
  p_source_case_id UUID,
  p_target_type case_type,
  p_gender_filter TEXT DEFAULT NULL,
  p_age_estimate INTEGER DEFAULT NULL,
  p_limit_count INTEGER DEFAULT 100
)
RETURNS TABLE (
  report_id UUID,
  case_id UUID,
  case_uid TEXT,
  case_type case_type,
  found_location TEXT,
  full_name TEXT,
  alternative_names TEXT,
  age INTEGER,
  approximate_age INTEGER,
  gender TEXT,
  blood_group TEXT,
  height_cm NUMERIC,
  weight_kg NUMERIC,
  build TEXT,
  hair_description TEXT,
  hair_colour TEXT,
  eye_colour TEXT,
  skin_description TEXT,
  birthmarks TEXT,
  scars TEXT,
  tattoos TEXT,
  anatomical_features TEXT,
  clothing TEXT,
  footwear TEXT,
  accessories TEXT,
  belongings TEXT,
  identifying_clue TEXT,
  condition_status TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _caller_role user_role;
  _caller_status verification_status;
BEGIN
  SELECT role, verification_status INTO _caller_role, _caller_status
  FROM public.profiles
  WHERE auth_user_id = (SELECT auth.uid())
  LIMIT 1;

  IF _caller_status != 'APPROVED' OR _caller_role NOT IN ('REVIEWER', 'ADMIN', 'NGO', 'ARMY_RESCUE', 'HOSPITAL') THEN
    RAISE EXCEPTION 'Unauthorized: approved operational or reviewer role required for candidate matching';
  END IF;

  RETURN QUERY
  SELECT
    r.id AS report_id,
    c.id AS case_id,
    c.case_uid,
    c.case_type,
    r.found_location,
    pa.full_name,
    pa.alternative_names,
    pa.age,
    pa.approximate_age,
    pa.gender,
    pa.blood_group,
    pa.height_cm,
    pa.weight_kg,
    pa.build,
    pa.hair_description,
    pa.hair_colour,
    pa.eye_colour,
    pa.skin_description,
    pa.birthmarks,
    pa.scars,
    pa.tattoos,
    pa.anatomical_features,
    pa.clothing,
    pa.footwear,
    pa.accessories,
    pa.belongings,
    pa.identifying_clue,
    pa.condition_status
  FROM public.reports r
  JOIN public.person_attributes pa ON pa.report_id = r.id
  JOIN public.cases c ON c.id = r.case_id
  WHERE c.case_type = p_target_type
    AND c.status NOT IN ('CLOSED', 'ARCHIVED')
    AND c.id != p_source_case_id
    AND (
      pa.gender IS NULL
      OR p_gender_filter IS NULL
      OR LOWER(pa.gender) = LOWER(p_gender_filter)
    )
    AND (
      (pa.age IS NULL AND pa.approximate_age IS NULL)
      OR p_age_estimate IS NULL
      OR ABS(COALESCE(pa.age, pa.approximate_age, 0) - p_age_estimate) <= 10
    )
  ORDER BY r.created_at DESC
  LIMIT LEAST(GREATEST(p_limit_count, 1), 200);
END;
$$;


-- ============================================================
-- PART 2: DISASTER & ORGANIZATION FOUNDATION TABLES
-- ============================================================

DO $$ BEGIN
  CREATE TYPE org_verification_status AS ENUM ('UNVERIFIED', 'PENDING_REVIEW', 'VERIFIED', 'SUSPENDED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE org_member_role AS ENUM ('ORG_ADMIN', 'COORDINATOR', 'SUPERVISOR', 'VIEWER');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE org_member_status AS ENUM ('ACTIVE', 'INVITED', 'REVOKED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE disaster_severity AS ENUM ('HIGH', 'MODERATE', 'MONITORING');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE disaster_status AS ENUM ('ACTIVE', 'STABILIZING', 'MONITORING', 'CLOSED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE relief_req_status AS ENUM ('OPEN', 'CLAIMED', 'PARTIAL', 'FULFILLED', 'CLOSED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.disasters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'FLOOD_LANDSLIDE',
  state TEXT NOT NULL,
  districts TEXT[] NOT NULL DEFAULT '{}',
  severity disaster_severity NOT NULL DEFAULT 'HIGH',
  status disaster_status NOT NULL DEFAULT 'ACTIVE',
  summary TEXT NOT NULL DEFAULT '',
  started_at DATE NOT NULL DEFAULT CURRENT_DATE,
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.disaster_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  disaster_id UUID NOT NULL REFERENCES public.disasters(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  location_type TEXT NOT NULL CHECK (location_type IN ('RELIEF_CAMP', 'HOSPITAL', 'CITY_DESK', 'SUPPLY_HUB', 'NGO_SITE')),
  city TEXT NOT NULL,
  district TEXT NOT NULL,
  state TEXT NOT NULL,
  participation_mode TEXT NOT NULL CHECK (participation_mode IN ('FIELD', 'REMOTE_CITY')),
  address_notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  registration_number TEXT NOT NULL,
  org_type TEXT NOT NULL DEFAULT 'NGO',
  state TEXT NOT NULL,
  city TEXT NOT NULL,
  contact_email TEXT,
  contact_phone TEXT,
  verification_status org_verification_status NOT NULL DEFAULT 'PENDING_REVIEW',
  verified_by UUID REFERENCES public.profiles(id),
  verified_at TIMESTAMPTZ,
  verification_notes TEXT,
  created_by UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.organization_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  member_role org_member_role NOT NULL DEFAULT 'COORDINATOR',
  status org_member_status NOT NULL DEFAULT 'ACTIVE',
  granted_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, profile_id)
);

CREATE TABLE IF NOT EXISTS public.relief_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  disaster_id UUID REFERENCES public.disasters(id) ON DELETE SET NULL,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  location_id UUID REFERENCES public.disaster_locations(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  is_general_humanitarian BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('DRAFT', 'ACTIVE', 'PAUSED', 'COMPLETED')),
  created_by UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT project_disaster_or_general CHECK (disaster_id IS NOT NULL OR is_general_humanitarian = TRUE)
);

CREATE TABLE IF NOT EXISTS public.relief_requirements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  disaster_id UUID NOT NULL REFERENCES public.disasters(id) ON DELETE CASCADE,
  project_id UUID REFERENCES public.relief_projects(id) ON DELETE SET NULL,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  location_id UUID REFERENCES public.disaster_locations(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('FOOD_WATER', 'MEDICAL', 'SHELTER', 'LOGISTICS', 'RESCUE', 'MISSING_DESK', 'OTHER')),
  target_quantity INTEGER NOT NULL CHECK (target_quantity > 0),
  unit TEXT NOT NULL DEFAULT 'units',
  fulfilled_quantity INTEGER NOT NULL DEFAULT 0 CHECK (fulfilled_quantity >= 0),
  required_verified_skill TEXT,
  safety_tier TEXT NOT NULL DEFAULT 'STANDARD' CHECK (safety_tier IN ('STANDARD', 'QUALIFIED_ONLY')),
  participation_mode TEXT NOT NULL DEFAULT 'FIELD' CHECK (participation_mode IN ('FIELD', 'CITY_REMOTE')),
  status relief_req_status NOT NULL DEFAULT 'OPEN',
  claimed_by_org_id UUID REFERENCES public.organizations(id),
  created_by UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.requirement_updates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requirement_id UUID NOT NULL REFERENCES public.relief_requirements(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  actor_profile_id UUID NOT NULL REFERENCES public.profiles(id),
  update_type TEXT NOT NULL CHECK (update_type IN ('CREATED', 'CLAIMED', 'PROGRESS', 'FULFILLED', 'CLOSED')),
  quantity_delta INTEGER NOT NULL DEFAULT 0,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_profile_id UUID REFERENCES public.profiles(id),
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  details JSONB NOT NULL DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_disaster_locations_disaster ON public.disaster_locations(disaster_id);
CREATE INDEX IF NOT EXISTS idx_org_members_org_profile ON public.organization_memberships(organization_id, profile_id);
CREATE INDEX IF NOT EXISTS idx_relief_projects_org ON public.relief_projects(organization_id);
CREATE INDEX IF NOT EXISTS idx_relief_requirements_disaster ON public.relief_requirements(disaster_id, organization_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs(entity_type, entity_id);


-- ============================================================
-- PART 3: CROSS-ORG HELPER FUNCTIONS & STRICT RLS POLICIES
-- ============================================================

CREATE OR REPLACE FUNCTION public.is_active_org_member(
  p_org_id UUID,
  p_roles org_member_role[] DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_memberships m
    JOIN public.profiles p ON p.id = m.profile_id
    WHERE m.organization_id = p_org_id
      AND m.status = 'ACTIVE'
      AND p.auth_user_id = (SELECT auth.uid())
      AND p.verification_status = 'APPROVED'
      AND (p_roles IS NULL OR m.member_role = ANY(p_roles))
  );
$$;

-- Disasters & Locations
ALTER TABLE public.disasters ENABLE ROW LEVEL SECURITY;
CREATE POLICY "disasters_select_all"
  ON public.disasters FOR SELECT
  TO authenticated, anon
  USING (true);

CREATE POLICY "disasters_write_admin"
  ON public.disasters FOR ALL
  TO authenticated
  USING ((SELECT get_my_role()) = 'ADMIN')
  WITH CHECK ((SELECT get_my_role()) = 'ADMIN');

ALTER TABLE public.disaster_locations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "disaster_locations_select_all"
  ON public.disaster_locations FOR SELECT
  TO authenticated, anon
  USING (true);

CREATE POLICY "disaster_locations_write_admin"
  ON public.disaster_locations FOR ALL
  TO authenticated
  USING ((SELECT get_my_role()) = 'ADMIN')
  WITH CHECK ((SELECT get_my_role()) = 'ADMIN');

-- Organizations (verified directory visible; unverified/rejected restricted to creator/members/admin)
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "organizations_select_isolated"
  ON public.organizations FOR SELECT
  TO authenticated
  USING (
    verification_status = 'VERIFIED'
    OR created_by = (SELECT get_my_profile_id())
    OR public.is_active_org_member(id, NULL)
    OR (SELECT get_my_role()) = 'ADMIN'
  );

CREATE POLICY "organizations_insert_authenticated"
  ON public.organizations FOR INSERT
  TO authenticated
  WITH CHECK (
    created_by = (SELECT get_my_profile_id())
    AND verification_status IN ('UNVERIFIED', 'PENDING_REVIEW')
  );

CREATE POLICY "organizations_update_isolated"
  ON public.organizations FOR UPDATE
  TO authenticated
  USING (
    (SELECT get_my_role()) = 'ADMIN'
    OR public.is_active_org_member(id, ARRAY['ORG_ADMIN']::org_member_role[])
  )
  WITH CHECK (
    (SELECT get_my_role()) = 'ADMIN'
    OR public.is_active_org_member(id, ARRAY['ORG_ADMIN']::org_member_role[])
  );

-- Organization Memberships (strictly cross-org isolated)
ALTER TABLE public.organization_memberships ENABLE ROW LEVEL SECURITY;
CREATE POLICY "org_memberships_select_isolated"
  ON public.organization_memberships FOR SELECT
  TO authenticated
  USING (
    profile_id = (SELECT get_my_profile_id())
    OR public.is_active_org_member(organization_id, ARRAY['ORG_ADMIN', 'COORDINATOR']::org_member_role[])
    OR (SELECT get_my_role()) = 'ADMIN'
  );

CREATE POLICY "org_memberships_write_org_admin"
  ON public.organization_memberships FOR ALL
  TO authenticated
  USING (
    (SELECT get_my_role()) = 'ADMIN'
    OR public.is_active_org_member(organization_id, ARRAY['ORG_ADMIN']::org_member_role[])
  )
  WITH CHECK (
    (SELECT get_my_role()) = 'ADMIN'
    OR public.is_active_org_member(organization_id, ARRAY['ORG_ADMIN']::org_member_role[])
  );

-- Relief Projects (active public projects from verified orgs discoverable; DRAFT/PAUSED isolated to owning org)
ALTER TABLE public.relief_projects ENABLE ROW LEVEL SECURITY;
CREATE POLICY "relief_projects_select_isolated"
  ON public.relief_projects FOR SELECT
  TO authenticated
  USING (
    (
      status = 'ACTIVE'
      AND EXISTS (
        SELECT 1 FROM public.organizations o
        WHERE o.id = organization_id AND o.verification_status = 'VERIFIED'
      )
    )
    OR public.is_active_org_member(organization_id, NULL)
    OR (SELECT get_my_role()) = 'ADMIN'
  );

CREATE POLICY "relief_projects_write_verified_org"
  ON public.relief_projects FOR ALL
  TO authenticated
  USING (
    (SELECT get_my_role()) = 'ADMIN'
    OR public.is_active_org_member(organization_id, ARRAY['ORG_ADMIN', 'COORDINATOR']::org_member_role[])
  )
  WITH CHECK (
    (
      (SELECT get_my_role()) = 'ADMIN'
      OR public.is_active_org_member(organization_id, ARRAY['ORG_ADMIN', 'COORDINATOR']::org_member_role[])
    )
    AND EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = organization_id AND o.verification_status = 'VERIFIED'
    )
  );

-- Relief Requirements & Updates
ALTER TABLE public.relief_requirements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "relief_requirements_select"
  ON public.relief_requirements FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = organization_id AND o.verification_status = 'VERIFIED'
    )
    OR public.is_active_org_member(organization_id, NULL)
    OR (SELECT get_my_role()) = 'ADMIN'
  );

CREATE POLICY "relief_requirements_write_verified_org"
  ON public.relief_requirements FOR ALL
  TO authenticated
  USING (
    (SELECT get_my_role()) = 'ADMIN'
    OR public.is_active_org_member(organization_id, ARRAY['ORG_ADMIN', 'COORDINATOR']::org_member_role[])
  )
  WITH CHECK (
    (
      (SELECT get_my_role()) = 'ADMIN'
      OR public.is_active_org_member(organization_id, ARRAY['ORG_ADMIN', 'COORDINATOR']::org_member_role[])
    )
    AND EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = organization_id AND o.verification_status = 'VERIFIED'
    )
  );

ALTER TABLE public.requirement_updates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "requirement_updates_select_isolated"
  ON public.requirement_updates FOR SELECT
  TO authenticated
  USING (
    public.is_active_org_member(organization_id, NULL)
    OR (SELECT get_my_role()) = 'ADMIN'
  );

CREATE POLICY "requirement_updates_insert_isolated"
  ON public.requirement_updates FOR INSERT
  TO authenticated
  WITH CHECK (
    actor_profile_id = (SELECT get_my_profile_id())
    AND (
      public.is_active_org_member(organization_id, ARRAY['ORG_ADMIN', 'COORDINATOR', 'SUPERVISOR']::org_member_role[])
      OR (SELECT get_my_role()) = 'ADMIN'
    )
  );

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "audit_logs_select_admin"
  ON public.audit_logs FOR SELECT
  TO authenticated
  USING ((SELECT get_my_role()) = 'ADMIN');


-- ============================================================
-- PART 4: TRANSACTIONAL SERVER RPCs
-- ============================================================

CREATE OR REPLACE FUNCTION public.verify_organization(
  p_org_id UUID,
  p_status org_verification_status,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _caller_id UUID;
  _caller_role user_role;
  _created_by UUID;
  _org_name TEXT;
BEGIN
  SELECT id, role INTO _caller_id, _caller_role
  FROM public.profiles
  WHERE auth_user_id = (SELECT auth.uid())
  LIMIT 1;

  IF _caller_role != 'ADMIN' THEN
    RAISE EXCEPTION 'Unauthorized: only ADMIN may verify or suspend organizations';
  END IF;

  SELECT created_by, name INTO _created_by, _org_name
  FROM public.organizations
  WHERE id = p_org_id;

  IF _org_name IS NULL THEN
    RAISE EXCEPTION 'Organization not found';
  END IF;

  IF _created_by = _caller_id AND p_status = 'VERIFIED' THEN
    RAISE EXCEPTION 'Self-verification prohibited: organization creator cannot approve their own organization';
  END IF;

  UPDATE public.organizations
  SET verification_status = p_status,
      verified_by = _caller_id,
      verified_at = NOW(),
      verification_notes = p_notes,
      updated_at = NOW()
  WHERE id = p_org_id;

  INSERT INTO public.audit_logs (actor_profile_id, action, entity_type, entity_id, details)
  VALUES (_caller_id, 'VERIFY_ORGANIZATION', 'organizations', p_org_id, jsonb_build_object('status', p_status, 'notes', p_notes));

  RETURN jsonb_build_object('organization_id', p_org_id, 'name', _org_name, 'verification_status', p_status);
END;
$$;
