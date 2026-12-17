-- ============================================================
-- Suraksha Phase 4 Migration:
-- Volunteer Shifts, Applications, Assignments, Capacity Locks
-- & Deterministic Eligibility-First Matching RPCs
-- ============================================================

DO $$ BEGIN
  CREATE TYPE shift_status AS ENUM ('OPEN', 'FILLED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE application_status AS ENUM ('PENDING', 'SHORTLISTED', 'APPROVED', 'REJECTED', 'WITHDRAWN');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE assignment_status AS ENUM ('OFFERED', 'ACCEPTED', 'DECLINED', 'COMPLETED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Optional coarse/site coordinates on disaster_locations for radial distance calculation
ALTER TABLE public.disaster_locations
  ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;

ALTER TABLE public.volunteer_profiles
  ADD COLUMN IF NOT EXISTS coarse_lat DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS coarse_lng DOUBLE PRECISION;

CREATE TABLE IF NOT EXISTS public.volunteer_shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  disaster_id UUID NOT NULL REFERENCES public.disasters(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  project_id UUID REFERENCES public.relief_projects(id) ON DELETE SET NULL,
  requirement_id UUID REFERENCES public.relief_requirements(id) ON DELETE SET NULL,
  location_id UUID REFERENCES public.disaster_locations(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  participation_mode TEXT NOT NULL CHECK (participation_mode IN ('FIELD', 'CITY_REMOTE')),
  affiliation_policy TEXT NOT NULL DEFAULT 'ANY_VERIFIED'
    CHECK (affiliation_policy IN ('ANY_VERIFIED', 'NGO_ONLY', 'INDEPENDENT_ONLY')),
  required_skill_category TEXT CHECK (required_skill_category IN ('MEDICAL', 'RESCUE', 'LOGISTICS', 'SHELTER', 'COMMUNICATION', 'FAMILY_DESK', 'GENERAL')),
  required_credential_keyword TEXT,
  safety_tier TEXT NOT NULL DEFAULT 'STANDARD' CHECK (safety_tier IN ('STANDARD', 'QUALIFIED_ONLY')),
  min_hours_required INTEGER NOT NULL DEFAULT 4 CHECK (min_hours_required > 0),
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  max_capacity INTEGER NOT NULL CHECK (max_capacity > 0),
  assigned_count INTEGER NOT NULL DEFAULT 0 CHECK (assigned_count >= 0 AND assigned_count <= max_capacity),
  service_radius_km DOUBLE PRECISION NOT NULL DEFAULT 50.0,
  status shift_status NOT NULL DEFAULT 'OPEN',
  created_by UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT valid_shift_window CHECK (ends_at > starts_at)
);

CREATE TABLE IF NOT EXISTS public.volunteer_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shift_id UUID NOT NULL REFERENCES public.volunteer_shifts(id) ON DELETE CASCADE,
  volunteer_profile_id UUID NOT NULL REFERENCES public.volunteer_profiles(id) ON DELETE CASCADE,
  application_note TEXT,
  eligibility_snapshot JSONB NOT NULL DEFAULT '{}'::JSONB,
  status application_status NOT NULL DEFAULT 'PENDING',
  reviewed_by UUID REFERENCES public.profiles(id),
  reviewed_at TIMESTAMPTZ,
  decision_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (shift_id, volunteer_profile_id)
);

CREATE TABLE IF NOT EXISTS public.volunteer_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shift_id UUID NOT NULL REFERENCES public.volunteer_shifts(id) ON DELETE CASCADE,
  volunteer_profile_id UUID NOT NULL REFERENCES public.volunteer_profiles(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  application_id UUID REFERENCES public.volunteer_applications(id) ON DELETE SET NULL,
  assigned_by UUID NOT NULL REFERENCES public.profiles(id),
  status assignment_status NOT NULL DEFAULT 'OFFERED',
  accepted_at TIMESTAMPTZ,
  declined_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (shift_id, volunteer_profile_id)
);

CREATE INDEX IF NOT EXISTS idx_volunteer_shifts_org_status ON public.volunteer_shifts(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_volunteer_apps_shift ON public.volunteer_applications(shift_id, status);
CREATE INDEX IF NOT EXISTS idx_volunteer_assign_vol ON public.volunteer_assignments(volunteer_profile_id, status);

-- ============================================================
-- RLS POLICIES (Strict Org Isolation + Volunteer Ownership)
-- ============================================================

ALTER TABLE public.volunteer_shifts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "volunteer_shifts_select"
  ON public.volunteer_shifts FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = organization_id AND o.verification_status = 'VERIFIED'
    )
    OR public.is_active_org_member(organization_id, NULL)
    OR (SELECT get_my_role()) = 'ADMIN'
  );

