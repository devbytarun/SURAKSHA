-- ============================================================
-- Suraksha Phase 7 Migration:
-- Relief Deliveries, Confirmation Workflow, Sponsor Allocations
-- & Redacted CSR Impact Reporting Views / RPCs
-- ============================================================

DO $$ BEGIN
  CREATE TYPE delivery_confirmation_status AS ENUM ('PENDING_CONFIRMATION', 'CONFIRMED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 1. Separate Relief Deliveries Table (distinct from volunteer attendance_events & service_ledger)
CREATE TABLE IF NOT EXISTS public.relief_deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requirement_id UUID NOT NULL REFERENCES public.relief_requirements(id) ON DELETE CASCADE,
  disaster_id UUID NOT NULL REFERENCES public.disasters(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  project_id UUID REFERENCES public.relief_projects(id) ON DELETE SET NULL,
  location_id UUID REFERENCES public.disaster_locations(id) ON DELETE SET NULL,
  item_label TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL,
  evidence_reference TEXT,
  client_event_id TEXT NOT NULL,
  submitted_by UUID NOT NULL REFERENCES public.profiles(id),
  confirmation_status delivery_confirmation_status NOT NULL DEFAULT 'PENDING_CONFIRMATION',
  confirmed_by UUID REFERENCES public.profiles(id),
  confirmed_at TIMESTAMPTZ,
  confirmation_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, client_event_id)
);

-- 2. Sponsor Funded Project Allocations (scopes CSR read access strictly to funded projects)
CREATE TABLE IF NOT EXISTS public.sponsor_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sponsor_name TEXT NOT NULL,
  sponsor_profile_id UUID NOT NULL REFERENCES public.profiles(id),
  project_id UUID NOT NULL REFERENCES public.relief_projects(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  disaster_id UUID NOT NULL REFERENCES public.disasters(id) ON DELETE CASCADE,
  reporting_period TEXT NOT NULL,
  committed_scope_note TEXT NOT NULL DEFAULT '',
  created_by UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (sponsor_profile_id, project_id)
);

CREATE INDEX IF NOT EXISTS idx_relief_deliveries_req ON public.relief_deliveries(requirement_id, confirmation_status);
CREATE INDEX IF NOT EXISTS idx_relief_deliveries_org ON public.relief_deliveries(organization_id, disaster_id);
CREATE INDEX IF NOT EXISTS idx_sponsor_alloc_profile ON public.sponsor_allocations(sponsor_profile_id);

-- ============================================================
-- STRICT RLS POLICIES
-- ============================================================

ALTER TABLE public.relief_deliveries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "relief_deliveries_select_isolated"
  ON public.relief_deliveries FOR SELECT
  TO authenticated
  USING (
    submitted_by = (SELECT get_my_profile_id())
    OR public.is_active_org_member(organization_id, NULL)
    OR (SELECT get_my_role()) = 'ADMIN'
  );

CREATE POLICY "relief_deliveries_insert_org"
  ON public.relief_deliveries FOR INSERT
  TO authenticated
  WITH CHECK (
    submitted_by = (SELECT get_my_profile_id())
    AND confirmation_status = 'PENDING_CONFIRMATION'
    AND (
      public.is_active_org_member(organization_id, ARRAY['ORG_ADMIN', 'COORDINATOR', 'SUPERVISOR']::org_member_role[])
      OR (SELECT get_my_role()) = 'ADMIN'
    )
  );

ALTER TABLE public.sponsor_allocations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "sponsor_allocations_select_scoped"
  ON public.sponsor_allocations FOR SELECT
  TO authenticated
  USING (
    sponsor_profile_id = (SELECT get_my_profile_id())
    OR public.is_active_org_member(organization_id, ARRAY['ORG_ADMIN', 'COORDINATOR']::org_member_role[])
    OR (SELECT get_my_role()) = 'ADMIN'
  );

CREATE POLICY "sponsor_allocations_write_admin"
  ON public.sponsor_allocations FOR ALL
  TO authenticated
  USING ((SELECT get_my_role()) = 'ADMIN')
  WITH CHECK ((SELECT get_my_role()) = 'ADMIN');

-- ============================================================
-- TRANSACTIONAL RPC: CONFIRM RELIEF DELIVERY -> UPDATE REQUIREMENT
-- ============================================================

