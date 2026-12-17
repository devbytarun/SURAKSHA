-- ============================================================
-- Suraksha Phase 6 Migration:
-- Attendance Events, Short-Lived Site Codes/QR Challenges,
-- Offline Sync Idempotency & Verified Service Hours Ledger
-- ============================================================

DO $$ BEGIN
  CREATE TYPE attendance_event_type AS ENUM ('CHECK_IN', 'CHECK_OUT');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE attendance_verification_status AS ENUM ('PENDING_REVIEW', 'APPROVED', 'REJECTED', 'EXCEPTION');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 1. Site-issued short-lived codes / QR challenges bound to shift & organization
CREATE TABLE IF NOT EXISTS public.site_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shift_id UUID NOT NULL REFERENCES public.volunteer_shifts(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  issued_by UUID NOT NULL REFERENCES public.profiles(id),
  expires_at TIMESTAMPTZ NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Immutable-keyed Attendance Events (one CHECK_IN & one CHECK_OUT per assignment)
CREATE TABLE IF NOT EXISTS public.attendance_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID NOT NULL REFERENCES public.volunteer_assignments(id) ON DELETE CASCADE,
  shift_id UUID NOT NULL REFERENCES public.volunteer_shifts(id) ON DELETE CASCADE,
  volunteer_profile_id UUID NOT NULL REFERENCES public.volunteer_profiles(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  event_type attendance_event_type NOT NULL,
  client_event_id TEXT NOT NULL,
  site_challenge_code TEXT,
  device_recorded_at TIMESTAMPTZ NOT NULL,
  server_received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_offline_draft BOOLEAN NOT NULL DEFAULT FALSE,
  accuracy_meters DOUBLE PRECISION,
  location_note TEXT,
  verification_status attendance_verification_status NOT NULL DEFAULT 'PENDING_REVIEW',
  reviewed_by UUID REFERENCES public.profiles(id),
  reviewed_at TIMESTAMPTZ,
  review_notes TEXT,
  UNIQUE (assignment_id, event_type),
  UNIQUE (volunteer_profile_id, client_event_id)
);

-- 3. Authoritative Service Hours Ledger (only populated by independent supervisor approval RPC)
CREATE TABLE IF NOT EXISTS public.service_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID UNIQUE NOT NULL REFERENCES public.volunteer_assignments(id) ON DELETE CASCADE,
  shift_id UUID NOT NULL REFERENCES public.volunteer_shifts(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  disaster_id UUID NOT NULL REFERENCES public.disasters(id) ON DELETE CASCADE,
  volunteer_profile_id UUID NOT NULL REFERENCES public.volunteer_profiles(id) ON DELETE CASCADE,
  check_in_event_id UUID NOT NULL REFERENCES public.attendance_events(id),
  check_out_event_id UUID NOT NULL REFERENCES public.attendance_events(id),
  approved_minutes INTEGER NOT NULL CHECK (approved_minutes > 0 AND approved_minutes <= 1440),
  approved_by UUID NOT NULL REFERENCES public.profiles(id),
  approval_notes TEXT,
  approved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_reversed BOOLEAN NOT NULL DEFAULT FALSE,
  reversed_reason TEXT
);

CREATE INDEX IF NOT EXISTS idx_site_challenges_shift ON public.site_challenges(shift_id, is_active);
CREATE INDEX IF NOT EXISTS idx_attendance_org_status ON public.attendance_events(organization_id, verification_status);
CREATE INDEX IF NOT EXISTS idx_service_ledger_vol ON public.service_ledger(volunteer_profile_id, is_reversed);
CREATE INDEX IF NOT EXISTS idx_service_ledger_org ON public.service_ledger(organization_id, disaster_id);

-- ============================================================
-- STRICT RLS POLICIES
-- ============================================================

ALTER TABLE public.site_challenges ENABLE ROW LEVEL SECURITY;
CREATE POLICY "site_challenges_select_org"
  ON public.site_challenges FOR SELECT
  TO authenticated
  USING (
    public.is_active_org_member(organization_id, NULL)
    OR (SELECT get_my_role()) = 'ADMIN'
  );

CREATE POLICY "site_challenges_insert_org_sup"
  ON public.site_challenges FOR INSERT
  TO authenticated
  WITH CHECK (
    issued_by = (SELECT get_my_profile_id())
    AND (
      public.is_active_org_member(organization_id, ARRAY['ORG_ADMIN', 'COORDINATOR', 'SUPERVISOR']::org_member_role[])
      OR (SELECT get_my_role()) = 'ADMIN'
    )
  );

ALTER TABLE public.attendance_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "attendance_events_select_scoped"
  ON public.attendance_events FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.volunteer_profiles vp
      WHERE vp.id = volunteer_profile_id AND vp.profile_id = (SELECT get_my_profile_id())
    )
    OR public.is_active_org_member(organization_id, ARRAY['ORG_ADMIN', 'COORDINATOR', 'SUPERVISOR']::org_member_role[])
    OR (SELECT get_my_role()) = 'ADMIN'
  );

