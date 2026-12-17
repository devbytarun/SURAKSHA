-- ============================================================
-- Suraksha Phase 3 Migration:
-- Volunteer Ecosystem: Profiles, Skills, Credentials,
-- Affiliation Modes, Availability, Consent & Verification RPCs
-- ============================================================

DO $$ BEGIN
  CREATE TYPE volunteer_verification_status AS ENUM (
    'UNVERIFIED', 'PENDING_REVIEW', 'VERIFIED', 'SUSPENDED', 'REJECTED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE credential_verification_status AS ENUM (
    'SELF_DECLARED', 'PENDING_REVIEW', 'VERIFIED', 'EXPIRED', 'REJECTED', 'REVOKED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.volunteer_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID UNIQUE NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  contact_phone TEXT,
  contact_email TEXT,
  city TEXT NOT NULL,
  district TEXT NOT NULL,
  state TEXT NOT NULL,
  emergency_contact_name TEXT,
  emergency_contact_phone TEXT,
  languages TEXT[] NOT NULL DEFAULT '{}',
  experience_summary TEXT NOT NULL DEFAULT '',
  availability_status TEXT NOT NULL DEFAULT 'IMMEDIATE'
    CHECK (availability_status IN ('IMMEDIATE', 'WEEKDAYS', 'WEEKENDS', 'ON_CALL', 'UNAVAILABLE')),
  availability_hours_per_week INTEGER NOT NULL DEFAULT 8 CHECK (availability_hours_per_week >= 0 AND availability_hours_per_week <= 168),
  participation_mode TEXT NOT NULL DEFAULT 'FIELD'
    CHECK (participation_mode IN ('FIELD', 'CITY_REMOTE', 'BOTH')),
  affiliation_type TEXT NOT NULL DEFAULT 'INDEPENDENT'
    CHECK (affiliation_type IN ('INDEPENDENT', 'NGO_AFFILIATED')),
  affiliated_org_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  preferred_activities TEXT[] NOT NULL DEFAULT '{}',
  verification_status volunteer_verification_status NOT NULL DEFAULT 'UNVERIFIED',
  verified_by UUID REFERENCES public.profiles(id),
  verified_at TIMESTAMPTZ,
  verification_notes TEXT,
  consent_location_checkin BOOLEAN NOT NULL DEFAULT FALSE,
  consent_personal_info_org BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.volunteer_skills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  volunteer_profile_id UUID NOT NULL REFERENCES public.volunteer_profiles(id) ON DELETE CASCADE,
  skill_name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('MEDICAL', 'RESCUE', 'LOGISTICS', 'SHELTER', 'COMMUNICATION', 'FAMILY_DESK', 'GENERAL')),
  experience_years INTEGER NOT NULL DEFAULT 0 CHECK (experience_years >= 0),
  is_hazardous_skill BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (volunteer_profile_id, skill_name)
);

CREATE TABLE IF NOT EXISTS public.volunteer_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  volunteer_profile_id UUID NOT NULL REFERENCES public.volunteer_profiles(id) ON DELETE CASCADE,
  skill_id UUID REFERENCES public.volunteer_skills(id) ON DELETE SET NULL,
  credential_title TEXT NOT NULL,
  issuer_name TEXT NOT NULL,
  certificate_number TEXT,
  evidence_reference TEXT,
  issued_at DATE,
  expires_at DATE,
  status credential_verification_status NOT NULL DEFAULT 'SELF_DECLARED',
  verified_by UUID REFERENCES public.profiles(id),
  verified_at TIMESTAMPTZ,
  review_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_volunteer_profiles_location ON public.volunteer_profiles(state, city, verification_status);
CREATE INDEX IF NOT EXISTS idx_volunteer_profiles_org ON public.volunteer_profiles(affiliated_org_id);
CREATE INDEX IF NOT EXISTS idx_volunteer_skills_profile ON public.volunteer_skills(volunteer_profile_id);
CREATE INDEX IF NOT EXISTS idx_volunteer_creds_profile_status ON public.volunteer_credentials(volunteer_profile_id, status);

-- ============================================================
-- TRIGGER: Prevent volunteers from self-verifying status or credentials
-- ============================================================

