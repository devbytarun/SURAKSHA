import React, { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Users,
  PackageCheck,
  PlusCircle,
  Lock,
  Radio,
  CalendarClock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { listDisasters } from '../services/disasterService.ts';
import {
  listOrganizationsForActor,
  listReliefRequirements,
  listProjectsForActor,
} from '../services/orgService.ts';
import {
  listVolunteersForReview,
} from '../services/volunteerService.ts';
import {
  listShifts,
  matchVolunteersForShift,
  listApplicationsForOrg,
} from '../services/assignmentService.ts';
import {
  listActiveSiteChallengesForOrg,
} from '../services/attendanceService.ts';
import {
  listDeliveriesForOrg,
} from '../services/reliefDeliveryService.ts';
import {
  apiClaimRequirement,
  apiConfirmDelivery,
  apiCreateShift,
  apiFetchShiftShortlist,
  apiIssueSiteChallenge,
  apiOfferAssignment,
  apiPublishRequirement,
  apiRecordRequirementProgress,
  apiRegisterOrganization,
  apiReviewApplication,
  apiReviewAttendance,
  apiReviewVolunteerCredential,
  apiSubmitDelivery,
  getHydratedAttendanceQueue,
  type BackendAttendanceQueueRow,
} from '../services/backendSync.ts';
import { subscribeStoreUpdates } from '../lib/storeEvents.ts';
import { newPhase2Id } from '../services/phase2Store.ts';
import type {
  ReliefRequirementCategory,
  ShiftMatchEvaluation,
  SiteChallengeRecord,
  ReliefDeliveryRecord,
  VolunteerSkillCategory,
} from '../types/index.ts';
import { Badge } from '../components/ui/Badge.tsx';
import { Button } from '../components/ui/Button.tsx';
import { Input } from '../components/ui/Input.tsx';
import { LiveActivityStrip } from '../components/ecosystem/LiveActivityStrip.tsx';
import { SectorTerrainMap } from '../components/ecosystem/SectorTerrainMap.tsx';

export const NgoOpsPage: React.FC = () => {
  const { profile } = useAuth();
  const [tick, setTick] = useState(0);
  const [showRegisterOrg, setShowRegisterOrg] = useState(false);
  const [showPublishReq, setShowPublishReq] = useState(false);
  const [showOpenShift, setShowOpenShift] = useState(false);
  const [selectedOrgId, setSelectedOrgId] = useState<string>('org-himalayan-aid');
  const [selectedShiftId, setSelectedShiftId] = useState<string>('shift-mandi-medical');
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Onboarding state
  const [orgName, setOrgName] = useState('');
  const [orgReg, setOrgReg] = useState('');
  const [orgCity, setOrgCity] = useState('');
  const [orgState, setOrgState] = useState('');

  // Requirement publishing state
  const [reqTitle, setReqTitle] = useState('');
  const [reqCategory, setReqCategory] = useState<ReliefRequirementCategory>('FOOD_WATER');
  const [reqDisasterId, setReqDisasterId] = useState('dis-hp-floods-2026');
  const [reqQty, setReqQty] = useState('100');
  const [reqUnit, setReqUnit] = useState('food packets');
  const [reqMode, setReqMode] = useState<'FIELD' | 'CITY_REMOTE'>('FIELD');
  const [reqSkill, setReqSkill] = useState('');

  // Open New Shift state (NGO skill-gated shift creation UI)
  const [shTitle, setShTitle] = useState('');
  const [shCity, setShCity] = useState('Mandi');
  const [shState, setShState] = useState('Himachal Pradesh');
  const [shMode, setShMode] = useState<'FIELD' | 'CITY_REMOTE'>('FIELD');
  const [shSkillCat, setShSkillCat] = useState<VolunteerSkillCategory>('MEDICAL');
  const [shCredKeyword, setShCredKeyword] = useState('first|aid|medical|trauma');
  const [shRadiusKm, setShRadiusKm] = useState('50');
  const [shCapacity, setShCapacity] = useState('3');
  const [shSafetyTier, setShSafetyTier] = useState<'QUALIFIED_ONLY' | 'STANDARD'>('QUALIFIED_ONLY');

  // Relief delivery form state (Phase 7)
  const [delivReqId, setDelivReqId] = useState('req-kullu-food');
  const [delivItem, setDelivItem] = useState('Cooked Food & Water Kits');
  const [delivQty, setDelivQty] = useState('50');
  const [delivEvidence, setDelivEvidence] = useState('dispatch-receipt-01.pdf');

  // Geofence override controls per assignment in supervisor queue
  const [overrideGeofenceByAssign, setOverrideGeofenceByAssign] = useState<Record<string, boolean>>({});
  const [overrideNotesByAssign, setOverrideNotesByAssign] = useState<Record<string, string>>({});
  const [remoteShortlist, setRemoteShortlist] = useState<ShiftMatchEvaluation[] | null>(null);

  useEffect(() => subscribeStoreUpdates(() => setTick((t) => t + 1)), []);

  const { disasters, organizations, selectedOrg, scopedProjects, requirements, consentedVolunteers, orgShifts, selectedShift, shiftEvaluations, orgApplications, activeChallenges, attendanceQueue, orgDeliveries } = useMemo(() => {
    void tick;
    const dis = listDisasters();
    const orgs = listOrganizationsForActor(profile);
    const activeOrg = orgs.find((o) => o.id === selectedOrgId) || orgs[0];
    const projs = listProjectsForActor(profile, activeOrg?.id);
    const reqs = listReliefRequirements();
    const shifts = listShifts(activeOrg?.id);
    const activeShift = shifts.find((s) => s.id === selectedShiftId) || shifts[0];

    let vols: ReturnType<typeof listVolunteersForReview> = [];
    let evals: ShiftMatchEvaluation[] = [];
    let apps: ReturnType<typeof listApplicationsForOrg> = [];
    let challenges: SiteChallengeRecord[] = [];
    let attQueue: BackendAttendanceQueueRow[] = [];
    let deliveries: ReliefDeliveryRecord[] = [];

    if (profile && profile.verification_status === 'APPROVED' && (profile.role === 'NGO' || profile.role === 'ADMIN')) {
      try {
        vols = listVolunteersForReview(profile).filter(
          (v) => profile.role === 'ADMIN' || v.profile.affiliated_org_id === activeOrg?.id
        );
      } catch {
        vols = [];
      }
      if (activeOrg && activeShift) {
        try {
          evals = matchVolunteersForShift(profile, activeShift.id);
        } catch {
          evals = [];
        }
      }
      if (activeOrg) {
        try {
          apps = listApplicationsForOrg(profile, activeOrg.id);
          challenges = listActiveSiteChallengesForOrg(profile, activeOrg.id);
          attQueue = getHydratedAttendanceQueue(profile, activeOrg.id);
          deliveries = listDeliveriesForOrg(profile, activeOrg.id);
        } catch {
          apps = [];
          challenges = [];
          attQueue = [];
          deliveries = [];
        }
      }
    }
    return {
      disasters: dis,
      organizations: orgs,
      selectedOrg: activeOrg,
      scopedProjects: projs,
      requirements: reqs,
      consentedVolunteers: vols,
      orgShifts: shifts,
      selectedShift: activeShift,
      shiftEvaluations: remoteShortlist ?? evals,
      orgApplications: apps,
      activeChallenges: challenges,
      attendanceQueue: attQueue,
      orgDeliveries: deliveries,
    };
  }, [profile, selectedOrgId, selectedShiftId, tick, remoteShortlist]);

  useEffect(() => {
    let active = true;
    if (
      !profile ||
      profile.verification_status !== 'APPROVED' ||
      !['NGO', 'ADMIN'].includes(profile.role) ||
      !selectedShift?.id
    ) {
      setRemoteShortlist(null);
      return;
    }

    apiFetchShiftShortlist(profile, selectedShift.id)
      .then((list) => {
        if (active) setRemoteShortlist(list);
      })
      .catch(() => {
        if (active) setRemoteShortlist(null);
      });

    return () => {
      active = false;
    };
  }, [profile, selectedShift?.id, tick]);

  const handleRegisterOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    try {
      const res = await apiRegisterOrganization(profile, {
        name: orgName,
        registration_number: orgReg,
        city: orgCity,
        state: orgState,
      });
      setSelectedOrgId(res.organization.id);
      setOrgName('');
      setOrgReg('');
      setOrgCity('');
      setOrgState('');
      setShowRegisterOrg(false);
      setStatusMessage({
        type: 'ok',
        text: `Submitted "${res.organization.name}" (${res.organization.verification_status}). Admin verification required before publishing active operations.`,
      });
      setTick((t) => t + 1);
    } catch (err) {
      setStatusMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Organization registration failed.',
      });
    }
  };

  const handlePublishReq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrg) return;
    setStatusMessage(null);
    try {
      const created = await apiPublishRequirement(profile, selectedOrg.id, {
        disaster_id: reqDisasterId,
        title: reqTitle,
        category: reqCategory,
        target_quantity: parseInt(reqQty, 10) || 0,
        unit: reqUnit,
        participation_mode: reqMode,
        required_verified_skill: reqSkill || null,
        safety_tier: reqSkill.trim() ? 'QUALIFIED_ONLY' : 'STANDARD',
      });
      setReqTitle('');
      setReqSkill('');
      setShowPublishReq(false);
      setStatusMessage({
        type: 'ok',
        text: `Published requirement "${created.title}" (${created.target_quantity} ${created.unit}).`,
      });
      setTick((t) => t + 1);
    } catch (err) {
      setStatusMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Cannot publish requirement.',
      });
    }
  };

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrg) return;
    setStatusMessage(null);
    try {
      const starts = new Date(Date.now() + 3600000).toISOString();
      const ends = new Date(Date.now() + 7 * 3600000).toISOString();
      const created = await apiCreateShift(profile, selectedOrg.id, {
        disaster_id: reqDisasterId,
        project_id: scopedProjects[0]?.id || 'proj-kullu-kitchen',
        title: shTitle,
        description: `${shSkillCat} deployment within ${shRadiusKm} km geo-fence of ${shCity}.`,
        site_city: shCity,
        site_state: shState,
        participation_mode: shMode,
        required_skill_category: shSkillCat,
        required_credential_keyword: shCredKeyword.trim() || null,
        safety_tier: shSafetyTier,
        service_radius_km: parseInt(shRadiusKm, 10) || 50,
        max_capacity: parseInt(shCapacity, 10) || 2,
        starts_at: starts,
        ends_at: ends,
      });
      setSelectedShiftId(created.id);
      setShTitle('');
      setShowOpenShift(false);
      setStatusMessage({
        type: 'ok',
        text: `Opened shift "${created.title}" in ${created.site_city} (${created.service_radius_km} km fence, ${created.max_capacity} seats).`,
      });
      setTick((t) => t + 1);
    } catch (err) {
      setStatusMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not open shift.',
      });
    }
  };

  const handleClaim = async (reqId: string) => {
    if (!selectedOrg) return;
    setStatusMessage(null);
    try {
      await apiClaimRequirement(profile, selectedOrg.id, reqId);
      setStatusMessage({ type: 'ok', text: `Claimed requirement under ${selectedOrg.name}.` });
      setTick((t) => t + 1);
    } catch (err) {
      setStatusMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Cannot claim requirement.',
      });
    }
  };

  const handleLogDelivery = async (reqId: string) => {
    if (!selectedOrg) return;
    setStatusMessage(null);
    try {
      const upd = await apiRecordRequirementProgress(profile, selectedOrg.id, reqId, 25, 'Logged batch delivery confirmation');
      setStatusMessage({
        type: 'ok',
        text: `Updated "${upd.title}": ${upd.fulfilled_quantity}/${upd.target_quantity} ${upd.unit} (${upd.status}).`,
      });
      setTick((t) => t + 1);
    } catch (err) {
      setStatusMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Cross-organization or authorization block triggered.',
      });
    }
  };

  return (
    <div className="space-y-6 pb-12 font-body suraksha-enter">
      {/* Header */}
      <div className="bg-white border border-[#dadcd2] rounded-2xl p-6 sm:p-8 shadow-card flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2.5 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="brand" size="sm">NGO & Relief Organization Hub</Badge>
            <Badge
              variant={selectedOrg?.verification_status === 'VERIFIED' ? 'verified' : 'pending'}
              size="sm"
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{selectedOrg ? `${selectedOrg.name}: ${selectedOrg.verification_status}` : 'Select Organization'}</span>
            </Badge>
          </div>
          <h1 className="type-hero text-[#141812]">
            Coordinate skilled shifts, site codes, and verified relief output.
          </h1>
          <p className="type-body text-[#586056]">
            Onboard verified organizations, enforce skill & distance matching, issue short-lived SRK check-in codes, and audit relief deliveries independently from service hours.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5 shrink-0">
          {profile && (profile.role === 'NGO' || profile.role === 'ADMIN') && (
            <>
              <Button variant="brand" size="md" onClick={() => setShowOpenShift(!showOpenShift)} leftIcon={<CalendarClock className="w-4 h-4" />}>
                Open Shift
              </Button>
              <Button variant="secondary" size="md" onClick={() => setShowPublishReq(!showPublishReq)} leftIcon={<PlusCircle className="w-4 h-4" />}>
                Publish Need
              </Button>
              <Button variant="secondary" size="md" onClick={() => setShowRegisterOrg(!showRegisterOrg)} leftIcon={<Building2 className="w-4 h-4" />}>
                Register NGO
              </Button>
            </>
          )}
          <Link to="/report/found">
            <Button variant="secondary" size="md">Found Intake</Button>
          </Link>
        </div>
      </div>

      {/* Live Telemetry Strip */}
      <LiveActivityStrip refreshKey={tick} highlightMode="NGO" />

      {statusMessage && (
        <div
          role="status"
          aria-live="polite"
          className={`p-4 rounded-xl border text-[14px] font-medium ${
            statusMessage.type === 'ok'
              ? 'bg-[#eaf5ec] border-[#b6d9be] text-[#175424]'
              : 'bg-[#fdf0f0] border-[#e8bcbc] text-[#a32020]'
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      {/* Open New Shift Form (NGO Skill-Gated Workflow) */}
      {showOpenShift && selectedOrg && (
        <form onSubmit={handleOpenShift} className="bg-white border border-[#b8cca3] rounded-2xl p-6 space-y-4 shadow-card">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#dadcd2]">
            <div>
              <h2 className="type-card text-[#141812]">Open Skill-Gated Volunteer Shift ({selectedOrg.name})</h2>
              <p className="text-[13px] text-[#586056]">Define required skill category, credential gate, service radius (km), and capacity.</p>
            </div>
            <Badge variant="coral" size="sm">Geo-Fence Enabled</Badge>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input label="Shift Title" value={shTitle} onChange={(e) => setShTitle(e.target.value)} placeholder="Mandi Field Triage Support…" required />
            <Input label="Site City" value={shCity} onChange={(e) => setShCity(e.target.value)} placeholder="Mandi / Kullu / Jaipur" required />
            <Input label="Site State" value={shState} onChange={(e) => setShState(e.target.value)} placeholder="Himachal Pradesh" required />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="space-y-1">
              <label htmlFor="sh-skill" className="block type-label text-[#363c34]">Required Skill</label>
              <select id="sh-skill" value={shSkillCat} onChange={(e) => setShSkillCat(e.target.value as VolunteerSkillCategory)} className="w-full text-[14px]">
                <option value="MEDICAL">MEDICAL (Verified Cert)</option>
                <option value="LOGISTICS">LOGISTICS</option>
                <option value="RESCUE">RESCUE (Strict)</option>
                <option value="FAMILY_DESK">FAMILY_DESK</option>
                <option value="SHELTER">SHELTER</option>
              </select>
            </div>
            <Input label="Credential Keywords" value={shCredKeyword} onChange={(e) => setShCredKeyword(e.target.value)} placeholder="first|aid|medical" />
            <Input label="Service Radius (km)" type="number" value={shRadiusKm} onChange={(e) => setShRadiusKm(e.target.value)} required />
            <Input label="Max Seats Capacity" type="number" value={shCapacity} onChange={(e) => setShCapacity(e.target.value)} required />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div className="space-y-1">
              <label htmlFor="sh-mode" className="block type-label text-[#363c34]">Participation Mode</label>
              <select id="sh-mode" value={shMode} onChange={(e) => setShMode(e.target.value as 'FIELD' | 'CITY_REMOTE')} className="w-full text-[14px]">
                <option value="FIELD">FIELD (Affected Zone)</option>
                <option value="CITY_REMOTE">CITY_REMOTE (Other City)</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="sh-tier" className="block type-label text-[#363c34]">Safety Tier</label>
              <select id="sh-tier" value={shSafetyTier} onChange={(e) => setShSafetyTier(e.target.value as 'QUALIFIED_ONLY' | 'STANDARD')} className="w-full text-[14px]">
                <option value="QUALIFIED_ONLY">QUALIFIED_ONLY (Verified Cert Gate)</option>
                <option value="STANDARD">STANDARD (General Verified Volunteer)</option>
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setShowOpenShift(false)}>Cancel</Button>
              <Button type="submit" variant="brand" size="sm">Publish Open Shift</Button>
            </div>
          </div>
        </form>
      )}

      {/* Register New NGO Form */}
      {showRegisterOrg && (
        <form onSubmit={handleRegisterOrg} className="bg-white border border-[#dadcd2] rounded-2xl p-6 space-y-4 shadow-card">
          <h2 className="type-card text-[#141812]">Submit Organization for Verification Review</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Input label="Organization Name" value={orgName} onChange={(e) => setOrgName(e.target.value)} placeholder="e.g., Kullu Valley Relief Trust" required />
            <Input label="Registration No." value={orgReg} onChange={(e) => setOrgReg(e.target.value)} placeholder="NGO-HP-2026-441" required />
            <Input label="City" value={orgCity} onChange={(e) => setOrgCity(e.target.value)} placeholder="Mandi" required />
            <Input label="State" value={orgState} onChange={(e) => setOrgState(e.target.value)} placeholder="Himachal Pradesh" required />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setShowRegisterOrg(false)}>Cancel</Button>
            <Button type="submit" variant="brand" size="sm">Submit for Admin Approval</Button>
          </div>
        </form>
      )}

      {/* Publish Relief Requirement Form */}
      {showPublishReq && selectedOrg && (
        <form onSubmit={handlePublishReq} className="bg-white border border-[#b8cca3] rounded-2xl p-6 space-y-4 shadow-card">
          <h2 className="type-card text-[#141812]">Publish Relief Requirement ({selectedOrg.name})</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label htmlFor="req-disaster" className="block type-label text-[#363c34]">Disaster Event</label>
              <select id="req-disaster" value={reqDisasterId} onChange={(e) => setReqDisasterId(e.target.value)} className="w-full text-[14px]">
                {disasters.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            <Input label="Requirement Title" value={reqTitle} onChange={(e) => setReqTitle(e.target.value)} placeholder="200 Winter Blankets" required />
            <div className="space-y-1">
              <label htmlFor="req-cat" className="block type-label text-[#363c34]">Category</label>
              <select id="req-cat" value={reqCategory} onChange={(e) => setReqCategory(e.target.value as ReliefRequirementCategory)} className="w-full text-[14px]">
                <option value="FOOD_WATER">Food & Water</option>
                <option value="MEDICAL">Medical Aid</option>
                <option value="SHELTER">Shelter Kits</option>
                <option value="LOGISTICS">Transportation / Logistics</option>
                <option value="MISSING_DESK">Missing-Person Desk</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <Input label="Target Quantity" type="number" value={reqQty} onChange={(e) => setReqQty(e.target.value)} required />
            <Input label="Unit" value={reqUnit} onChange={(e) => setReqUnit(e.target.value)} placeholder="blankets / packets" required />
            <div className="space-y-1">
              <label htmlFor="req-mode" className="block type-label text-[#363c34]">Mode</label>
              <select id="req-mode" value={reqMode} onChange={(e) => setReqMode(e.target.value as 'FIELD' | 'CITY_REMOTE')} className="w-full text-[14px]">
                <option value="FIELD">FIELD</option>
                <option value="CITY_REMOTE">CITY_REMOTE</option>
              </select>
            </div>
            <Input label="Verified Skill Gate (Optional)" value={reqSkill} onChange={(e) => setReqSkill(e.target.value)} placeholder="Verified EMT" />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setShowPublishReq(false)}>Cancel</Button>
            <Button type="submit" variant="brand" size="sm">Publish Requirement</Button>
          </div>
        </form>
      )}

      {/* Organization Selector & Private Projects */}
      <div className="bg-white border border-[#dadcd2] rounded-2xl p-6 space-y-4 shadow-card">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="type-section text-[#141812]">Organizations & Isolated Relief Projects</h2>
            <p className="text-[14px] text-[#586056]">
              Draft projects and volunteer rosters remain isolated inside verified organization memberships.
            </p>
          </div>
          <select
            aria-label="Select active organization workspace"
            value={selectedOrg?.id || ''}
            onChange={(e) => setSelectedOrgId(e.target.value)}
            className="text-[14px] bg-[#f6f5f0] min-w-[260px]"
          >
            {organizations.map((org) => (
              <option key={org.id} value={org.id}>
                {org.name} ({org.verification_status})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {scopedProjects.map((p) => (
            <div key={p.id} className="p-4 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[15px] font-semibold text-[#141812]">{p.title}</h3>
                <p className="text-[13px] text-[#586056] mt-1">{p.description}</p>
              </div>
              <Badge variant={p.status === 'ACTIVE' ? 'verified' : 'pending'} size="sm">{p.status}</Badge>
            </div>
          ))}
        </div>
      </div>

      {/* Geo-Fence Map + Eligibility-First Shift Matching Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-5">
          <SectorTerrainMap
            selectedCity={selectedShift?.site_city || 'Mandi'}
            focusRadiusKm={selectedShift?.service_radius_km || 50}
            title={selectedShift ? `Geo-Fence: ${selectedShift.site_city} (${selectedShift.service_radius_km} km)` : 'Shift Geo-Fence Preview'}
            subtitle="Active shift operational corridor & verified service perimeter."
          />

          {/* Site Verification Codes */}
          {profile && (
            <div className="bg-white border border-[#dadcd2] rounded-2xl p-5 space-y-4 shadow-card">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="type-card text-[#141812]">Site Verification Codes</h2>
                  <p className="text-[12px] text-[#586056]">Short-lived check-in codes for on-site QR verification.</p>
                </div>
                {orgShifts.length > 0 && (
                  <Button
                    variant="brand"
                    size="sm"
                    onClick={async () => {
                      const sId = selectedShift?.id || orgShifts[0].id;
                      setStatusMessage(null);
                      try {
                        const c = await apiIssueSiteChallenge(profile, sId, 180);
                        setStatusMessage({
                          type: 'ok',
                          text: `Issued short-lived site code ${c.code} (${c.qr_payload}).`,
                        });
                        setTick((t) => t + 1);
                      } catch (err) {
                        setStatusMessage({ type: 'err', text: err instanceof Error ? err.message : 'Issue code failed' });
                      }
                    }}
                  >
                    Generate Site Code
                  </Button>
                )}
              </div>

              {activeChallenges.length === 0 ? (
                <div className="p-3.5 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] text-[13px] text-[#586056]">
                  No active site codes issued yet. Click Generate Site Code above to issue a live check-in token.
                </div>
              ) : (
                <div className="space-y-2">
                  {activeChallenges.map((c) => (
                    <div key={c.id} className="p-3.5 rounded-xl bg-[#ebf1e3] border border-[#b8cca3] flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[15px] font-mono font-bold text-[#1d3310]">{c.code}</div>
                        <div className="text-[12px] font-mono text-[#363c34]">{c.qr_payload}</div>
                      </div>
                      <Badge variant="verified" size="sm">Active</Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Eligibility-First Shift Matching & Candidate Queue */}
        <div className="lg:col-span-7 bg-white border border-[#dadcd2] rounded-2xl p-6 space-y-5 shadow-card">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="type-section text-[#141812] flex items-center gap-2">
                <Users className="w-5 h-5 text-[#1d3310]" aria-hidden="true" />
                Eligibility-First Shift Matching ({orgShifts.length})
              </h2>
              <p className="text-[13px] text-[#586056] mt-0.5">
                Verified credentials & safety gates filter out closer unqualified candidates before distance ranking.
              </p>
            </div>
            {orgShifts.length > 0 && (
              <select
                aria-label="Select shift to match volunteers"
                value={selectedShift?.id || ''}
                onChange={(e) => setSelectedShiftId(e.target.value)}
                className="bg-[#f6f5f0] text-[13px]"
              >
                {orgShifts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} ({s.assigned_count}/{s.max_capacity} seats)
                  </option>
                ))}
              </select>
            )}
          </div>

          {shiftEvaluations.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {shiftEvaluations.map((ev) => (
                <div
                  key={ev.volunteer_profile_id}
                  className={`p-4 rounded-xl border space-y-2.5 suraksha-card-interactive ${
                    ev.eligible ? 'bg-[#eaf5ec] border-[#b6d9be]' : 'bg-[#f6f5f0] border-[#dadcd2]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[15px] font-semibold text-[#141812] block">{ev.volunteer_name}</span>
                      <span className="text-[12px] text-[#586056] tabular-nums">
                        {ev.city}, {ev.state} {ev.distance_km !== null ? `· ${ev.distance_km} km from site` : ''}
                      </span>
                    </div>
                    <Badge variant={ev.eligible ? 'verified' : 'critical'} size="sm">
                      {ev.eligible ? (
                        <span className="inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" /> Eligible ({ev.suitability_rank_score})
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <XCircle className="w-3 h-3" aria-hidden="true" /> Excluded
                        </span>
                      )}
                    </Badge>
                  </div>

                  <p className="text-[13px] text-[#141812] leading-snug">
                    {ev.eligible ? ev.inclusion_reasons.join(' · ') : ev.exclusion_reasons.join(' ')}
                  </p>

                  {ev.eligible && profile && selectedShift && (
                    <div className="pt-2 border-t border-[#b6d9be] flex justify-end">
                      <Button
                        variant="brand"
                        size="sm"
                        onClick={async () => {
                          setStatusMessage(null);
                          try {
                            await apiOfferAssignment(profile, selectedShift.id, ev.volunteer_profile_id);
                            setStatusMessage({ type: 'ok', text: `Offered shift assignment to ${ev.volunteer_name}.` });
                            setTick((t) => t + 1);
                          } catch (err) {
                            setStatusMessage({ type: 'err', text: err instanceof Error ? err.message : 'Assignment blocked' });
                          }
                        }}
                      >
                        Offer Shift Assignment
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] text-[13px] text-[#586056]">
              Sign in as an approved NGO coordinator of this verified organization (or ADMIN) to evaluate eligible volunteer shortlists.
            </div>
          )}

          {orgApplications.length > 0 && (
            <div className="pt-4 border-t border-[#dadcd2] space-y-2.5">
              <div className="text-[14px] font-semibold text-[#141812]">Shift Applications Queue ({orgApplications.length})</div>
              {orgApplications.map((app) => (
                <div key={app.id} className="p-3.5 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] flex flex-wrap items-center justify-between gap-2 text-[13px]">
                  <div>
                    <span className="font-semibold text-[#141812]">Applicant: {app.volunteer_profile_id}</span>
                    <div className="text-[12px] text-[#586056]">{app.eligibility_summary}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={app.status === 'APPROVED' ? 'verified' : app.status === 'REJECTED' ? 'critical' : 'pending'} size="sm">
                      {app.status}
                    </Badge>
                    {app.status === 'PENDING' && profile && (
                      <>
                        <Button
                          variant="brand"
                          size="sm"
                          onClick={async () => {
                            setStatusMessage(null);
                            try {
                              await apiReviewApplication(profile, app.id, 'APPROVED', 'Verified eligibility');
                              setStatusMessage({ type: 'ok', text: 'Application approved and shift offer issued.' });
                              setTick((t) => t + 1);
                            } catch (err) {
                              setStatusMessage({ type: 'err', text: err instanceof Error ? err.message : 'Approval blocked' });
                            }
                          }}
                        >
                          Approve & Offer
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={async () => {
                            setStatusMessage(null);
                            try {
                              await apiReviewApplication(profile, app.id, 'REJECTED', 'Does not meet shift gate');
                              setStatusMessage({ type: 'ok', text: 'Application rejected.' });
                              setTick((t) => t + 1);
                            } catch (err) {
                              setStatusMessage({ type: 'err', text: err instanceof Error ? err.message : 'Error' });
                            }
                          }}
                        >
                          Reject
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Consented NGO Volunteers Credential Queue */}
      {consentedVolunteers.length > 0 && (
        <div className="bg-white border border-[#dadcd2] rounded-2xl p-6 space-y-4 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="type-card text-[#141812]">Consented NGO-Affiliated Volunteers ({consentedVolunteers.length})</h2>
              <p className="text-[13px] text-[#586056]">Inspect credentials only when volunteers consented to organization sharing.</p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {consentedVolunteers.map(({ profile: vp, credentials }) => (
              <div key={vp.id} className="p-4 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] space-y-2.5 text-[13px]">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <strong className="text-[15px] text-[#141812]">{vp.full_name}</strong>
                    <span className="text-[#586056] block">{vp.city}, {vp.state} ({vp.availability_status})</span>
                  </div>
                  <Badge variant={vp.verification_status === 'VERIFIED' ? 'verified' : 'pending'} size="sm">{vp.verification_status}</Badge>
                </div>
                {credentials.map((cred) => (
                  <div key={cred.id} className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#dadcd2]">
                    <span>{cred.credential_title} ({cred.issuer_name})</span>
                    <div className="flex items-center gap-2">
                      <Badge variant={cred.status === 'VERIFIED' ? 'verified' : 'pending'} size="sm">{cred.status}</Badge>
                      {cred.status !== 'VERIFIED' && (
                        <Button
                          variant="brand"
                          size="sm"
                          onClick={async () => {
                            try {
                              await apiReviewVolunteerCredential(profile, cred.id, 'VERIFIED', 'Verified by affiliated NGO');
                              setStatusMessage({ type: 'ok', text: `Verified "${cred.credential_title}".` });
                              setTick((t) => t + 1);
                            } catch (err) {
                              setStatusMessage({ type: 'err', text: err instanceof Error ? err.message : 'Blocked' });
                            }
                          }}
                        >
                          Verify Credential
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Attendance Validation Queue + Physical Relief Deliveries Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Supervisor Attendance Review */}
        {profile && (
          <div className="lg:col-span-6 bg-white border border-[#dadcd2] rounded-2xl p-6 space-y-4 shadow-card">
            <div>
              <h2 className="type-card text-[#141812] flex items-center gap-2">
                <Radio className="w-4 h-4 text-[#1d3310]" aria-hidden="true" />
                Supervisor Attendance Approval Queue ({attendanceQueue.length})
              </h2>
              <p className="text-[13px] text-[#586056]">
                Independent sign-off credits the verified service ledger and updates CSR totals.
              </p>
            </div>

            {attendanceQueue.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] text-[13px] text-[#586056]">
                No volunteer check-in/out pairs awaiting verification yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {attendanceQueue.map((row) => {
                  const hasOutsideFence =
                    row.check_in?.fence_status === 'OUTSIDE_FENCE' ||
                    row.check_out?.fence_status === 'OUTSIDE_FENCE';
                  const fenceLabel =
                    row.check_out?.fence_status || row.check_in?.fence_status || 'UNVERIFIED_GPS';
                  const distanceKm =
                    row.check_out?.distance_from_site_km ?? row.check_in?.distance_from_site_km ?? null;
                  const isOverrideChecked = Boolean(overrideGeofenceByAssign[row.assignment_id]);
                  const overrideNotes = overrideNotesByAssign[row.assignment_id] || '';
                  const isPendingReview =
                    row.check_in &&
                    row.check_out &&
                    row.check_out.verification_status === 'PENDING_REVIEW';

                  return (
                    <div key={row.assignment_id} className="p-4 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] space-y-2.5 text-[13px]">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <div className="font-semibold text-[#141812]">{row.volunteer_name} - {row.shift_title}</div>
                          <div className="text-[#586056] font-mono tabular-nums">
                            IN: {row.check_in ? row.check_in.device_recorded_at.slice(11, 16) : 'Pending'} | OUT: {row.check_out ? row.check_out.device_recorded_at.slice(11, 16) : 'Pending'}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            <Badge
                              variant={
                                fenceLabel === 'INSIDE_FENCE'
                                  ? 'verified'
                                  : fenceLabel === 'OUTSIDE_FENCE'
                                  ? 'critical'
                                  : 'pending'
                              }
                              size="sm"
                            >
                              {fenceLabel}
                            </Badge>
                            {distanceKm !== null && (
                              <span className="text-[12px] text-[#586056] tabular-nums">
                                {distanceKm} km from site
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {row.ledger ? (
                            <Badge variant="verified" size="sm">Approved: {row.ledger.approved_minutes} min</Badge>
                          ) : isPendingReview ? (
                            <>
                              <Button
                                variant="brand"
                                size="sm"
                                onClick={async () => {
                                  setStatusMessage(null);
                                  if (hasOutsideFence && (!isOverrideChecked || !overrideNotes.trim())) {
                                    setStatusMessage({
                                      type: 'err',
                                      text: 'Geofence policy block: enable override_geofence and enter supervisor justification notes before approving OUTSIDE_FENCE attendance.',
                                    });
                                    return;
                                  }
                                  try {
                                    const res = await apiReviewAttendance(profile, row.assignment_id, true, {
                                      override_geofence: isOverrideChecked,
                                      notes: overrideNotes.trim() || 'Verified by supervisor',
                                    });
                                    setStatusMessage({
                                      type: 'ok',
                                      text: `Credited ${res.approvedMinutes} verified minutes to service ledger.`,
                                    });
                                    setTick((t) => t + 1);
                                  } catch (err) {
                                    setStatusMessage({
                                      type: 'err',
                                      text: err instanceof Error ? err.message : 'Approval blocked',
                                    });
                                  }
                                }}
                              >
                                Approve Hours
                              </Button>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={async () => {
                                  setStatusMessage(null);
                                  try {
                                    await apiReviewAttendance(profile, row.assignment_id, false, {
                                      notes: overrideNotes.trim() || 'Duration mismatch',
                                    });
                                    setStatusMessage({ type: 'ok', text: 'Attendance claim rejected.' });
                                    setTick((t) => t + 1);
                                  } catch (err) {
                                    setStatusMessage({
                                      type: 'err',
                                      text: err instanceof Error ? err.message : 'Reject error',
                                    });
                                  }
                                }}
                              >
                                Reject
                              </Button>
                            </>
                          ) : (
                            <Badge variant="pending" size="sm">
                              {row.check_out?.verification_status || row.check_in?.verification_status || 'PENDING'}
                            </Badge>
                          )}
                        </div>
                      </div>

                      {!row.ledger && isPendingReview && hasOutsideFence && (
                        <div className="p-3 rounded-lg bg-[#fdf0f0] border border-[#e8bcbc] space-y-2">
                          <label className="flex items-center gap-2 text-[12px] font-semibold text-[#a32020] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isOverrideChecked}
                              onChange={(e) =>
                                setOverrideGeofenceByAssign((prev) => ({
                                  ...prev,
                                  [row.assignment_id]: e.target.checked,
                                }))
                              }
                              className="rounded border-[#e8bcbc] accent-[#a32020]"
                            />
                            <span>Override geofence block (OUTSIDE_FENCE detected)</span>
                          </label>
                          <Input
                            aria-label="Supervisor geofence override justification notes"
                            value={overrideNotes}
                            onChange={(e) =>
                              setOverrideNotesByAssign((prev) => ({
                                ...prev,
                                [row.assignment_id]: e.target.value,
                              }))
                            }
                            placeholder="Required supervisor justification notes for OUTSIDE_FENCE override…"
                            className="!min-h-[34px] text-[12px] bg-white"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Relief Requirements Progress & Delivery Confirmation Ledger */}
        <div className={`${profile ? 'lg:col-span-6' : 'lg:col-span-12'} bg-white border border-[#dadcd2] rounded-2xl p-6 space-y-4 shadow-card`}>
          <div>
            <h2 className="type-card text-[#141812] flex items-center gap-2">
              <PackageCheck className="w-4 h-4 text-[#1d3310]" aria-hidden="true" />
              Active Requirements & Delivery Confirmation ({orgDeliveries.length})
            </h2>
            <p className="text-[13px] text-[#586056]">
              Supply deliveries remain separate from service hours and need independent receipt confirmation.
            </p>
          </div>

          <div className="space-y-2.5">
            {requirements.map((req) => {
              const ratio = req.target_quantity > 0 ? Math.min(1, req.fulfilled_quantity / req.target_quantity) : 0;
              return (
                <div key={req.id} className="p-3.5 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                    <div>
                      <span className="font-semibold text-[#141812] block">{req.title}</span>
                      <span className="text-[#586056] tabular-nums">{req.fulfilled_quantity} / {req.target_quantity} {req.unit}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Badge variant={req.status === 'FULFILLED' ? 'verified' : 'pending'} size="sm">{req.status}</Badge>
                      {profile && !req.claimed_by_org_id && req.organization_id !== selectedOrg?.id && (
                        <Button variant="secondary" size="sm" onClick={() => handleClaim(req.id)}>Claim</Button>
                      )}
                      {profile && (
                        <Button variant="brand" size="sm" onClick={() => handleLogDelivery(req.id)}>+25 {req.unit.split(' ')[0]}</Button>
                      )}
                    </div>
                  </div>
                  <div className="suraksha-progress-track">
                    <div className="suraksha-progress-fill bg-[#1d3310]" style={{ transform: `scaleX(${Math.max(0.04, ratio)})` }} />
                  </div>
                </div>
              );
            })}
          </div>

          {profile && selectedOrg && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setStatusMessage(null);
                try {
                  const reqObj = requirements.find((r) => r.id === delivReqId);
                  const res = await apiSubmitDelivery(profile, selectedOrg.id, {
                    requirement_id: delivReqId,
                    item_label: delivItem,
                    quantity: parseInt(delivQty, 10) || 0,
                    unit: reqObj?.unit || 'kits',
                    evidence_reference: delivEvidence,
                    client_event_id: newPhase2Id('deliv-evt'),
                  });
                  setStatusMessage({
                    type: 'ok',
                    text: `Delivery logged (${res.delivery.quantity} ${res.delivery.unit}) as PENDING_CONFIRMATION.`,
                  });
                  setTick((t) => t + 1);
                } catch (err) {
                  setStatusMessage({ type: 'err', text: err instanceof Error ? err.message : 'Delivery log blocked' });
                }
              }}
              className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-[#f0efe8] border border-[#dadcd2]"
            >
              <div className="space-y-1">
                <label htmlFor="deliv-req" className="block type-label text-[#363c34]">Target Requirement</label>
                <select id="deliv-req" value={delivReqId} onChange={(e) => setDelivReqId(e.target.value)} className="w-full text-[13px]">
                  {requirements.map((r) => (
                    <option key={r.id} value={r.id}>{r.title}</option>
                  ))}
                </select>
              </div>
              <Input label="Item Description" value={delivItem} onChange={(e) => setDelivItem(e.target.value)} required />
              <Input label="Quantity" type="number" value={delivQty} onChange={(e) => setDelivQty(e.target.value)} required />
              <Input label="Receipt Reference" value={delivEvidence} onChange={(e) => setDelivEvidence(e.target.value)} />
              <div className="sm:col-span-2 flex justify-end">
                <Button type="submit" variant="brand" size="sm">Log Delivery Batch</Button>
              </div>
            </form>
          )}

          {orgDeliveries.length > 0 && (
            <div className="space-y-2">
              {orgDeliveries.map((d) => (
                <div key={d.id} className="p-3 rounded-xl bg-white border border-[#dadcd2] flex flex-wrap items-center justify-between gap-2 text-[13px]">
                  <div>
                    <strong className="text-[#141812]">{d.item_label}</strong> -{' '}
                    <span className="font-mono font-semibold tabular-nums">{d.quantity} {d.unit}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={d.confirmation_status === 'CONFIRMED' ? 'verified' : d.confirmation_status === 'REJECTED' ? 'critical' : 'pending'} size="sm">
                      {d.confirmation_status}
                    </Badge>
                    {profile && d.confirmation_status === 'PENDING_CONFIRMATION' && (
                      <>
                        <Button
                          variant="brand"
                          size="sm"
                          onClick={async () => {
                            setStatusMessage(null);
                            try {
                              const res = await apiConfirmDelivery(profile, d.id, true, 'Physical handover verified');
                              setStatusMessage({
                                type: 'ok',
                                text: `Confirmed delivery! Requirement fulfilled: ${res.updatedFulfilledQuantity} (${res.requirementStatus}).`,
                              });
                              setTick((t) => t + 1);
                            } catch (err) {
                              setStatusMessage({ type: 'err', text: err instanceof Error ? err.message : 'Confirmation blocked' });
                            }
                          }}
                        >
                          Confirm Receipt
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={async () => {
                            setStatusMessage(null);
                            try {
                              await apiConfirmDelivery(profile, d.id, false, 'Count discrepancy');
                              setStatusMessage({ type: 'ok', text: 'Delivery rejected cleanly.' });
                              setTick((t) => t + 1);
                            } catch (err) {
                              setStatusMessage({ type: 'err', text: err instanceof Error ? err.message : 'Error' });
                            }
                          }}
                        >
                          Reject
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="p-3.5 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] text-[12px] text-[#586056] flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-[#1d3310] shrink-0" aria-hidden="true" />
            <span>Self-confirmation and cross-organization approval are strictly prohibited on all shift and delivery ledgers.</span>
          </div>
        </div>
      </div>
    </div>
  );
};
