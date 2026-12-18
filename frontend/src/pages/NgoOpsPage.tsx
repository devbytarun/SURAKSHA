import React, { useEffect, useState, useMemo, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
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
  Mic,
  Copy,
  Check,
  Layers,
  ArrowRight,
  ChevronDown,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { listDisasters } from '../services/disasterService.ts';
import {
  listManagedOrganizationsForActor,
  listReliefRequirements,
  listProjectsForActor,
} from '../services/orgService.ts';
import { listVolunteersForReview } from '../services/volunteerService.ts';
import {
  listShifts,
  matchVolunteersForShift,
  listApplicationsForOrg,
} from '../services/assignmentService.ts';
import { listActiveSiteChallengesForOrg } from '../services/attendanceService.ts';
import { listDeliveriesForOrg } from '../services/reliefDeliveryService.ts';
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
import type { ParsedNgoVoiceCommand } from '../lib/ngo-voice-parser.ts';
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
import { SectorTerrainMap } from '../components/ecosystem/SectorTerrainMap.tsx';
import { VoiceFieldMic } from '../components/voice/VoiceFieldMic.tsx';
import { NgoVoiceCommandBar } from '../components/voice/NgoVoiceCommandBar.tsx';

type NgoWorkspaceTab = 'shifts' | 'attendance' | 'supplies' | 'projects';
type NgoDrawerMode = 'VOICE' | 'SHIFT' | 'REQ' | 'ORG' | null;
type CandidateFilter = 'ALL' | 'ELIGIBLE' | 'EXCLUDED';

function normalizeTab(val: string | null): NgoWorkspaceTab {
  if (val === 'attendance' || val === 'supplies' || val === 'projects') return val;
  return 'shifts';
}

export const NgoOpsPage: React.FC = () => {
  const { profile } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = normalizeTab(searchParams.get('tab'));

  const [tick, setTick] = useState(0);
  const [activeDrawer, setActiveDrawer] = useState<NgoDrawerMode>(null);
  const [candidateFilter, setCandidateFilter] = useState<CandidateFilter>('ALL');
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [orgMenuOpen, setOrgMenuOpen] = useState(false);
  const orgMenuRef = useRef<HTMLDivElement>(null);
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

  // Open New Shift state
  const [shTitle, setShTitle] = useState('');
  const [shCity, setShCity] = useState('Mandi');
  const [shState, setShState] = useState('Himachal Pradesh');
  const [shMode, setShMode] = useState<'FIELD' | 'CITY_REMOTE'>('FIELD');
  const [shSkillCat, setShSkillCat] = useState<VolunteerSkillCategory>('MEDICAL');
  const [shCredKeyword, setShCredKeyword] = useState('first|aid|medical|trauma');
  const [shRadiusKm, setShRadiusKm] = useState('50');
  const [shCapacity, setShCapacity] = useState('3');
  const [shSafetyTier, setShSafetyTier] = useState<'QUALIFIED_ONLY' | 'STANDARD'>('QUALIFIED_ONLY');

  // Relief delivery form state
  const [delivReqId, setDelivReqId] = useState('req-kullu-food');
  const [delivItem, setDelivItem] = useState('Cooked Food & Water Kits');
  const [delivQty, setDelivQty] = useState('50');
  const [delivEvidence, setDelivEvidence] = useState('dispatch-receipt-01.pdf');

  // Geofence override controls per assignment in supervisor queue
  const [overrideGeofenceByAssign, setOverrideGeofenceByAssign] = useState<Record<string, boolean>>({});
  const [overrideNotesByAssign, setOverrideNotesByAssign] = useState<Record<string, string>>({});
  const [remoteShortlist, setRemoteShortlist] = useState<ShiftMatchEvaluation[] | null>(null);

  useEffect(() => subscribeStoreUpdates(() => setTick((t) => t + 1)), []);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (orgMenuRef.current && !orgMenuRef.current.contains(e.target as Node)) {
        setOrgMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOrgMenuOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, []);

  const setActiveTab = (tab: NgoWorkspaceTab) => {
    const next = new URLSearchParams(searchParams);
    if (tab === 'shifts') next.delete('tab');
    else next.set('tab', tab);
    setSearchParams(next, { replace: true });
  };

  const toggleDrawer = (drawer: Exclude<NgoDrawerMode, null>) => {
    setActiveDrawer((curr) => (curr === drawer ? null : drawer));
  };

  const {
    disasters,
    organizations,
    selectedOrg,
    scopedProjects,
    requirements,
    consentedVolunteers,
    orgShifts,
    selectedShift,
    shiftEvaluations,
    orgApplications,
    activeChallenges,
    attendanceQueue,
    orgDeliveries,
  } = useMemo(() => {
    void tick;
    const dis = listDisasters();
    const orgs = listManagedOrganizationsForActor(profile);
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

  const filteredEvaluations = useMemo(() => {
    if (candidateFilter === 'ELIGIBLE') return shiftEvaluations.filter((e) => e.eligible);
    if (candidateFilter === 'EXCLUDED') return shiftEvaluations.filter((e) => !e.eligible);
    return shiftEvaluations;
  }, [shiftEvaluations, candidateFilter]);

  const eligibleCount = useMemo(
    () => shiftEvaluations.filter((e) => e.eligible).length,
    [shiftEvaluations]
  );

  const handleVoiceMicError = (msg: string) => {
    setStatusMessage({ type: 'err', text: msg });
  };

  const handleApplyVoiceCommand = (parsed: ParsedNgoVoiceCommand) => {
    const f = parsed.fields;
    if (parsed.intent === 'OPEN_SHIFT') {
      if (f.shiftTitle) setShTitle(f.shiftTitle);
      if (f.city) setShCity(f.city);
      if (f.state) setShState(f.state);
      if (f.mode) setShMode(f.mode);
      if (f.skillCategory) setShSkillCat(f.skillCategory);
      if (f.credentialKeyword !== undefined) setShCredKeyword(f.credentialKeyword);
      if (f.safetyTier) setShSafetyTier(f.safetyTier);
      if (f.radiusKm) setShRadiusKm(String(f.radiusKm));
      if (f.capacity) setShCapacity(String(f.capacity));
      if (f.disasterId) setReqDisasterId(f.disasterId);
      setActiveDrawer('SHIFT');
      setActiveTab('shifts');
    } else if (parsed.intent === 'PUBLISH_REQUIREMENT') {
      if (f.reqTitle) setReqTitle(f.reqTitle);
      if (f.reqCategory) setReqCategory(f.reqCategory);
      if (f.disasterId) setReqDisasterId(f.disasterId);
      if (f.quantity) setReqQty(String(f.quantity));
      if (f.unit) setReqUnit(f.unit);
      if (f.mode) setReqMode(f.mode);
      if (f.requiredSkill) setReqSkill(f.requiredSkill);
      setActiveDrawer('REQ');
    } else if (parsed.intent === 'REGISTER_ORG') {
      if (f.orgName) setOrgName(f.orgName);
      if (f.orgRegNo) setOrgReg(f.orgRegNo);
      if (f.city) setOrgCity(f.city);
      if (f.state) setOrgState(f.state);
      setActiveDrawer('ORG');
    } else if (parsed.intent === 'LOG_DELIVERY') {
      if (f.itemLabel) setDelivItem(f.itemLabel);
      if (f.quantity) setDelivQty(String(f.quantity));
      if (f.evidenceReference) setDelivEvidence(f.evidenceReference);
      setActiveDrawer(null);
      setActiveTab('supplies');
    }

    setStatusMessage({
      type: 'ok',
      text: `Voice Command applied (${parsed.confidence}% confidence): ${parsed.summary}. Review details and submit.`,
    });
  };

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
      setActiveDrawer(null);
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
      setActiveDrawer(null);
      setActiveTab('supplies');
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
      setActiveDrawer(null);
      setActiveTab('shifts');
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
      const upd = await apiRecordRequirementProgress(
        profile,
        selectedOrg.id,
        reqId,
        25,
        'Logged batch delivery confirmation'
      );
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

  const handleCopyCode = async (id: string, code: string) => {
    try {
      await navigator.clipboard?.writeText(code);
      setCopiedCodeId(id);
      setTimeout(() => setCopiedCodeId((curr) => (curr === id ? null : curr)), 1800);
    } catch {
      // Clipboard blocked in restricted browser contexts
    }
  };

  const pendingAttendanceCount = attendanceQueue.filter(
    (r) => !r.ledger && r.check_in && r.check_out && r.check_out.verification_status === 'PENDING_REVIEW'
  ).length;
  const pendingDeliveriesCount = orgDeliveries.filter(
    (d) => d.confirmation_status === 'PENDING_CONFIRMATION'
  ).length;

  return (
    <div className="space-y-4 pb-10 font-body suraksha-enter min-w-0">
      {/* Compact Header Banner + Workspace Selector */}
      <section className="bg-white border border-[#dadcd2] rounded-xl p-4 sm:p-5 shadow-card space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="space-y-1 max-w-2xl min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge
                variant={selectedOrg?.verification_status === 'VERIFIED' ? 'verified' : 'pending'}
                size="sm"
              >
                <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                <span>
                  {selectedOrg
                    ? `${selectedOrg.name} · ${selectedOrg.verification_status}`
                    : 'Select Organization'}
                </span>
              </Badge>
            </div>
            <h1 className="text-[22px] sm:text-[25px] font-semibold tracking-[-0.02em] leading-tight text-[#141812]">
              NGO Operations &amp; Relief Dispatch
            </h1>
            <p className="text-[13px] text-[#586056]">
              Coordinate skill-gated shifts, site codes, voice-assisted intake, and independent supply confirmation.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row xl:flex-col items-stretch sm:items-center xl:items-end gap-2 shrink-0">
            {organizations.length > 1 && (
              <div className="relative" ref={orgMenuRef}>
                <button
                  type="button"
                  id="ngo-org-workspace"
                  onClick={() => setOrgMenuOpen((v) => !v)}
                  aria-expanded={orgMenuOpen}
                  aria-haspopup="listbox"
                  className="inline-flex items-center justify-between gap-2 min-w-0 sm:max-w-[300px] px-3 py-1.5 rounded-lg border border-[#dadcd2] bg-[#f6f5f0] hover:bg-white text-[12px] font-medium text-[#141812] transition-colors"
                >
                  <span className="truncate">
                    {selectedOrg
                      ? `${selectedOrg.name} (${selectedOrg.verification_status})`
                      : 'Select Organization'}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" aria-hidden="true" />
                </button>

                {orgMenuOpen && (
                  <div
                    role="listbox"
                    aria-label="Managed organizations"
                    className="absolute right-0 mt-1.5 w-80 max-w-[90vw] rounded-xl border border-[#dadcd2] bg-white shadow-dropdown p-1.5 space-y-0.5 z-40"
                  >
                    {organizations.map((org) => {
                      const active = org.id === selectedOrg?.id;
                      return (
                        <button
                          key={org.id}
                          type="button"
                          role="option"
                          aria-selected={active}
                          onClick={() => {
                            setSelectedOrgId(org.id);
                            setOrgMenuOpen(false);
                          }}
                          className={`w-full text-left px-3 py-2 rounded-lg text-[12px] flex items-center justify-between gap-2 transition-colors ${
                            active
                              ? 'bg-[#ebf1e3] text-[#1d3310] font-semibold'
                              : 'text-[#363c34] hover:bg-[#f6f5f0]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="truncate">{org.name}</div>
                            <div className="text-[11px] text-[#586056]">
                              {org.city}, {org.state} · {org.verification_status}
                            </div>
                          </div>
                          {active && <Check className="w-3.5 h-3.5 shrink-0 text-[#1d3310]" aria-hidden="true" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant={activeDrawer === 'VOICE' ? 'coral' : 'secondary'}
                size="sm"
                onClick={() => toggleDrawer('VOICE')}
                leftIcon={<Mic className="w-4 h-4" />}
              >
                Voice Command
              </Button>
              {profile && (profile.role === 'NGO' || profile.role === 'ADMIN') && (
                <>
                  <Button
                    variant={activeDrawer === 'SHIFT' ? 'brand' : 'brand'}
                    size="sm"
                    onClick={() => toggleDrawer('SHIFT')}
                    leftIcon={<CalendarClock className="w-4 h-4" />}
                  >
                    Open Shift
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => toggleDrawer('REQ')}
                    leftIcon={<PlusCircle className="w-4 h-4" />}
                  >
                    Publish Need
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => toggleDrawer('ORG')}
                    leftIcon={<Building2 className="w-4 h-4" />}
                  >
                    Register NGO
                  </Button>
                </>
              )}
              <Link to="/report/found">
                <Button variant="secondary" size="sm">
                  Found Intake
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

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

      {/* Single Active Drawer Panel (Voice / Open Shift / Publish Need / Register NGO) */}
      {activeDrawer === 'VOICE' && (
        <NgoVoiceCommandBar
          onApplyCommand={handleApplyVoiceCommand}
          onClose={() => setActiveDrawer(null)}
        />
      )}

      {activeDrawer === 'SHIFT' && selectedOrg && (
        <form
          onSubmit={handleOpenShift}
          className="bg-white border border-[#b8cca3] rounded-2xl p-6 space-y-4 shadow-card suraksha-enter"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#dadcd2]">
            <div>
              <h2 className="type-card text-[#141812]">
                Open Skill-Gated Volunteer Shift ({selectedOrg.name})
              </h2>
              <p className="text-[13px] text-[#586056]">
                Type or use inline microphone icons to dictate shift details, radius fence, and capacity.
              </p>
            </div>
            <Badge variant="coral" size="sm">Geo-Fence Enabled</Badge>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label="Shift Title"
              value={shTitle}
              onChange={(e) => setShTitle(e.target.value)}
              placeholder="Mandi Field Triage Support…"
              rightIcon={
                <VoiceFieldMic
                  label="Shift Title"
                  onTranscript={(txt) => setShTitle(txt)}
                  onError={handleVoiceMicError}
                />
              }
              required
            />
            <Input
              label="Site City"
              value={shCity}
              onChange={(e) => setShCity(e.target.value)}
              placeholder="Mandi / Kullu / Jaipur…"
              rightIcon={
                <VoiceFieldMic
                  label="Site City"
                  onTranscript={(txt) => setShCity(txt)}
                  onError={handleVoiceMicError}
                />
              }
              required
            />
            <Input
              label="Site State"
              value={shState}
              onChange={(e) => setShState(e.target.value)}
              placeholder="Himachal Pradesh…"
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="sh-skill" className="block type-label text-[#363c34]">
                Required Skill
              </label>
              <select
                id="sh-skill"
                value={shSkillCat}
                onChange={(e) => setShSkillCat(e.target.value as VolunteerSkillCategory)}
                className="w-full text-[14px]"
              >
                <option value="MEDICAL">MEDICAL (Verified Cert)</option>
                <option value="LOGISTICS">LOGISTICS</option>
                <option value="RESCUE">RESCUE (Strict)</option>
                <option value="FAMILY_DESK">FAMILY_DESK</option>
                <option value="SHELTER">SHELTER</option>
                <option value="COMMUNICATION">COMMUNICATION</option>
              </select>
            </div>
            <Input
              label="Credential Keywords"
              value={shCredKeyword}
              onChange={(e) => setShCredKeyword(e.target.value)}
              placeholder="first|aid|medical…"
            />
            <Input
              label="Service Radius (km)"
              type="number"
              value={shRadiusKm}
              onChange={(e) => setShRadiusKm(e.target.value)}
              required
            />
            <Input
              label="Max Seats Capacity"
              type="number"
              value={shCapacity}
              onChange={(e) => setShCapacity(e.target.value)}
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div className="space-y-1.5">
              <label htmlFor="sh-mode" className="block type-label text-[#363c34]">
                Participation Mode
              </label>
              <select
                id="sh-mode"
                value={shMode}
                onChange={(e) => setShMode(e.target.value as 'FIELD' | 'CITY_REMOTE')}
                className="w-full text-[14px]"
              >
                <option value="FIELD">FIELD (Affected Zone)</option>
                <option value="CITY_REMOTE">CITY_REMOTE (Other City)</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="sh-tier" className="block type-label text-[#363c34]">
                Safety Tier
              </label>
              <select
                id="sh-tier"
                value={shSafetyTier}
                onChange={(e) => setShSafetyTier(e.target.value as 'QUALIFIED_ONLY' | 'STANDARD')}
                className="w-full text-[14px]"
              >
                <option value="QUALIFIED_ONLY">QUALIFIED_ONLY (Verified Cert Gate)</option>
                <option value="STANDARD">STANDARD (General Verified Volunteer)</option>
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setActiveDrawer(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="brand" size="sm">
                Publish Open Shift
              </Button>
            </div>
          </div>
        </form>
      )}

      {activeDrawer === 'ORG' && (
        <form
          onSubmit={handleRegisterOrg}
          className="bg-white border border-[#dadcd2] rounded-2xl p-6 space-y-4 shadow-card suraksha-enter"
        >
          <h2 className="type-card text-[#141812]">Submit Organization for Verification Review</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Input
              label="Organization Name"
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              placeholder="Kullu Valley Relief Trust…"
              rightIcon={
                <VoiceFieldMic
                  label="Organization Name"
                  onTranscript={(txt) => setOrgName(txt)}
                  onError={handleVoiceMicError}
                />
              }
              required
            />
            <Input
              label="Registration No."
              value={orgReg}
              onChange={(e) => setOrgReg(e.target.value)}
              placeholder="NGO-HP-2026-441…"
              required
            />
            <Input
              label="City"
              value={orgCity}
              onChange={(e) => setOrgCity(e.target.value)}
              placeholder="Mandi…"
              rightIcon={
                <VoiceFieldMic
                  label="City"
                  onTranscript={(txt) => setOrgCity(txt)}
                  onError={handleVoiceMicError}
                />
              }
              required
            />
            <Input
              label="State"
              value={orgState}
              onChange={(e) => setOrgState(e.target.value)}
              placeholder="Himachal Pradesh…"
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setActiveDrawer(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" size="sm">
              Submit for Admin Approval
            </Button>
          </div>
        </form>
      )}

      {activeDrawer === 'REQ' && selectedOrg && (
        <form
          onSubmit={handlePublishReq}
          className="bg-white border border-[#b8cca3] rounded-2xl p-6 space-y-4 shadow-card suraksha-enter"
        >
          <h2 className="type-card text-[#141812]">Publish Relief Requirement ({selectedOrg.name})</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="req-disaster" className="block type-label text-[#363c34]">
                Disaster Event
              </label>
              <select
                id="req-disaster"
                value={reqDisasterId}
                onChange={(e) => setReqDisasterId(e.target.value)}
                className="w-full text-[14px]"
              >
                {disasters.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            <Input
              label="Requirement Title"
              value={reqTitle}
              onChange={(e) => setReqTitle(e.target.value)}
              placeholder="200 Winter Blankets…"
              rightIcon={
                <VoiceFieldMic
                  label="Requirement Title"
                  onTranscript={(txt) => setReqTitle(txt)}
                  onError={handleVoiceMicError}
                />
              }
              required
            />
            <div className="space-y-1.5">
              <label htmlFor="req-cat" className="block type-label text-[#363c34]">
                Category
              </label>
              <select
                id="req-cat"
                value={reqCategory}
                onChange={(e) => setReqCategory(e.target.value as ReliefRequirementCategory)}
                className="w-full text-[14px]"
              >
                <option value="FOOD_WATER">Food &amp; Water</option>
                <option value="MEDICAL">Medical Aid</option>
                <option value="SHELTER">Shelter Kits</option>
                <option value="LOGISTICS">Transportation / Logistics</option>
                <option value="MISSING_DESK">Missing-Person Desk</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <Input
              label="Target Quantity"
              type="number"
              value={reqQty}
              onChange={(e) => setReqQty(e.target.value)}
              required
            />
            <Input
              label="Unit"
              value={reqUnit}
              onChange={(e) => setReqUnit(e.target.value)}
              placeholder="blankets / packets…"
              required
            />
            <div className="space-y-1.5">
              <label htmlFor="req-mode" className="block type-label text-[#363c34]">
                Mode
              </label>
              <select
                id="req-mode"
                value={reqMode}
                onChange={(e) => setReqMode(e.target.value as 'FIELD' | 'CITY_REMOTE')}
                className="w-full text-[14px]"
              >
                <option value="FIELD">FIELD</option>
                <option value="CITY_REMOTE">CITY_REMOTE</option>
              </select>
            </div>
            <Input
              label="Verified Skill Gate (Optional)"
              value={reqSkill}
              onChange={(e) => setReqSkill(e.target.value)}
              placeholder="Verified EMT…"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setActiveDrawer(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" size="sm">
              Publish Requirement
            </Button>
          </div>
        </form>
      )}

      {/* Workspace Navigation Tabs (Eliminates vertical stack clutter) */}
      <nav
        aria-label="NGO Operations Sections"
        className="grid grid-cols-2 lg:grid-cols-4 gap-2 bg-white border border-[#dadcd2] rounded-2xl p-2 shadow-card"
      >
        <button
          type="button"
          onClick={() => setActiveTab('shifts')}
          aria-current={activeTab === 'shifts' ? 'page' : undefined}
          className={`px-3.5 py-2.5 rounded-xl text-[13px] font-semibold flex items-center justify-between gap-2 transition-colors ${
            activeTab === 'shifts'
              ? 'bg-[#1d3310] text-white'
              : 'text-[#363c34] hover:bg-[#f6f5f0]'
          }`}
        >
          <span className="inline-flex items-center gap-2 min-w-0 truncate">
            <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Shifts &amp; Matching</span>
          </span>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] tabular-nums ${
              activeTab === 'shifts' ? 'bg-white/15 text-white' : 'bg-[#f0efe8] text-[#141812]'
            }`}
          >
            {orgShifts.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('attendance')}
          aria-current={activeTab === 'attendance' ? 'page' : undefined}
          className={`px-3.5 py-2.5 rounded-xl text-[13px] font-semibold flex items-center justify-between gap-2 transition-colors ${
            activeTab === 'attendance'
              ? 'bg-[#1d3310] text-white'
              : 'text-[#363c34] hover:bg-[#f6f5f0]'
          }`}
        >
          <span className="inline-flex items-center gap-2 min-w-0 truncate">
            <Radio className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Attendance &amp; Roster</span>
          </span>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] tabular-nums ${
              activeTab === 'attendance'
                ? 'bg-white/15 text-white'
                : pendingAttendanceCount > 0
                ? 'bg-[#fef5e7] text-[#8f4f00]'
                : 'bg-[#f0efe8] text-[#141812]'
            }`}
          >
            {attendanceQueue.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('supplies')}
          aria-current={activeTab === 'supplies' ? 'page' : undefined}
          className={`px-3.5 py-2.5 rounded-xl text-[13px] font-semibold flex items-center justify-between gap-2 transition-colors ${
            activeTab === 'supplies'
              ? 'bg-[#1d3310] text-white'
              : 'text-[#363c34] hover:bg-[#f6f5f0]'
          }`}
        >
          <span className="inline-flex items-center gap-2 min-w-0 truncate">
            <PackageCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Supplies &amp; Receipts</span>
          </span>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] tabular-nums ${
              activeTab === 'supplies'
                ? 'bg-white/15 text-white'
                : pendingDeliveriesCount > 0
                ? 'bg-[#fef5e7] text-[#8f4f00]'
                : 'bg-[#f0efe8] text-[#141812]'
            }`}
          >
            {requirements.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('projects')}
          aria-current={activeTab === 'projects' ? 'page' : undefined}
          className={`px-3.5 py-2.5 rounded-xl text-[13px] font-semibold flex items-center justify-between gap-2 transition-colors ${
            activeTab === 'projects'
              ? 'bg-[#1d3310] text-white'
              : 'text-[#363c34] hover:bg-[#f6f5f0]'
          }`}
        >
          <span className="inline-flex items-center gap-2 min-w-0 truncate">
            <Layers className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Org &amp; Projects</span>
          </span>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] tabular-nums ${
              activeTab === 'projects' ? 'bg-white/15 text-white' : 'bg-[#f0efe8] text-[#141812]'
            }`}
          >
            {scopedProjects.length}
          </span>
        </button>
      </nav>

      {/* TAB 1: SHIFTS & ELIGIBILITY MATCHING (Balanced 2-column grid) */}
      {activeTab === 'shifts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Column: Map + Site Verification Codes */}
          <div className="lg:col-span-5 flex flex-col gap-5 min-w-0">
            <SectorTerrainMap
              selectedCity={selectedShift?.site_city || 'Mandi'}
              focusRadiusKm={selectedShift?.service_radius_km || 50}
              title={
                selectedShift
                  ? `Geo-Fence: ${selectedShift.site_city} (${selectedShift.service_radius_km} km)`
                  : 'Shift Geo-Fence Preview'
              }
              subtitle="Active shift operational corridor & verified service perimeter."
            />

            {profile && (
              <div className="bg-white border border-[#dadcd2] rounded-2xl p-5 space-y-4 shadow-card flex-1 flex flex-col justify-between">
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="type-card text-[#141812]">Site Verification Codes</h2>
                      <p className="text-[12px] text-[#586056]">
                        Short-lived check-in codes for QR verification.
                      </p>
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
                            setStatusMessage({
                              type: 'err',
                              text: err instanceof Error ? err.message : 'Issue code failed',
                            });
                          }
                        }}
                      >
                        Generate Site Code
                      </Button>
                    )}
                  </div>

                  {activeChallenges.length === 0 ? (
                    <div className="p-4 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] text-[13px] text-[#586056]">
                      No active site codes issued yet. Click Generate Site Code to issue a live check-in token.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {activeChallenges.map((c) => (
                        <div
                          key={c.id}
                          className="p-3.5 rounded-xl bg-[#ebf1e3] border border-[#b8cca3] flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-[15px] font-mono font-bold text-[#1d3310]">
                              {c.code}
                            </div>
                            <div className="text-[11px] font-mono text-[#363c34] truncate">
                              {c.qr_payload}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleCopyCode(c.id, c.code)}
                              aria-label={`Copy site code ${c.code}`}
                              className="px-2 py-1 rounded-lg bg-white border border-[#b8cca3] text-[11px] font-semibold text-[#1d3310] inline-flex items-center gap-1 hover:bg-[#f6f5f0]"
                            >
                              {copiedCodeId === c.id ? (
                                <>
                                  <Check className="w-3 h-3" aria-hidden="true" /> Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" aria-hidden="true" /> Copy
                                </>
                              )}
                            </button>
                            <Badge variant="verified" size="sm">Active</Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {selectedShift && (
                  <div className="pt-3 border-t border-[#dadcd2] flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#586056] tabular-nums">
                    <span>Active shift perimeter: {selectedShift.service_radius_km} km</span>
                    <span>
                      Seats filled: {selectedShift.assigned_count}/{selectedShift.max_capacity}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Column: Clean Shift Matching Panel */}
          <div className="lg:col-span-7 bg-white border border-[#dadcd2] rounded-2xl p-6 space-y-5 shadow-card flex flex-col justify-between min-w-0">
            <div className="space-y-4">
              <div className="space-y-3 pb-4 border-b border-[#dadcd2]">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="type-section text-[#141812] flex items-center gap-2">
                      <Users className="w-5 h-5 text-[#1d3310] shrink-0" aria-hidden="true" />
                      <span>Eligibility-First Shift Matching</span>
                    </h2>
                    <p className="text-[13px] text-[#586056] mt-0.5">
                      Verified credentials and safety gates filter closer unqualified candidates before distance ranking.
                    </p>
                  </div>

                  {orgShifts.length > 0 && (
                    <div className="sm:w-[270px] shrink-0">
                      <label htmlFor="ngo-shift-selector" className="sr-only">
                        Select shift to match volunteers
                      </label>
                      <select
                        id="ngo-shift-selector"
                        value={selectedShift?.id || ''}
                        onChange={(e) => setSelectedShiftId(e.target.value)}
                        className="w-full bg-[#f6f5f0] text-[13px] font-medium"
                      >
                        {orgShifts.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.title} ({s.assigned_count}/{s.max_capacity} seats)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {/* Metadata + Filter Pills */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-[#586056]">
                    {selectedShift && (
                      <>
                        <Badge variant="outline" size="sm">{selectedShift.participation_mode}</Badge>
                        <Badge variant="outline" size="sm">{selectedShift.safety_tier}</Badge>
                        <Badge variant="outline" size="sm">
                          <span className="tabular-nums">{selectedShift.service_radius_km} km fence</span>
                        </Badge>
                      </>
                    )}
                  </div>

                  <div className="inline-flex rounded-xl border border-[#dadcd2] bg-[#f6f5f0] p-0.5 text-[12px] font-semibold">
                    {(
                      [
                        ['ALL', `All (${shiftEvaluations.length})`],
                        ['ELIGIBLE', `Eligible (${eligibleCount})`],
                        ['EXCLUDED', `Excluded (${shiftEvaluations.length - eligibleCount})`],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setCandidateFilter(key)}
                        className={`px-2.5 py-1 rounded-lg tabular-nums transition-colors ${
                          candidateFilter === key
                            ? 'bg-white text-[#141812] shadow-sm'
                            : 'text-[#586056] hover:text-[#141812]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {filteredEvaluations.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredEvaluations.map((ev, idx) => {
                    const isTrailingOdd =
                      idx === filteredEvaluations.length - 1 &&
                      filteredEvaluations.length % 2 === 1;
                    return (
                    <article
                      key={ev.volunteer_profile_id}
                      className={`p-4 rounded-xl border flex flex-col justify-between gap-3 suraksha-card-interactive ${
                        isTrailingOdd ? 'md:col-span-2 ' : ''
                      }${
                        ev.eligible
                          ? 'bg-[#eaf5ec] border-[#b6d9be]'
                          : 'bg-[#f8f8f4] border-[#dadcd2]'
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-[15px] font-semibold text-[#141812] truncate">
                              {ev.volunteer_name}
                            </h3>
                            <p className="text-[12px] text-[#586056] tabular-nums">
                              {ev.city}, {ev.state}
                              {ev.distance_km !== null ? ` · ${ev.distance_km} km from site` : ''}
                            </p>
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

                        <p className="text-[13px] text-[#363c34] leading-snug">
                          {ev.eligible ? ev.inclusion_reasons.join(' · ') : ev.exclusion_reasons.join(' ')}
                        </p>
                      </div>

                      {ev.eligible && profile && selectedShift && (
                        <div className="pt-2.5 border-t border-[#b6d9be] flex justify-end">
                          <Button
                            variant="brand"
                            size="sm"
                            onClick={async () => {
                              setStatusMessage(null);
                              try {
                                await apiOfferAssignment(profile, selectedShift.id, ev.volunteer_profile_id);
                                setStatusMessage({
                                  type: 'ok',
                                  text: `Offered shift assignment to ${ev.volunteer_name}.`,
                                });
                                setTick((t) => t + 1);
                              } catch (err) {
                                setStatusMessage({
                                  type: 'err',
                                  text: err instanceof Error ? err.message : 'Assignment blocked',
                                });
                              }
                            }}
                          >
                            Offer Shift Assignment
                          </Button>
                        </div>
                      )}
                    </article>
                    );
                  })}
                </div>
              ) : (
                <div className="p-6 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] text-[13px] text-[#586056]">
                  {shiftEvaluations.length === 0
                    ? 'Sign in as an approved NGO coordinator of this verified organization (or ADMIN) to evaluate eligible volunteer shortlists.'
                    : `No candidates match the "${candidateFilter}" filter for this shift.`}
                </div>
              )}

              {orgApplications.length > 0 && (
                <div className="pt-4 border-t border-[#dadcd2] space-y-2.5">
                  <div className="text-[14px] font-semibold text-[#141812]">
                    Shift Applications Queue ({orgApplications.length})
                  </div>
                  {orgApplications.map((app) => (
                    <div
                      key={app.id}
                      className="p-3.5 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] flex flex-wrap items-center justify-between gap-2 text-[13px]"
                    >
                      <div className="min-w-0">
                        <span className="font-semibold text-[#141812]">Applicant: {app.volunteer_profile_id}</span>
                        <div className="text-[12px] text-[#586056]">{app.eligibility_summary}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge
                          variant={
                            app.status === 'APPROVED'
                              ? 'verified'
                              : app.status === 'REJECTED'
                              ? 'critical'
                              : 'pending'
                          }
                          size="sm"
                        >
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
                                  setStatusMessage({
                                    type: 'ok',
                                    text: 'Application approved and shift offer issued.',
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
                              Approve &amp; Offer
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
                                  setStatusMessage({
                                    type: 'err',
                                    text: err instanceof Error ? err.message : 'Error',
                                  });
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

            <div className="pt-3 border-t border-[#dadcd2] flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#586056]">
              <span>Missing or expired credentials never rank above verified responders.</span>
              <button
                type="button"
                onClick={() => setActiveTab('attendance')}
                className="font-semibold text-[#1d3310] hover:underline inline-flex items-center gap-1"
              >
                <span>Open Attendance Review</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ATTENDANCE & CONSENTED ROSTER (Balanced 2-column grid) */}
      {activeTab === 'attendance' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Supervisor Attendance Approval Queue */}
          <div className="lg:col-span-7 bg-white border border-[#dadcd2] rounded-2xl p-6 space-y-4 shadow-card min-w-0">
            <div className="pb-3 border-b border-[#dadcd2]">
              <h2 className="type-section text-[#141812] flex items-center gap-2">
                <Radio className="w-5 h-5 text-[#1d3310]" aria-hidden="true" />
                Supervisor Attendance Approval Queue ({attendanceQueue.length})
              </h2>
              <p className="text-[13px] text-[#586056] mt-0.5">
                Independent sign-off credits the verified service ledger and updates CSR totals. Dictate justification notes if overriding a geo-fence exception.
              </p>
            </div>

            {!profile ? (
              <div className="p-4 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] text-[13px] text-[#586056]">
                Sign in as an approved NGO supervisor to review shift check-ins and check-outs.
              </div>
            ) : attendanceQueue.length === 0 ? (
              <div className="p-5 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] text-[13px] text-[#586056]">
                No volunteer check-in/out pairs awaiting verification yet. Volunteers submit attendance under Volunteers Hub using an active SRK site code.
              </div>
            ) : (
              <div className="divide-y divide-[#dadcd2]">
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
                    <div key={row.assignment_id} className="py-4 first:pt-1 last:pb-1 space-y-3 text-[13px]">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="font-semibold text-[#141812] text-[15px]">
                            {row.volunteer_name} - {row.shift_title}
                          </div>
                          <div className="text-[#586056] font-mono tabular-nums text-[12px]">
                            IN: {row.check_in ? row.check_in.device_recorded_at.slice(11, 16) : 'Pending'} | OUT:{' '}
                            {row.check_out ? row.check_out.device_recorded_at.slice(11, 16) : 'Pending'}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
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

                        <div className="flex items-center gap-2 shrink-0">
                          {row.ledger ? (
                            <Badge variant="verified" size="sm">
                              Approved: {row.ledger.approved_minutes} min
                            </Badge>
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
                        <div className="p-3.5 rounded-xl bg-[#fdf0f0] border border-[#e8bcbc] space-y-2.5">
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
                            placeholder="Speak or type justification notes for OUTSIDE_FENCE override…"
                            rightIcon={
                              <VoiceFieldMic
                                label="Geofence Justification Notes"
                                onTranscript={(txt) =>
                                  setOverrideNotesByAssign((prev) => ({
                                    ...prev,
                                    [row.assignment_id]: prev[row.assignment_id]
                                      ? `${prev[row.assignment_id]} ${txt}`
                                      : txt,
                                  }))
                                }
                                onError={handleVoiceMicError}
                              />
                            }
                            className="!min-h-[38px] text-[13px] bg-white"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Column: Consented NGO-Affiliated Volunteers Roster */}
          <div className="lg:col-span-5 bg-white border border-[#dadcd2] rounded-2xl p-6 space-y-4 shadow-card min-w-0">
            <div className="pb-3 border-b border-[#dadcd2]">
              <h2 className="type-card text-[#141812]">
                Consented Organization Volunteers ({consentedVolunteers.length})
              </h2>
              <p className="text-[12px] text-[#586056]">
                Inspect credentials only when volunteers consented to organization sharing.
              </p>
            </div>

            {consentedVolunteers.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] text-[13px] text-[#586056]">
                No organization-consented volunteer credentials waiting in this workspace.
              </div>
            ) : (
              <div className="space-y-3">
                {consentedVolunteers.map(({ profile: vp, credentials }) => (
                  <div
                    key={vp.id}
                    className="p-4 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] space-y-2.5 text-[13px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <strong className="text-[15px] text-[#141812]">{vp.full_name}</strong>
                        <span className="text-[#586056] block text-[12px]">
                          {vp.city}, {vp.state} ({vp.availability_status})
                        </span>
                      </div>
                      <Badge
                        variant={vp.verification_status === 'VERIFIED' ? 'verified' : 'pending'}
                        size="sm"
                      >
                        {vp.verification_status}
                      </Badge>
                    </div>
                    {credentials.map((cred) => (
                      <div
                        key={cred.id}
                        className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#dadcd2]"
                      >
                        <span className="text-[12px] text-[#363c34]">
                          {cred.credential_title} ({cred.issuer_name})
                        </span>
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={cred.status === 'VERIFIED' ? 'verified' : 'pending'}
                            size="sm"
                          >
                            {cred.status}
                          </Badge>
                          {cred.status !== 'VERIFIED' && (
                            <Button
                              variant="brand"
                              size="sm"
                              onClick={async () => {
                                try {
                                  await apiReviewVolunteerCredential(
                                    profile,
                                    cred.id,
                                    'VERIFIED',
                                    'Verified by affiliated NGO'
                                  );
                                  setStatusMessage({
                                    type: 'ok',
                                    text: `Verified "${cred.credential_title}".`,
                                  });
                                  setTick((t) => t + 1);
                                } catch (err) {
                                  setStatusMessage({
                                    type: 'err',
                                    text: err instanceof Error ? err.message : 'Blocked',
                                  });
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
            )}

            <div className="p-3.5 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] text-[12px] text-[#586056] flex items-center gap-2">
              <Lock className="w-3.5 h-3.5 text-[#1d3310] shrink-0" aria-hidden="true" />
              <span>
                Self-approval and cross-organization approval are strictly prohibited on all attendance ledgers.
              </span>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SUPPLIES & RELIEF DELIVERIES (Clean balanced split) */}
      {activeTab === 'supplies' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Active Requirements with progress tracks */}
          <div className="lg:col-span-7 bg-white border border-[#dadcd2] rounded-2xl p-6 space-y-4 shadow-card min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#dadcd2]">
              <div>
                <h2 className="type-section text-[#141812] flex items-center gap-2">
                  <PackageCheck className="w-5 h-5 text-[#1d3310]" aria-hidden="true" />
                  Active Relief Requirements ({requirements.length})
                </h2>
                <p className="text-[13px] text-[#586056] mt-0.5">
                  Track physical supplies claimed by verified organizations separately from volunteer hours.
                </p>
              </div>
              {profile && (profile.role === 'NGO' || profile.role === 'ADMIN') && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setActiveDrawer('REQ')}
                  leftIcon={<PlusCircle className="w-3.5 h-3.5" />}
                >
                  New Need
                </Button>
              )}
            </div>

            <div className="divide-y divide-[#dadcd2]">
              {requirements.map((req) => {
                const ratio =
                  req.target_quantity > 0
                    ? Math.min(1, req.fulfilled_quantity / req.target_quantity)
                    : 0;
                return (
                  <div key={req.id} className="py-3.5 first:pt-1 last:pb-1 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                      <div className="min-w-0">
                        <span className="font-semibold text-[#141812] block text-[15px]">
                          {req.title}
                        </span>
                        <span className="text-[#586056] tabular-nums">
                          {req.fulfilled_quantity} / {req.target_quantity} {req.unit}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge variant={req.status === 'FULFILLED' ? 'verified' : 'pending'} size="sm">
                          {req.status}
                        </Badge>
                        {profile && !req.claimed_by_org_id && req.organization_id !== selectedOrg?.id && (
                          <Button variant="secondary" size="sm" onClick={() => handleClaim(req.id)}>
                            Claim
                          </Button>
                        )}
                        {profile && (
                          <Button
                            variant="brand"
                            size="sm"
                            aria-label={`Log +25 ${req.unit} for ${req.title}`}
                            onClick={() => handleLogDelivery(req.id)}
                          >
                            Log +25
                          </Button>
                        )}
                      </div>
                    </div>
                    <div className="suraksha-progress-track">
                      <div
                        className="suraksha-progress-fill bg-[#1d3310]"
                        style={{ transform: `scaleX(${Math.max(0.04, ratio)})` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Column: Delivery Batch Logger (with Voice) + Receipt Confirmations */}
          <div className="lg:col-span-5 space-y-5 min-w-0">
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
                    setStatusMessage({
                      type: 'err',
                      text: err instanceof Error ? err.message : 'Delivery log blocked',
                    });
                  }
                }}
                className="bg-white border border-[#dadcd2] rounded-2xl p-6 space-y-3.5 shadow-card"
              >
                <div>
                  <h2 className="type-card text-[#141812]">Log Physical Delivery Batch</h2>
                  <p className="text-[12px] text-[#586056]">
                    Enter quantity &amp; dispatch receipt manually or via field voice dictation.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="deliv-req" className="block type-label text-[#363c34]">
                    Target Requirement
                  </label>
                  <select
                    id="deliv-req"
                    value={delivReqId}
                    onChange={(e) => setDelivReqId(e.target.value)}
                    className="w-full text-[13px]"
                  >
                    {requirements.map((r) => (
                      <option key={r.id} value={r.id}>{r.title}</option>
                    ))}
                  </select>
                </div>

                <Input
                  label="Item Description"
                  value={delivItem}
                  onChange={(e) => setDelivItem(e.target.value)}
                  rightIcon={
                    <VoiceFieldMic
                      label="Delivery Item Description"
                      onTranscript={(txt) => setDelivItem(txt)}
                      onError={handleVoiceMicError}
                    />
                  }
                  required
                />

                <div className="space-y-3">
                  <Input
                    label="Quantity"
                    type="number"
                    value={delivQty}
                    onChange={(e) => setDelivQty(e.target.value)}
                    required
                  />
                  <Input
                    label="Receipt Reference"
                    value={delivEvidence}
                    onChange={(e) => setDelivEvidence(e.target.value)}
                    rightIcon={
                      <VoiceFieldMic
                        label="Receipt Reference"
                        onTranscript={(txt) => setDelivEvidence(txt)}
                        onError={handleVoiceMicError}
                      />
                    }
                  />
                </div>

                <div className="flex justify-end pt-1">
                  <Button type="submit" variant="brand" size="sm">
                    Log Delivery Batch
                  </Button>
                </div>
              </form>
            )}

            <div className="bg-white border border-[#dadcd2] rounded-2xl p-6 space-y-3 shadow-card">
              <h3 className="type-card text-[#141812]">
                Delivery Confirmation Receipts ({orgDeliveries.length})
              </h3>

              {orgDeliveries.length === 0 ? (
                <div className="p-4 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] text-[13px] text-[#586056]">
                  No physical delivery batches logged yet. Submit a batch above to initiate independent receipt confirmation.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {orgDeliveries.map((d) => (
                    <div
                      key={d.id}
                      className="p-3.5 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] flex flex-wrap items-center justify-between gap-2 text-[13px]"
                    >
                      <div className="min-w-0">
                        <strong className="text-[#141812] block">{d.item_label}</strong>
                        <span className="font-mono text-[12px] text-[#586056] tabular-nums">
                          {d.quantity} {d.unit} · {d.evidence_reference || 'no ref'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge
                          variant={
                            d.confirmation_status === 'CONFIRMED'
                              ? 'verified'
                              : d.confirmation_status === 'REJECTED'
                              ? 'critical'
                              : 'pending'
                          }
                          size="sm"
                        >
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
                                  const res = await apiConfirmDelivery(
                                    profile,
                                    d.id,
                                    true,
                                    'Physical handover verified'
                                  );
                                  setStatusMessage({
                                    type: 'ok',
                                    text: `Confirmed delivery! Requirement fulfilled: ${res.updatedFulfilledQuantity} (${res.requirementStatus}).`,
                                  });
                                  setTick((t) => t + 1);
                                } catch (err) {
                                  setStatusMessage({
                                    type: 'err',
                                    text: err instanceof Error ? err.message : 'Confirmation blocked',
                                  });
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
                                  setStatusMessage({
                                    type: 'err',
                                    text: err instanceof Error ? err.message : 'Error',
                                  });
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

              <div className="p-3 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] text-[12px] text-[#586056] flex items-center gap-2">
                <Lock className="w-3.5 h-3.5 text-[#1d3310] shrink-0" aria-hidden="true" />
                <span>Self-confirmation of your own submitted delivery receipt is blocked.</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: ORGANIZATIONS & ISOLATED PROJECTS */}
      {activeTab === 'projects' && (
        <div className="bg-white border border-[#dadcd2] rounded-2xl p-6 space-y-5 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#dadcd2]">
            <div>
              <h2 className="type-section text-[#141812]">
                Organizations &amp; Isolated Relief Projects
              </h2>
              <p className="text-[13px] text-[#586056] mt-0.5">
                Draft projects and volunteer rosters remain isolated inside verified organization memberships.
              </p>
            </div>
            {selectedOrg && (
              <div className="flex flex-wrap items-center gap-2 text-[12px]">
                <Badge variant="outline" size="sm">Reg: {selectedOrg.registration_number}</Badge>
                <Badge variant="outline" size="sm">
                  {selectedOrg.city}, {selectedOrg.state}
                </Badge>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {scopedProjects.map((p) => (
              <div
                key={p.id}
                className="p-4 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] flex items-start justify-between gap-3"
              >
                <div>
                  <h3 className="text-[15px] font-semibold text-[#141812]">{p.title}</h3>
                  <p className="text-[13px] text-[#586056] mt-1">{p.description}</p>
                </div>
                <Badge variant={p.status === 'ACTIVE' ? 'verified' : 'pending'} size="sm">
                  {p.status}
                </Badge>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