CREATE OR REPLACE FUNCTION public.protect_volunteer_verification_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _caller_role user_role;
BEGIN
  IF current_user IN ('postgres', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  SELECT role INTO _caller_role
  FROM public.profiles
  WHERE auth_user_id = (SELECT auth.uid())
  LIMIT 1;

  IF TG_TABLE_NAME = 'volunteer_profiles' THEN
    IF NEW.verification_status IS DISTINCT FROM OLD.verification_status
      AND COALESCE(_caller_role::TEXT, '') != 'ADMIN' THEN
      RAISE EXCEPTION 'Unauthorized: volunteers cannot self-verify or alter verification_status';
    END IF;
  ELSIF TG_TABLE_NAME = 'volunteer_credentials' THEN
    IF NEW.status IS DISTINCT FROM OLD.status
      AND NEW.status IN ('VERIFIED', 'REJECTED', 'REVOKED')
      AND COALESCE(_caller_role::TEXT, '') NOT IN ('ADMIN', 'NGO') THEN
      RAISE EXCEPTION 'Unauthorized: credential verification requires ADMIN or authorized NGO reviewer';
    END IF;
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_volunteer_profile_status ON public.volunteer_profiles;
CREATE TRIGGER trg_protect_volunteer_profile_status
  BEFORE UPDATE ON public.volunteer_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_volunteer_verification_columns();

DROP TRIGGER IF EXISTS trg_protect_volunteer_credential_status ON public.volunteer_credentials;
CREATE TRIGGER trg_protect_volunteer_credential_status
  BEFORE UPDATE ON public.volunteer_credentials
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_volunteer_verification_columns();

-- ============================================================
-- RLS POLICIES (Strict Consent & Affiliation Isolation)
-- ============================================================

ALTER TABLE public.volunteer_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "volunteer_profiles_select_scoped"
  ON public.volunteer_profiles FOR SELECT
  TO authenticated
  USING (
    profile_id = (SELECT get_my_profile_id())
    OR (SELECT get_my_role()) = 'ADMIN'
    OR (
      affiliated_org_id IS NOT NULL
      AND consent_personal_info_org = TRUE
      AND public.is_active_org_member(affiliated_org_id, ARRAY['ORG_ADMIN', 'COORDINATOR', 'SUPERVISOR']::org_member_role[])
    )
  );

CREATE POLICY "volunteer_profiles_insert_own"
  ON public.volunteer_profiles FOR INSERT
  TO authenticated
  WITH CHECK (
    profile_id = (SELECT get_my_profile_id())
    AND verification_status IN ('UNVERIFIED', 'PENDING_REVIEW')
  );

CREATE POLICY "volunteer_profiles_update_own_or_admin"
  ON public.volunteer_profiles FOR UPDATE
  TO authenticated
  USING (
    profile_id = (SELECT get_my_profile_id())
    OR (SELECT get_my_role()) = 'ADMIN'
  )
  WITH CHECK (
    profile_id = (SELECT get_my_profile_id())
    OR (SELECT get_my_role()) = 'ADMIN'
  );

ALTER TABLE public.volunteer_skills ENABLE ROW LEVEL SECURITY;

CREATE POLICY "volunteer_skills_select_scoped"
  ON public.volunteer_skills FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.volunteer_profiles vp
      WHERE vp.id = volunteer_profile_id
        AND (
          vp.profile_id = (SELECT get_my_profile_id())
          OR (SELECT get_my_role()) = 'ADMIN'
          OR (
            vp.affiliated_org_id IS NOT NULL
            AND vp.consent_personal_info_org = TRUE
            AND public.is_active_org_member(vp.affiliated_org_id, ARRAY['ORG_ADMIN', 'COORDINATOR']::org_member_role[])
          )
        )
    )
  );

CREATE POLICY "volunteer_skills_manage_own"
  ON public.volunteer_skills FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.volunteer_profiles vp
      WHERE vp.id = volunteer_profile_id AND vp.profile_id = (SELECT get_my_profile_id())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.volunteer_profiles vp
      WHERE vp.id = volunteer_profile_id AND vp.profile_id = (SELECT get_my_profile_id())
    )
  );

ALTER TABLE public.volunteer_credentials ENABLE ROW LEVEL SECURITY;

CREATE POLICY "volunteer_credentials_select_scoped"
  ON public.volunteer_credentials FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.volunteer_profiles vp
      WHERE vp.id = volunteer_profile_id
        AND (
          vp.profile_id = (SELECT get_my_profile_id())
          OR (SELECT get_my_role()) = 'ADMIN'
          OR (
            vp.affiliated_org_id IS NOT NULL
            AND vp.consent_personal_info_org = TRUE
            AND public.is_active_org_member(vp.affiliated_org_id, ARRAY['ORG_ADMIN', 'COORDINATOR']::org_member_role[])
          )
        )
    )
  );

