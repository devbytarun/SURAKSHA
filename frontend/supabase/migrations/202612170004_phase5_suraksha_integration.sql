-- ============================================================
-- Suraksha Phase 5 Migration:
-- SURAKSHA Core Integration, Disaster Case Provenance, Volunteer
-- Reporting Bridges & Controlled Information Exchange
-- ============================================================

-- 1. Compatibly extend existing reports table with disaster & volunteer provenance
ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS disaster_id UUID REFERENCES public.disasters(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS disaster_location_id UUID REFERENCES public.disaster_locations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reporting_organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS volunteer_profile_id UUID REFERENCES public.volunteer_profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS photo_consent_granted BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS family_consent_recorded BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS client_event_id TEXT;

CREATE INDEX IF NOT EXISTS idx_reports_disaster_id ON public.reports(disaster_id);
CREATE INDEX IF NOT EXISTS idx_reports_volunteer_id ON public.reports(volunteer_profile_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_reports_client_event_id
  ON public.reports(reporter_id, client_event_id)
  WHERE client_event_id IS NOT NULL;

-- 2. Shared Integration Events Table (non-PII operational provenance)
CREATE TABLE IF NOT EXISTS public.integration_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL CHECK (
    event_type IN (
      'VOLUNTEER_FOUND_REPORT',
      'CITY_VOLUNTEER_MISSING_ASSIST',
      'DIRECT_DISASTER_CASE_REPORT',
      'MATCH_VERIFICATION_DECISION'
    )
  ),
  disaster_id UUID REFERENCES public.disasters(id) ON DELETE SET NULL,
  location_id UUID REFERENCES public.disaster_locations(id) ON DELETE SET NULL,
  organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  volunteer_profile_id UUID REFERENCES public.volunteer_profiles(id) ON DELETE SET NULL,
  case_id UUID REFERENCES public.cases(id) ON DELETE CASCADE,
  case_uid TEXT,
  actor_profile_id UUID NOT NULL REFERENCES public.profiles(id),
  review_status TEXT NOT NULL DEFAULT 'SUBMITTED',
  metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_integration_events_disaster ON public.integration_events(disaster_id, event_type);
CREATE INDEX IF NOT EXISTS idx_integration_events_case ON public.integration_events(case_id);

-- 3. Strict RLS on integration_events (zero survivor PII, scoped by ownership / org / reviewer)
ALTER TABLE public.integration_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "integration_events_select_scoped"
  ON public.integration_events FOR SELECT
  TO authenticated
  USING (
    (SELECT get_my_role()) IN ('ADMIN', 'REVIEWER')
    OR actor_profile_id = (SELECT get_my_profile_id())
    OR (
      volunteer_profile_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.volunteer_profiles vp
        WHERE vp.id = volunteer_profile_id
          AND vp.profile_id = (SELECT get_my_profile_id())
      )
    )
    OR (
      organization_id IS NOT NULL
      AND public.is_active_org_member(organization_id, ARRAY['ORG_ADMIN', 'COORDINATOR', 'SUPERVISOR']::org_member_role[])
    )
  );

-- 4. RPC: Field Volunteer Found-Person Report Bridge (Verified Field Volunteer only)
CREATE OR REPLACE FUNCTION public.submit_volunteer_found_report(
  p_disaster_id UUID,
  p_location_id UUID,
  p_organization_id UUID DEFAULT NULL,
  p_comm_status communication_status DEFAULT 'UNKNOWN',
  p_found_location TEXT DEFAULT NULL,
  p_full_name TEXT DEFAULT NULL,
  p_approximate_age INTEGER DEFAULT NULL,
  p_gender TEXT DEFAULT NULL,
  p_clothing TEXT DEFAULT NULL,
  p_identifying_clue TEXT DEFAULT NULL,
  p_report_notes TEXT DEFAULT NULL,
  p_photo_consent_granted BOOLEAN DEFAULT FALSE,
  p_client_event_id TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _profile_id UUID;
  _vp RECORD;
  _case_id UUID;
  _case_uid TEXT;
  _report_id UUID;
BEGIN
  SELECT id INTO _profile_id
  FROM public.profiles
  WHERE auth_user_id = (SELECT auth.uid())
    AND verification_status = 'APPROVED'
  LIMIT 1;

  IF _profile_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: approved account required';
  END IF;

  SELECT * INTO _vp
  FROM public.volunteer_profiles
  WHERE profile_id = _profile_id
    AND verification_status = 'VERIFIED'
    AND participation_mode IN ('FIELD', 'BOTH')
  LIMIT 1;

  IF _vp.id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: VERIFIED field volunteer profile required for camp found-person intake';
  END IF;

  -- Idempotency check for offline retry safety
  IF p_client_event_id IS NOT NULL THEN
    SELECT r.case_id, c.case_uid, r.id
    INTO _case_id, _case_uid, _report_id
    FROM public.reports r
    JOIN public.cases c ON c.id = r.case_id
    WHERE r.reporter_id = _profile_id AND r.client_event_id = p_client_event_id
    LIMIT 1;

    IF _case_id IS NOT NULL THEN
      RETURN jsonb_build_object(
        'case_id', _case_id,
        'case_uid', _case_uid,
        'report_id', _report_id,
        'deduplicated', true
      );
    END IF;
  END IF;

  -- Always enter authoritative SURAKSHA workflow in SUBMITTED status (never auto-verified)
  INSERT INTO public.cases (case_type, status, created_by)
  VALUES ('FOUND', 'SUBMITTED', _profile_id)
  RETURNING id, case_uid INTO _case_id, _case_uid;

  INSERT INTO public.reports (
    case_id, reporter_id, source_type, comm_status, report_notes, found_location,
    found_at, disaster_id, disaster_location_id, reporting_organization_id,
    volunteer_profile_id, photo_consent_granted, client_event_id
  ) VALUES (
    _case_id, _profile_id, 'VOLUNTEER', p_comm_status, p_report_notes, p_found_location,
    NOW(), p_disaster_id, p_location_id, p_organization_id,
    _vp.id, p_photo_consent_granted, p_client_event_id
  )
  RETURNING id INTO _report_id;

  INSERT INTO public.person_attributes (
    report_id, full_name, approximate_age, gender, clothing, identifying_clue
  ) VALUES (
    _report_id, p_full_name, p_approximate_age, p_gender, p_clothing, p_identifying_clue
  );

  INSERT INTO public.integration_events (
    event_type, disaster_id, location_id, organization_id, volunteer_profile_id,
    case_id, case_uid, actor_profile_id, review_status
  ) VALUES (
    'VOLUNTEER_FOUND_REPORT', p_disaster_id, p_location_id, p_organization_id, _vp.id,
    _case_id, _case_uid, _profile_id, 'SUBMITTED'
  );

  RETURN jsonb_build_object(
    'case_id', _case_id,
    'case_uid', _case_uid,
    'report_id', _report_id,
    'status', 'SUBMITTED',
    'deduplicated', false
  );
END;
$$;

-- 5. RPC: City-Based Volunteer Missing-Person Assistance Bridge
CREATE OR REPLACE FUNCTION public.submit_city_missing_assistance(
  p_disaster_id UUID,
  p_location_id UUID DEFAULT NULL,
  p_family_consent_recorded BOOLEAN DEFAULT FALSE,
  p_full_name TEXT DEFAULT NULL,
  p_age INTEGER DEFAULT NULL,
  p_gender TEXT DEFAULT NULL,
  p_found_location TEXT DEFAULT NULL,
  p_clothing TEXT DEFAULT NULL,
  p_identifying_clue TEXT DEFAULT NULL,
  p_report_notes TEXT DEFAULT NULL,
  p_client_event_id TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _profile_id UUID;
  _vp RECORD;
  _case_id UUID;
  _case_uid TEXT;
  _report_id UUID;
BEGIN
  IF NOT p_family_consent_recorded THEN
    RAISE EXCEPTION 'Consent required: family knowledge and explicit consent must be recorded';
  END IF;

  SELECT id INTO _profile_id
  FROM public.profiles
  WHERE auth_user_id = (SELECT auth.uid())
    AND verification_status = 'APPROVED'
  LIMIT 1;

  IF _profile_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: approved account required';
  END IF;

  SELECT * INTO _vp
  FROM public.volunteer_profiles
  WHERE profile_id = _profile_id
    AND verification_status = 'VERIFIED'
    AND participation_mode IN ('CITY_REMOTE', 'BOTH')
  LIMIT 1;

  IF _vp.id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: VERIFIED city-remote volunteer profile required';
  END IF;

  INSERT INTO public.cases (case_type, status, created_by)
  VALUES ('MISSING', 'SUBMITTED', _profile_id)
  RETURNING id, case_uid INTO _case_id, _case_uid;

  INSERT INTO public.reports (
    case_id, reporter_id, source_type, comm_status, report_notes, found_location,
    disaster_id, disaster_location_id, volunteer_profile_id, family_consent_recorded, client_event_id
  ) VALUES (
    _case_id, _profile_id, 'VOLUNTEER', 'CAN_COMMUNICATE', p_report_notes, p_found_location,
    p_disaster_id, p_location_id, _vp.id, TRUE, p_client_event_id
  )
  RETURNING id INTO _report_id;

  INSERT INTO public.person_attributes (
    report_id, full_name, age, gender, clothing, identifying_clue
  ) VALUES (
    _report_id, p_full_name, p_age, p_gender, p_clothing, p_identifying_clue
  );

  INSERT INTO public.integration_events (
    event_type, disaster_id, location_id, volunteer_profile_id,
    case_id, case_uid, actor_profile_id, review_status
  ) VALUES (
    'CITY_VOLUNTEER_MISSING_ASSIST', p_disaster_id, p_location_id, _vp.id,
    _case_id, _case_uid, _profile_id, 'SUBMITTED'
  );

  RETURN jsonb_build_object(
    'case_id', _case_id,
    'case_uid', _case_uid,
    'report_id', _report_id,
    'status', 'SUBMITTED'
  );
END;
$$;