CREATE POLICY "volunteer_shifts_write_verified_org"
  ON public.volunteer_shifts FOR ALL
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

ALTER TABLE public.volunteer_applications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "volunteer_applications_select_isolated"
  ON public.volunteer_applications FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.volunteer_profiles vp
      WHERE vp.id = volunteer_profile_id AND vp.profile_id = (SELECT get_my_profile_id())
    )
    OR EXISTS (
      SELECT 1 FROM public.volunteer_shifts vs
      WHERE vs.id = shift_id
        AND public.is_active_org_member(vs.organization_id, ARRAY['ORG_ADMIN', 'COORDINATOR', 'SUPERVISOR']::org_member_role[])
    )
    OR (SELECT get_my_role()) = 'ADMIN'
  );

CREATE POLICY "volunteer_applications_insert_own"
  ON public.volunteer_applications FOR INSERT
  TO authenticated
  WITH CHECK (
    status = 'PENDING'
    AND EXISTS (
      SELECT 1 FROM public.volunteer_profiles vp
      WHERE vp.id = volunteer_profile_id AND vp.profile_id = (SELECT get_my_profile_id())
    )
  );

ALTER TABLE public.volunteer_assignments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "volunteer_assignments_select_isolated"
  ON public.volunteer_assignments FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.volunteer_profiles vp
      WHERE vp.id = volunteer_profile_id AND vp.profile_id = (SELECT get_my_profile_id())
    )
    OR public.is_active_org_member(organization_id, ARRAY['ORG_ADMIN', 'COORDINATOR', 'SUPERVISOR']::org_member_role[])
    OR (SELECT get_my_role()) = 'ADMIN'
  );

-- ============================================================
-- TRANSACTIONAL RPC: CAPACITY-PROTECTED ASSIGNMENT ACCEPTANCE
-- Reserves seat atomically with SELECT ... FOR UPDATE on volunteer_shifts
-- ============================================================

CREATE OR REPLACE FUNCTION public.accept_volunteer_assignment(
  p_assignment_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _caller_id UUID;
  _assign RECORD;
  _shift RECORD;
BEGIN
  SELECT id INTO _caller_id
  FROM public.profiles
  WHERE auth_user_id = (SELECT auth.uid())
  LIMIT 1;

  SELECT va.*, vp.profile_id AS owner_profile_id
  INTO _assign
  FROM public.volunteer_assignments va
  JOIN public.volunteer_profiles vp ON vp.id = va.volunteer_profile_id
  WHERE va.id = p_assignment_id
  FOR UPDATE;

  IF _assign.id IS NULL THEN
    RAISE EXCEPTION 'Assignment not found';
  END IF;

  IF _assign.owner_profile_id != _caller_id THEN
    RAISE EXCEPTION 'Unauthorized: only the assigned volunteer can accept this shift assignment';
  END IF;

  IF _assign.status != 'OFFERED' THEN
    RAISE EXCEPTION 'Assignment cannot be accepted from status: %', _assign.status;
  END IF;

  -- Lock shift row strictly to prevent concurrent oversubscription
  SELECT * INTO _shift
  FROM public.volunteer_shifts
  WHERE id = _assign.shift_id
  FOR UPDATE;

  IF _shift.status NOT IN ('OPEN', 'FILLED') OR _shift.assigned_count >= _shift.max_capacity THEN
    RAISE EXCEPTION 'Shift capacity exhausted (% / %)', _shift.assigned_count, _shift.max_capacity;
  END IF;

  UPDATE public.volunteer_assignments
  SET status = 'ACCEPTED',
      accepted_at = NOW(),
      updated_at = NOW()
  WHERE id = p_assignment_id;

  UPDATE public.volunteer_shifts
  SET assigned_count = assigned_count + 1,
      status = CASE WHEN assigned_count + 1 >= max_capacity THEN 'FILLED' ELSE status END,
      updated_at = NOW()
  WHERE id = _shift.id;

  INSERT INTO public.audit_logs (actor_profile_id, action, entity_type, entity_id, details)
  VALUES (_caller_id, 'ACCEPT_ASSIGNMENT', 'volunteer_assignments', p_assignment_id, jsonb_build_object('shift_id', _shift.id));

  RETURN jsonb_build_object(
    'assignment_id', p_assignment_id,
    'status', 'ACCEPTED',
    'shift_id', _shift.id,
    'assigned_count', _shift.assigned_count + 1,
    'max_capacity', _shift.max_capacity
  );
END;
$$;