CREATE POLICY "volunteer_credentials_insert_own"
  ON public.volunteer_credentials FOR INSERT
  TO authenticated
  WITH CHECK (
    status IN ('SELF_DECLARED', 'PENDING_REVIEW')
    AND EXISTS (
      SELECT 1 FROM public.volunteer_profiles vp
      WHERE vp.id = volunteer_profile_id AND vp.profile_id = (SELECT get_my_profile_id())
    )
  );

-- ============================================================
-- TRANSACTIONAL RPCs FOR VOLUNTEER & CREDENTIAL VERIFICATION
-- ============================================================

CREATE OR REPLACE FUNCTION public.verify_volunteer_profile(
  p_volunteer_profile_id UUID,
  p_status volunteer_verification_status,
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
  _owner_profile_id UUID;
  _v_name TEXT;
BEGIN
  SELECT id, role INTO _caller_id, _caller_role
  FROM public.profiles
  WHERE auth_user_id = (SELECT auth.uid())
  LIMIT 1;

  IF _caller_role != 'ADMIN' THEN
    RAISE EXCEPTION 'Unauthorized: only ADMIN can verify volunteer identity status';
  END IF;

  SELECT profile_id, full_name INTO _owner_profile_id, _v_name
  FROM public.volunteer_profiles
  WHERE id = p_volunteer_profile_id;

  IF _v_name IS NULL THEN
    RAISE EXCEPTION 'Volunteer profile not found';
  END IF;

  IF _owner_profile_id = _caller_id AND p_status = 'VERIFIED' THEN
    RAISE EXCEPTION 'Self-verification prohibited: user cannot verify their own volunteer profile';
  END IF;

  UPDATE public.volunteer_profiles
  SET verification_status = p_status,
      verified_by = _caller_id,
      verified_at = NOW(),
      verification_notes = p_notes,
      updated_at = NOW()
  WHERE id = p_volunteer_profile_id;

  INSERT INTO public.audit_logs (actor_profile_id, action, entity_type, entity_id, details)
  VALUES (_caller_id, 'VERIFY_VOLUNTEER_PROFILE', 'volunteer_profiles', p_volunteer_profile_id, jsonb_build_object('status', p_status, 'notes', p_notes));

  RETURN jsonb_build_object('volunteer_profile_id', p_volunteer_profile_id, 'verification_status', p_status);
END;
$$;

CREATE OR REPLACE FUNCTION public.review_volunteer_credential(
  p_credential_id UUID,
  p_status credential_verification_status,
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
  _owner_profile_id UUID;
  _org_id UUID;
BEGIN
  SELECT id, role INTO _caller_id, _caller_role
  FROM public.profiles
  WHERE auth_user_id = (SELECT auth.uid())
  LIMIT 1;

  SELECT vp.profile_id, vp.affiliated_org_id
  INTO _owner_profile_id, _org_id
  FROM public.volunteer_credentials vc
  JOIN public.volunteer_profiles vp ON vp.id = vc.volunteer_profile_id
  WHERE vc.id = p_credential_id;

  IF _owner_profile_id IS NULL THEN
    RAISE EXCEPTION 'Credential record not found';
  END IF;

  IF _owner_profile_id = _caller_id THEN
    RAISE EXCEPTION 'Self-approval prohibited: volunteer cannot verify their own credential';
  END IF;

  IF NOT (
    _caller_role = 'ADMIN'
    OR (
      _org_id IS NOT NULL
      AND public.is_active_org_member(_org_id, ARRAY['ORG_ADMIN', 'COORDINATOR']::org_member_role[])
    )
  ) THEN
    RAISE EXCEPTION 'Unauthorized: ADMIN or affiliated verified NGO coordinator required to review credentials';
  END IF;

  UPDATE public.volunteer_credentials
  SET status = p_status,
      verified_by = _caller_id,
      verified_at = NOW(),
      review_notes = p_notes,
      updated_at = NOW()
  WHERE id = p_credential_id;

  INSERT INTO public.audit_logs (actor_profile_id, action, entity_type, entity_id, details)
  VALUES (_caller_id, 'REVIEW_VOLUNTEER_CREDENTIAL', 'volunteer_credentials', p_credential_id, jsonb_build_object('status', p_status, 'notes', p_notes));

  RETURN jsonb_build_object('credential_id', p_credential_id, 'status', p_status);
END;
$$;