CREATE OR REPLACE FUNCTION public.confirm_relief_delivery(
  p_delivery_id UUID,
  p_confirm BOOLEAN,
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
  _deliv RECORD;
  _req RECORD;
  _next_qty INTEGER;
  _next_status relief_req_status;
BEGIN
  SELECT id, role INTO _caller_id, _caller_role
  FROM public.profiles
  WHERE auth_user_id = (SELECT auth.uid()) AND verification_status = 'APPROVED'
  LIMIT 1;

  SELECT * INTO _deliv
  FROM public.relief_deliveries
  WHERE id = p_delivery_id
  FOR UPDATE;

  IF _deliv.id IS NULL THEN
    RAISE EXCEPTION 'Delivery record not found';
  END IF;

  IF _deliv.confirmation_status != 'PENDING_CONFIRMATION' THEN
    RAISE EXCEPTION 'Delivery already processed with status: %', _deliv.confirmation_status;
  END IF;

  IF NOT (
    _caller_role = 'ADMIN'
    OR public.is_active_org_member(_deliv.organization_id, ARRAY['ORG_ADMIN', 'COORDINATOR', 'SUPERVISOR']::org_member_role[])
  ) THEN
    RAISE EXCEPTION 'Unauthorized: only hosting verified NGO supervisor/coordinator or ADMIN can confirm delivery';
  END IF;

  IF _deliv.submitted_by = _caller_id AND p_confirm THEN
    RAISE EXCEPTION 'Independent confirmation required: submitter cannot self-confirm their own relief delivery';
  END IF;

  IF NOT p_confirm THEN
    UPDATE public.relief_deliveries
    SET confirmation_status = 'REJECTED',
        confirmed_by = _caller_id,
        confirmed_at = NOW(),
        confirmation_notes = p_notes
    WHERE id = p_delivery_id;

    RETURN jsonb_build_object('delivery_id', p_delivery_id, 'confirmation_status', 'REJECTED');
  END IF;

  UPDATE public.relief_deliveries
  SET confirmation_status = 'CONFIRMED',
      confirmed_by = _caller_id,
      confirmed_at = NOW(),
      confirmation_notes = p_notes
  WHERE id = p_delivery_id;

  SELECT * INTO _req FROM public.relief_requirements WHERE id = _deliv.requirement_id FOR UPDATE;
  _next_qty := LEAST(_req.target_quantity, _req.fulfilled_quantity + _deliv.quantity);
  _next_status := CASE WHEN _next_qty >= _req.target_quantity THEN 'FULFILLED' ELSE 'PARTIAL' END;

  UPDATE public.relief_requirements
  SET fulfilled_quantity = _next_qty,
      status = _next_status,
      updated_at = NOW()
  WHERE id = _req.id;

  INSERT INTO public.requirement_updates (
    requirement_id, organization_id, actor_profile_id, update_type, quantity_delta, note
  ) VALUES (
    _req.id, _deliv.organization_id, _caller_id,
    CASE WHEN _next_status = 'FULFILLED' THEN 'FULFILLED' ELSE 'PROGRESS' END,
    _deliv.quantity,
    COALESCE(p_notes, 'Delivery receipt confirmed')
  );

  INSERT INTO public.audit_logs (actor_profile_id, action, entity_type, entity_id, details)
  VALUES (_caller_id, 'CONFIRM_RELIEF_DELIVERY', 'relief_deliveries', p_delivery_id, jsonb_build_object('quantity', _deliv.quantity));

  RETURN jsonb_build_object(
    'delivery_id', p_delivery_id,
    'confirmation_status', 'CONFIRMED',
    'fulfilled_quantity', _next_qty,
    'requirement_status', _next_status
  );
END;
$$;

-- ============================================================
-- REDACTED CSR FUNDED PROJECT SUMMARY RPC (ZERO PII / ZERO GPS)
-- ============================================================

CREATE OR REPLACE FUNCTION public.get_csr_funded_impact_summary()
RETURNS TABLE (
  allocation_id UUID,
  project_id UUID,
  project_title TEXT,
  disaster_name TEXT,
  organization_name TEXT,
  reporting_period TEXT,
  approved_service_hours NUMERIC,
  pending_service_events INTEGER,
  confirmed_deliveries_count INTEGER,
  confirmed_units_delivered INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _caller_id UUID;
  _caller_role user_role;
BEGIN
  SELECT id, role INTO _caller_id, _caller_role
  FROM public.profiles
  WHERE auth_user_id = (SELECT auth.uid()) AND verification_status = 'APPROVED'
  LIMIT 1;

  IF _caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  RETURN QUERY
  SELECT
    sa.id AS allocation_id,
    sa.project_id,
    rp.title AS project_title,
    d.name AS disaster_name,
    o.name AS organization_name,
    sa.reporting_period,
    COALESCE((
      SELECT ROUND(SUM(sl.approved_minutes)::NUMERIC / 60.0, 2)
      FROM public.service_ledger sl
      JOIN public.volunteer_shifts vs ON vs.id = sl.shift_id
      WHERE vs.project_id = sa.project_id AND NOT sl.is_reversed
    ), 0) AS approved_service_hours,
    COALESCE((
      SELECT COUNT(*)::INTEGER
      FROM public.attendance_events ae
      JOIN public.volunteer_shifts vs ON vs.id = ae.shift_id
      WHERE vs.project_id = sa.project_id AND ae.verification_status = 'PENDING_REVIEW'
    ), 0) AS pending_service_events,
    COALESCE((
      SELECT COUNT(*)::INTEGER
      FROM public.relief_deliveries rd
      WHERE rd.project_id = sa.project_id AND rd.confirmation_status = 'CONFIRMED'
    ), 0) AS confirmed_deliveries_count,
    COALESCE((
      SELECT SUM(rd.quantity)::INTEGER
      FROM public.relief_deliveries rd
      WHERE rd.project_id = sa.project_id AND rd.confirmation_status = 'CONFIRMED'
    ), 0) AS confirmed_units_delivered
  FROM public.sponsor_allocations sa
  JOIN public.relief_projects rp ON rp.id = sa.project_id
  JOIN public.disasters d ON d.id = sa.disaster_id
  JOIN public.organizations o ON o.id = sa.organization_id
  WHERE sa.sponsor_profile_id = _caller_id OR _caller_role = 'ADMIN';
END;
$$;