ALTER TABLE public.service_ledger ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_ledger_select_scoped"
  ON public.service_ledger FOR SELECT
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
-- SERVER RPC: RECORD ATTENDANCE EVENT (CHECK-IN / CHECK-OUT)
-- ============================================================

CREATE OR REPLACE FUNCTION public.record_attendance_event(
  p_assignment_id UUID,
  p_event_type attendance_event_type,
  p_client_event_id TEXT,
  p_site_challenge_code TEXT DEFAULT NULL,
  p_device_recorded_at TIMESTAMPTZ DEFAULT NOW(),
  p_is_offline_draft BOOLEAN DEFAULT FALSE,
  p_accuracy_meters DOUBLE PRECISION DEFAULT NULL,
  p_location_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _caller_id UUID;
  _assign RECORD;
  _existing_replay UUID;
  _checkin RECORD;
  _challenge_ok BOOLEAN := FALSE;
  _event_id UUID;
BEGIN
  SELECT id INTO _caller_id
  FROM public.profiles
  WHERE auth_user_id = (SELECT auth.uid())
  LIMIT 1;

  IF _caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT va.*, vp.profile_id AS owner_profile_id
  INTO _assign
  FROM public.volunteer_assignments va
  JOIN public.volunteer_profiles vp ON vp.id = va.volunteer_profile_id
  WHERE va.id = p_assignment_id;

  IF _assign.id IS NULL THEN
    RAISE EXCEPTION 'Assignment not found';
  END IF;

  IF _assign.owner_profile_id != _caller_id THEN
    RAISE EXCEPTION 'Unauthorized: only the assigned volunteer can record check-in/check-out';
  END IF;

  IF _assign.status != 'ACCEPTED' THEN
    RAISE EXCEPTION 'Attendance requires ACCEPTED assignment status';
  END IF;

  -- Idempotent replay check
  SELECT id INTO _existing_replay
  FROM public.attendance_events
  WHERE volunteer_profile_id = _assign.volunteer_profile_id AND client_event_id = p_client_event_id
  LIMIT 1;

  IF _existing_replay IS NOT NULL THEN
    RETURN jsonb_build_object('event_id', _existing_replay, 'deduplicated', true);
  END IF;

  -- Duplicate check-in/check-out guard
  IF EXISTS (
    SELECT 1 FROM public.attendance_events
    WHERE assignment_id = p_assignment_id AND event_type = p_event_type
  ) THEN
    RAISE EXCEPTION 'Duplicate % event rejected for assignment', p_event_type;
  END IF;

  -- Ordering guard: CHECK_OUT requires existing CHECK_IN and valid timestamp
  IF p_event_type = 'CHECK_OUT' THEN
    SELECT * INTO _checkin
    FROM public.attendance_events
    WHERE assignment_id = p_assignment_id AND event_type = 'CHECK_IN'
    LIMIT 1;

    IF _checkin.id IS NULL THEN
      RAISE EXCEPTION 'Cannot record CHECK_OUT before CHECK_IN';
    END IF;
    IF p_device_recorded_at <= _checkin.device_recorded_at THEN
      RAISE EXCEPTION 'Invalid duration: CHECK_OUT time must be after CHECK_IN time';
    END IF;
  END IF;

  -- Short-lived site challenge validation for online submissions
  IF NOT p_is_offline_draft AND p_site_challenge_code IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.site_challenges
      WHERE shift_id = _assign.shift_id
        AND code = p_site_challenge_code
        AND is_active = TRUE
        AND expires_at >= NOW()
    ) INTO _challenge_ok;

    IF NOT _challenge_ok THEN
      RAISE EXCEPTION 'Invalid or expired site verification code';
    END IF;
  END IF;

  INSERT INTO public.attendance_events (
    assignment_id, shift_id, volunteer_profile_id, organization_id,
    event_type, client_event_id, site_challenge_code, device_recorded_at,
    is_offline_draft, accuracy_meters, location_note, verification_status
  ) VALUES (
    p_assignment_id, _assign.shift_id, _assign.volunteer_profile_id, _assign.organization_id,
    p_event_type, p_client_event_id, p_site_challenge_code, p_device_recorded_at,
    p_is_offline_draft, p_accuracy_meters, p_location_note, 'PENDING_REVIEW'
  )
  RETURNING id INTO _event_id;

  RETURN jsonb_build_object(
    'event_id', _event_id,
    'verification_status', 'PENDING_REVIEW',
    'deduplicated', false
  );
END;
$$;

-- ============================================================
-- SERVER RPC: INDEPENDENT SUPERVISOR APPROVAL -> SERVICE LEDGER
-- ============================================================

CREATE OR REPLACE FUNCTION public.approve_attendance_service_hours(
  p_assignment_id UUID,
  p_approve BOOLEAN,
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
  _assign RECORD;
  _shift RECORD;
  _in_ev RECORD;
  _out_ev RECORD;
  _minutes INTEGER;
  _ledger_id UUID;
BEGIN
  SELECT id, role INTO _caller_id, _caller_role
  FROM public.profiles
  WHERE auth_user_id = (SELECT auth.uid()) AND verification_status = 'APPROVED'
  LIMIT 1;

  SELECT va.*, vp.profile_id AS vol_owner_id
  INTO _assign
  FROM public.volunteer_assignments va
  JOIN public.volunteer_profiles vp ON vp.id = va.volunteer_profile_id
  WHERE va.id = p_assignment_id
  FOR UPDATE;

  IF _assign.id IS NULL THEN
    RAISE EXCEPTION 'Assignment not found';
  END IF;

  -- Strictly block self-approval
  IF _assign.vol_owner_id = _caller_id THEN
    RAISE EXCEPTION 'Self-approval prohibited: volunteer cannot approve their own attendance hours';
  END IF;

  IF NOT (
    _caller_role = 'ADMIN'
    OR public.is_active_org_member(_assign.organization_id, ARRAY['ORG_ADMIN', 'COORDINATOR', 'SUPERVISOR']::org_member_role[])
  ) THEN
    RAISE EXCEPTION 'Unauthorized: supervisor approval scoped strictly to hosting organization';
  END IF;

  -- Idempotency: reject duplicate ledger entry cleanly
  SELECT id INTO _ledger_id
  FROM public.service_ledger
  WHERE assignment_id = p_assignment_id AND NOT is_reversed
  LIMIT 1;
  IF _ledger_id IS NOT NULL THEN
    RAISE EXCEPTION 'Duplicate approval rejected: service hours already credited for assignment';
  END IF;

  SELECT * INTO _in_ev FROM public.attendance_events WHERE assignment_id = p_assignment_id AND event_type = 'CHECK_IN';
  SELECT * INTO _out_ev FROM public.attendance_events WHERE assignment_id = p_assignment_id AND event_type = 'CHECK_OUT';

  IF _in_ev.id IS NULL OR _out_ev.id IS NULL THEN
    RAISE EXCEPTION 'Both CHECK_IN and CHECK_OUT events are required before approval';
  END IF;

  IF NOT p_approve THEN
    UPDATE public.attendance_events
    SET verification_status = 'REJECTED', reviewed_by = _caller_id, reviewed_at = NOW(), review_notes = p_notes
    WHERE assignment_id = p_assignment_id;
    RETURN jsonb_build_object('assignment_id', p_assignment_id, 'status', 'REJECTED');
  END IF;

  _minutes := FLOOR(EXTRACT(EPOCH FROM (_out_ev.device_recorded_at - _in_ev.device_recorded_at)) / 60);
  IF _minutes <= 0 OR _minutes > 1440 THEN
    RAISE EXCEPTION 'Invalid shift duration (% minutes)', _minutes;
  END IF;

  SELECT * INTO _shift FROM public.volunteer_shifts WHERE id = _assign.shift_id;

  UPDATE public.attendance_events
  SET verification_status = 'APPROVED', reviewed_by = _caller_id, reviewed_at = NOW(), review_notes = p_notes
  WHERE assignment_id = p_assignment_id;

  INSERT INTO public.service_ledger (
    assignment_id, shift_id, organization_id, disaster_id, volunteer_profile_id,
    check_in_event_id, check_out_event_id, approved_minutes, approved_by, approval_notes
  ) VALUES (
    p_assignment_id, _assign.shift_id, _assign.organization_id, _shift.disaster_id, _assign.volunteer_profile_id,
    _in_ev.id, _out_ev.id, _minutes, _caller_id, p_notes
  )
  RETURNING id INTO _ledger_id;

  UPDATE public.volunteer_assignments SET status = 'COMPLETED', updated_at = NOW() WHERE id = p_assignment_id;

  INSERT INTO public.audit_logs (actor_profile_id, action, entity_type, entity_id, details)
  VALUES (_caller_id, 'APPROVE_SERVICE_HOURS', 'service_ledger', _ledger_id, jsonb_build_object('minutes', _minutes));

  RETURN jsonb_build_object('ledger_id', _ledger_id, 'approved_minutes', _minutes, 'status', 'APPROVED');
END;
$$;
