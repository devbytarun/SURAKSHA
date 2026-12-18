import React, { useEffect, useState, useMemo, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Users,
  MapPin,
  ShieldCheck,
  Search,
  FilePlus,
  Heart,
  CheckCircle2,
  Lock,
  ArrowRight,
  Radio,
  Award,
  PlusCircle,
  Clock,
  Navigation,
  AlertTriangle,
  Briefcase,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { hasPermission } from '../lib/permissions.ts';
import { listDisasters } from '../services/disasterService.ts';
import { listOrganizationsForActor } from '../services/orgService.ts';
import {
  getOwnVolunteerBundle,
  discoverVolunteerOpportunities,
} from '../services/volunteerService.ts';
import {
  listShifts,
  listVolunteerApplicationsAndAssignments,
  evaluateVolunteerForShift,
  haversineKm,
} from '../services/assignmentService.ts';
import { KNOWN_CITY_COORDS } from '../services/phase4AssignmentStore.ts';
import { listVolunteerAssistedCaseStatuses } from '../services/coordinationService.ts';
import {
  saveOfflineAttendanceDraft,
  listOfflineAttendanceDrafts,
  listAttendanceEventsForAssignment,
  getVolunteerVerifiedHoursSummary,
} from '../services/attendanceService.ts';
import {
  apiAddVolunteerSkill,
  apiApplyToShift,
  apiFlushOfflineAttendance,
  apiRecordAttendanceEvent,
  apiRespondToAssignment,
  apiSaveVolunteerOnboarding,
  apiSubmitVolunteerCredential,
  getHydratedMyAttendanceSummary,
} from '../services/backendSync.ts';
import { subscribeStoreUpdates } from '../lib/storeEvents.ts';
import { newPhase2Id } from '../services/phase2Store.ts';
import type {
  VolunteerParticipationMode,
  VolunteerAffiliationType,
  VolunteerAvailabilityStatus,
  VolunteerSkillCategory,
} from '../types/index.ts';
import { Badge } from '../components/ui/Badge.tsx';
import { Button } from '../components/ui/Button.tsx';
import { Input } from '../components/ui/Input.tsx';

type VolunteerTab = 'shifts' | 'assignments' | 'profile';

const SECTOR_QUICK_CITIES = ['Kullu', 'Mandi', 'Shimla', 'Jaipur'] as const;

export const VolunteerHubPage: React.FC = () => {
  const { profile } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tick, setTick] = useState(0);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const rawTab = searchParams.get('tab');
  const activeTab: VolunteerTab =
    rawTab === 'assignments' || rawTab === 'profile' ? rawTab : 'shifts';

  const setActiveTab = (tab: VolunteerTab) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    setSearchParams(next, { replace: true });
  };

  const initialBundle = useMemo(() => {
    void tick;
    return profile
      ? getOwnVolunteerBundle(profile.id)
      : { profile: null, skills: [], credentials: [] };
  }, [profile, tick]);

  const organizations = useMemo(() => {
    void tick;
    return listOrganizationsForActor(profile);
  }, [profile, tick]);

  const disasters = useMemo(() => {
    void tick;
    return listDisasters();
  }, [tick]);

  const hydratedProfileSigRef = useRef<string | null>(null);
  const lastProfileUserIdRef = useRef<string | null>(null);
  const isProfileDirtyRef = useRef(false);

  const existingVp = initialBundle.profile;
  const [fullName, setFullName] = useState(existingVp?.full_name || profile?.full_name || '');
  const [phone, setPhone] = useState(existingVp?.contact_phone || profile?.phone || '');
  const [city, setCity] = useState(existingVp?.city || 'Kullu');
  const [stateName, setStateName] = useState(existingVp?.state || 'Himachal Pradesh');
  const [emergencyName, setEmergencyName] = useState(existingVp?.emergency_contact_name || '');
  const [emergencyPhone, setEmergencyPhone] = useState(existingVp?.emergency_contact_phone || '');
  const [languagesText, setLanguagesText] = useState(
    existingVp?.languages.join(', ') || 'Hindi, English'
  );
  const [experienceSummary, setExperienceSummary] = useState(
    existingVp?.experience_summary || ''
  );
  const [availabilityStatus, setAvailabilityStatus] = useState<VolunteerAvailabilityStatus>(
    existingVp?.availability_status || 'IMMEDIATE'
  );
  const [hoursPerWeek, setHoursPerWeek] = useState(
    String(existingVp?.availability_hours_per_week ?? 16)
  );
  const [mode, setMode] = useState<VolunteerParticipationMode>(
    existingVp?.participation_mode || 'FIELD'
  );
  const [affiliationType, setAffiliationType] = useState<VolunteerAffiliationType>(
    existingVp?.affiliation_type || 'INDEPENDENT'
  );
  const [affiliatedOrgId, setAffiliatedOrgId] = useState(
    existingVp?.affiliated_org_id || organizations[0]?.id || ''
  );
  const [consentLocation, setConsentLocation] = useState(
    existingVp?.consent_location_checkin || false
  );
  const [consentOrgInfo, setConsentOrgInfo] = useState(
    existingVp?.consent_personal_info_org || false
  );
  const [adultConfirmed, setAdultConfirmed] = useState(true);

  // Skill & Credential form state
  const [skillName, setSkillName] = useState('');
  const [skillCategory, setSkillCategory] = useState<VolunteerSkillCategory>('LOGISTICS');
  const [skillYears, setSkillYears] = useState('1');
  const [credTitle, setCredTitle] = useState('');
  const [credIssuer, setCredIssuer] = useState('');
  const [credCertNum, setCredCertNum] = useState('');
  const [credEvidence, setCredEvidence] = useState('');
  const [credExpiry, setCredExpiry] = useState('');

  // Opportunity & Shift discovery filters
  const [oppDisaster, setOppDisaster] = useState<string>('ALL');
  const [oppMode, setOppMode] = useState<'ALL' | 'FIELD' | 'CITY_REMOTE'>('ALL');
  const [oppCityQuery, setOppCityQuery] = useState('');
  const [siteCodeInputs, setSiteCodeInputs] = useState<Record<string, string>>({});
  const [demoShiftDurationHours, setDemoShiftDurationHours] = useState<'REAL' | '2'>('2');

  useEffect(() => subscribeStoreUpdates(() => setTick((t) => t + 1)), []);

  useEffect(() => {
    const currentUserId = profile?.id ?? null;
    if (lastProfileUserIdRef.current !== currentUserId) {
      lastProfileUserIdRef.current = currentUserId;
      hydratedProfileSigRef.current = null;
      isProfileDirtyRef.current = false;
    }

    const vp = initialBundle.profile;
    const nextSig = vp
      ? JSON.stringify({
          id: vp.id,
          updated_at: vp.updated_at,
          full_name: vp.full_name,
          contact_phone: vp.contact_phone,
          city: vp.city,
          state: vp.state,
          participation_mode: vp.participation_mode,
          affiliation_type: vp.affiliation_type,
          affiliated_org_id: vp.affiliated_org_id,
          availability_status: vp.availability_status,
          availability_hours_per_week: vp.availability_hours_per_week,
          verification_status: vp.verification_status,
        })
      : profile
      ? `profile:${profile.id}:${profile.full_name}:${profile.phone}`
      : 'anon';

    if (isProfileDirtyRef.current || hydratedProfileSigRef.current === nextSig) {
      return;
    }
    hydratedProfileSigRef.current = nextSig;

    if (vp) {
      setFullName(vp.full_name || profile?.full_name || '');
      setPhone(vp.contact_phone || profile?.phone || '');
      setCity(vp.city || 'Kullu');
      setStateName(vp.state || 'Himachal Pradesh');
      setEmergencyName(vp.emergency_contact_name || '');
      setEmergencyPhone(vp.emergency_contact_phone || '');
      setLanguagesText((vp.languages || []).join(', ') || 'Hindi, English');
      setExperienceSummary(vp.experience_summary || '');
      setAvailabilityStatus(vp.availability_status || 'IMMEDIATE');
      setHoursPerWeek(String(vp.availability_hours_per_week ?? 16));
      setMode(vp.participation_mode || 'FIELD');
      setAffiliationType(vp.affiliation_type || 'INDEPENDENT');
      setAffiliatedOrgId(vp.affiliated_org_id || organizations[0]?.id || '');
      setConsentLocation(Boolean(vp.consent_location_checkin));
      setConsentOrgInfo(Boolean(vp.consent_personal_info_org));
    } else if (profile) {
      setFullName(profile.full_name || '');
      setPhone(profile.phone || '');
    }
  }, [initialBundle.profile, profile, organizations]);

  const canFoundReport = hasPermission(profile?.role, 'CREATE_FOUND_REPORT');
  const canMissingReport = hasPermission(profile?.role, 'CREATE_MISSING_REPORT');
  const canVoice = hasPermission(profile?.role, 'USE_VOICE_AI');

  const opportunities = useMemo(() => {
    void tick;
    const context = initialBundle.profile
      ? { profile: initialBundle.profile, credentials: initialBundle.credentials }
      : null;
    return discoverVolunteerOpportunities(
      { disasterId: oppDisaster, mode: oppMode, city: oppCityQuery },
      context
    );
  }, [initialBundle, oppDisaster, oppMode, oppCityQuery, tick]);

  const {
    allShifts,
    myApplications,
    myAssignments,
    myAssistedCases,
    verifiedHoursSummary,
    myOfflineDrafts,
  } = useMemo(() => {
    void tick;
    const shifts = listShifts();
    const mine = profile
      ? listVolunteerApplicationsAndAssignments(profile.id)
      : { applications: [], assignments: [] };
    let assisted: ReturnType<typeof listVolunteerAssistedCaseStatuses> = [];
    if (profile && profile.verification_status === 'APPROVED') {
      try {
        assisted = listVolunteerAssistedCaseStatuses(profile);
      } catch {
        assisted = [];
      }
    }
    const hrs = profile
      ? getHydratedMyAttendanceSummary() || getVolunteerVerifiedHoursSummary(profile.id)
      : { verifiedMinutes: 0, verifiedHours: 0, pendingAssignmentsCount: 0, entries: [] };
    const drafts = listOfflineAttendanceDrafts(profile);
    return {
      allShifts: shifts,
      myApplications: mine.applications,
      myAssignments: mine.assignments,
      myAssistedCases: assisted,
      verifiedHoursSummary: hrs,
      myOfflineDrafts: drafts,
    };
  }, [profile, tick]);

  const filteredShifts = useMemo(() => {
    const q = oppCityQuery.trim().toLowerCase();
    return allShifts.filter((s) => {
      if (oppDisaster !== 'ALL' && s.disaster_id !== oppDisaster) return false;
      if (oppMode !== 'ALL' && s.participation_mode !== oppMode) return false;
      if (q && !s.site_city.toLowerCase().includes(q) && !s.site_state.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [allShifts, oppDisaster, oppMode, oppCityQuery]);

  const computeDistanceFromCity = (
    siteCity: string,
    siteLat: number | null,
    siteLng: number | null
  ): number | null => {
    const refCoords = KNOWN_CITY_COORDS[(existingVp?.city || city).trim().toLowerCase()];
    const dstCoords =
      siteLat !== null && siteLng !== null
        ? { lat: siteLat, lng: siteLng }
        : KNOWN_CITY_COORDS[siteCity.trim().toLowerCase()];
    if (!refCoords || !dstCoords) return null;
    return Math.round(haversineKm(refCoords.lat, refCoords.lng, dstCoords.lat, dstCoords.lng));
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!adultConfirmed) {
      setFeedback({
        type: 'err',
        text: 'Minor Protection Policy: Field deployment requires 18+ confirmation or supervised youth custodian registration.',
      });
      return;
    }
    try {
      const saved = await apiSaveVolunteerOnboarding(profile, {
        full_name: fullName,
        contact_phone: phone,
        city,
        state: stateName,
        emergency_contact_name: emergencyName,
        emergency_contact_phone: emergencyPhone,
        languages: languagesText.split(',').map((l) => l.trim()).filter(Boolean),
        experience_summary: experienceSummary,
        availability_status: availabilityStatus,
        availability_hours_per_week: parseInt(hoursPerWeek, 10) || 0,
        participation_mode: mode,
        affiliation_type: affiliationType,
        affiliated_org_id: affiliationType === 'NGO_AFFILIATED' ? affiliatedOrgId : null,
        preferred_activities: [mode === 'CITY_REMOTE' ? 'Family intake desk' : 'Camp & relief logistics'],
        consent_location_checkin: consentLocation,
        consent_personal_info_org: consentOrgInfo,
        submitForReview: true,
      });
      isProfileDirtyRef.current = false;
      hydratedProfileSigRef.current = null;
      setFeedback({
        type: 'ok',
        text: `Volunteer profile saved (${saved.verification_status}). Self-declared entries await independent verification.`,
      });
      setTick((t) => t + 1);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save volunteer profile.',
      });
    }
  };

  const handleAddSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!existingVp) {
      setFeedback({ type: 'err', text: 'Save your volunteer profile first before adding skills.' });
      return;
    }
    setFeedback(null);
    try {
      await apiAddVolunteerSkill(profile, existingVp.id, {
        skill_name: skillName,
        category: skillCategory,
        experience_years: parseInt(skillYears, 10) || 0,
      });
      setSkillName('');
      setFeedback({
        type: 'ok',
        text: 'Skill declared. Upload supporting certification for clearance on hazardous/medical shifts.',
      });
      setTick((t) => t + 1);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not add skill.' });
    }
  };

  const handleSubmitCredential = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!existingVp) {
      setFeedback({
        type: 'err',
        text: 'Save your volunteer profile first before submitting credentials.',
      });
      return;
    }
    setFeedback(null);
    try {
      const cred = await apiSubmitVolunteerCredential(profile, existingVp.id, {
        credential_title: credTitle,
        issuer_name: credIssuer,
        certificate_number: credCertNum,
        evidence_reference: credEvidence,
        expires_at: credExpiry || undefined,
      });
      setCredTitle('');
      setCredIssuer('');
      setCredCertNum('');
      setCredEvidence('');
      setFeedback({
        type: 'ok',
        text: `Credential "${cred.credential_title}" queued (${cred.status}). Clearance requires Admin or NGO review.`,
      });
      setTick((t) => t + 1);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not submit credential.',
      });
    }
  };

  const pendingActionCount = myAssignments.filter(
    (a) => a.status === 'OFFERED' || a.status === 'ACCEPTED'
  ).length;

  return (
    <div className="space-y-4 pb-10 font-body suraksha-enter">
      {/* Compact Operational Volunteer Header */}
      <section className="bg-white border border-[#dadcd2] rounded-xl p-4 sm:p-5 shadow-card space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="brand" size="sm">Volunteer Network</Badge>
              <Badge
                variant={
                  existingVp?.verification_status === 'VERIFIED'
                    ? 'verified'
                    : existingVp?.verification_status === 'SUSPENDED' ||
                      existingVp?.verification_status === 'REJECTED'
                    ? 'critical'
                    : 'pending'
                }
                size="sm"
              >
                <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                <span>{existingVp?.verification_status || 'UNREGISTERED'}</span>
              </Badge>
              <Badge variant="outline" size="sm">
                <Clock className="w-3 h-3 text-[#175424]" aria-hidden="true" />
                <span className="tabular-nums">{verifiedHoursSummary.verifiedHours} hrs verified</span>
              </Badge>
            </div>
            <h1 className="text-[22px] sm:text-[25px] font-semibold tracking-[-0.02em] leading-tight text-[#141812]">
              Volunteer Shifts &amp; Credential Dispatch
            </h1>
            <p className="text-[13px] text-[#586056]">
              Active city: <strong className="text-[#141812]">{existingVp?.city || city}</strong> - verified skills gate shifts before distance ranking.
            </p>
          </div>

          {/* Segmented Track Toggle + Purposeful Case Action */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              className="inline-flex rounded-lg bg-[#f0efe8] p-1 border border-[#dadcd2]"
              role="group"
              aria-label="Participation track"
            >
              <button
                type="button"
                onClick={() => {
                  isProfileDirtyRef.current = true;
                  setMode('FIELD');
                  setOppMode('FIELD');
                  setCity('Kullu');
                  setStateName('Himachal Pradesh');
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[12px] font-semibold transition-colors cursor-pointer ${
                  mode === 'FIELD' || mode === 'BOTH'
                    ? 'bg-[#1d3310] text-white'
                    : 'text-[#363c34] hover:text-[#141812]'
                }`}
              >
                <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Field (On-Site)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  isProfileDirtyRef.current = true;
                  setMode('CITY_REMOTE');
                  setOppMode('CITY_REMOTE');
                  setCity('Jaipur');
                  setStateName('Rajasthan');
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[12px] font-semibold transition-colors cursor-pointer ${
                  mode === 'CITY_REMOTE'
                    ? 'bg-[#1d3310] text-white'
                    : 'text-[#363c34] hover:text-[#141812]'
                }`}
              >
                <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                <span>City Desk</span>
              </button>
            </div>

            {mode === 'FIELD' || mode === 'BOTH' ? (
              <Link to={canFoundReport ? '/report/found' : '/volunteer/report/found'}>
                <Button variant="secondary" size="sm" leftIcon={<FilePlus className="w-3.5 h-3.5" />}>
                  Found Report
                </Button>
              </Link>
            ) : (
              <Link to={canMissingReport ? '/report/missing' : '/volunteer/report/missing'}>
                <Button variant="secondary" size="sm" leftIcon={<Heart className="w-3.5 h-3.5" />}>
                  Missing Help
                </Button>
              </Link>
            )}

            <Link to="/cases">
              <Button variant="secondary" size="sm" leftIcon={<Search className="w-3.5 h-3.5" />}>
                Cases
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className={`px-3.5 py-2.5 rounded-xl border text-[13px] font-medium flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-[#eaf5ec] border-[#b6d9be] text-[#175424]'
              : 'bg-[#fdf0f0] border-[#e8bcbc] text-[#a32020]'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* URL-Synced 3-Tab Workspace Navigation */}
      <nav
        aria-label="Volunteer workspace sections"
        className="bg-white border border-[#dadcd2] rounded-xl p-1.5 shadow-card flex flex-wrap sm:grid sm:grid-cols-3 gap-1.5"
      >
        <button
          type="button"
          onClick={() => setActiveTab('shifts')}
          className={`flex-1 sm:flex-none whitespace-nowrap flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
            activeTab === 'shifts'
              ? 'bg-[#1d3310] text-white'
              : 'text-[#363c34] hover:bg-[#f0efe8]'
          }`}
        >
          <Briefcase className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Open Shifts</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[11px] tabular-nums ${
              activeTab === 'shifts' ? 'bg-white/20 text-white' : 'bg-[#f0efe8] text-[#141812]'
            }`}
          >
            {filteredShifts.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('assignments')}
          className={`flex-1 sm:flex-none whitespace-nowrap flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
            activeTab === 'assignments'
              ? 'bg-[#1d3310] text-white'
              : 'text-[#363c34] hover:bg-[#f0efe8]'
          }`}
        >
          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Check-In &amp; Hours</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[11px] tabular-nums ${
              activeTab === 'assignments'
                ? 'bg-white/20 text-white'
                : pendingActionCount > 0
                ? 'bg-[#fef5e7] text-[#8f4f00]'
                : 'bg-[#f0efe8] text-[#141812]'
            }`}
          >
            {myAssignments.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('profile')}
          className={`flex-1 sm:flex-none whitespace-nowrap flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
            activeTab === 'profile'
              ? 'bg-[#1d3310] text-white'
              : 'text-[#363c34] hover:bg-[#f0efe8]'
          }`}
        >
          <Award className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Profile &amp; Certs</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[11px] tabular-nums ${
              activeTab === 'profile' ? 'bg-white/20 text-white' : 'bg-[#f0efe8] text-[#141812]'
            }`}
          >
            {initialBundle.credentials.length}
          </span>
        </button>
      </nav>

      {/* TAB 1: SHIFT DISCOVERY, ELIGIBILITY & RELIEF NEEDS */}
      {activeTab === 'shifts' && (
        <div className="space-y-4">
          {/* Onboarding prompt strip if unprofiled */}
          {!existingVp && (
            <div className="px-4 py-3 rounded-xl bg-[#fef5e7] border border-[#efc784] flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#8f4f00]">
              <span>
                Complete your responder profile and upload skill credentials to compute verified shift eligibility.
              </span>
              <Button variant="coral" size="sm" onClick={() => setActiveTab('profile')}>
                Complete Onboarding
              </Button>
            </div>
          )}

          {/* Compact Sector Pills + Filter Controls */}
          <div className="bg-white border border-[#dadcd2] rounded-xl p-3.5 sm:p-4 shadow-card space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Sector quick filter">
                <button
                  type="button"
                  onClick={() => setOppCityQuery('')}
                  className={`px-2.5 py-1 rounded-full text-[12px] font-medium transition-colors cursor-pointer ${
                    oppCityQuery === ''
                      ? 'bg-[#1d3310] text-white'
                      : 'bg-[#f6f5f0] border border-[#dadcd2] text-[#363c34] hover:border-[#1d3310]'
                  }`}
                >
                  All Sectors
                </button>
                {SECTOR_QUICK_CITIES.map((c) => {
                  const active = oppCityQuery.toLowerCase() === c.toLowerCase();
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setOppCityQuery(active ? '' : c)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[12px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#1d3310] text-white'
                          : 'bg-[#f6f5f0] border border-[#dadcd2] text-[#363c34] hover:border-[#1d3310]'
                      }`}
                    >
                      <MapPin className="w-3 h-3" aria-hidden="true" />
                      <span>{c}</span>
                    </button>
                  );
                })}
              </div>

              <span className="text-[12px] text-[#586056] tabular-nums">
                {filteredShifts.length} shifts · {opportunities.length} sector needs
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                aria-label="Filter disaster"
                value={oppDisaster}
                onChange={(e) => setOppDisaster(e.target.value)}
                className="text-[13px] bg-[#f6f5f0] text-[#141812] !min-h-[36px] !py-1"
              >
                <option value="ALL">All Disasters</option>
                {disasters.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter participation mode"
                value={oppMode}
                onChange={(e) => setOppMode(e.target.value as 'ALL' | 'FIELD' | 'CITY_REMOTE')}
                className="text-[13px] bg-[#f6f5f0] text-[#141812] !min-h-[36px] !py-1"
              >
                <option value="ALL">Field &amp; City Remote</option>
                <option value="FIELD">Field On-Site Only</option>
                <option value="CITY_REMOTE">City Remote Desk Only</option>
              </select>

              <Input
                aria-label="Filter by city manually"
                value={oppCityQuery}
                onChange={(e) => setOppCityQuery(e.target.value)}
                placeholder="Search city (Kullu, Mandi, Jaipur)…"
                className="!min-h-[36px] !py-1 text-[13px]"
              />
            </div>
          </div>

          {/* 2-Column Balanced Shift Cards */}
          {filteredShifts.length === 0 ? (
            <div className="p-6 text-center rounded-xl bg-white border border-[#dadcd2] text-[13px] text-[#586056] shadow-card">
              No shifts match these filters. Clear the city filter above to view all sectors.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              {filteredShifts.map((sh, idx) => {
                const existingApp = myApplications.find((a) => a.shift_id === sh.id);
                const evalObj = existingVp ? evaluateVolunteerForShift(existingVp, sh) : null;
                const distKm =
                  evalObj?.distance_km ??
                  computeDistanceFromCity(sh.site_city, sh.site_lat, sh.site_lng);
                const seatFillRatio =
                  sh.max_capacity > 0 ? Math.min(1, sh.assigned_count / sh.max_capacity) : 0;
                const isUrgent =
                  sh.safety_tier === 'QUALIFIED_ONLY' || sh.assigned_count < sh.max_capacity;
                const isOddTrailing =
                  idx === filteredShifts.length - 1 && filteredShifts.length % 2 === 1;

                return (
                  <div
                    key={sh.id}
                    className={`p-4 rounded-xl border space-y-2.5 shadow-card flex flex-col justify-between ${
                      isOddTrailing ? 'lg:col-span-2' : ''
                    } ${
                      evalObj && !evalObj.eligible
                        ? 'bg-[#faf9f5] border-[#dadcd2]'
                        : 'bg-white border-[#b8cca3]'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {isUrgent && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#fef5e7] border border-[#efc784] text-[11px] font-semibold text-[#9a4600]">
                                <span
                                  className="w-1.5 h-1.5 rounded-full bg-[#d97706] suraksha-pulse"
                                  aria-hidden="true"
                                />
                                {sh.safety_tier === 'QUALIFIED_ONLY'
                                  ? 'Qualified Gate'
                                  : 'Open Shift'}
                              </span>
                            )}
                            {sh.required_skill_category && (
                              <Badge
                                variant={
                                  sh.required_skill_category === 'MEDICAL' ? 'critical' : 'brand'
                                }
                                size="sm"
                              >
                                {sh.required_skill_category}
                              </Badge>
                            )}
                            <Badge
                              variant={sh.participation_mode === 'CITY_REMOTE' ? 'info' : 'outline'}
                              size="sm"
                            >
                              {sh.participation_mode === 'CITY_REMOTE' ? 'Remote Desk' : 'Field'}
                            </Badge>
                          </div>
                          <h2 className="text-[16px] font-semibold text-[#141812] leading-snug">
                            {sh.title}
                          </h2>
                        </div>

                        <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-start gap-2 shrink-0 tabular-nums">
                          {distKm !== null && (
                            <span className="inline-block text-[12px] font-mono font-semibold text-[#1d3310] bg-[#ebf1e3] px-2 py-0.5 rounded border border-[#b8cca3]">
                              {sh.participation_mode === 'CITY_REMOTE'
                                ? 'Remote'
                                : `${distKm} km`}
                            </span>
                          )}
                          <div className="text-[11px] text-[#586056]">
                            {sh.service_radius_km} km fence
                          </div>
                        </div>
                      </div>

                      <p className="text-[13px] text-[#363c34] leading-snug">{sh.description}</p>

                      {/* Compact Capacity Progress */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[12px] tabular-nums">
                          <span className="text-[#586056] flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-[#1d3310]" aria-hidden="true" />
                            {sh.site_city}, {sh.site_state}
                          </span>
                          <span className="font-semibold text-[#141812]">
                            {sh.assigned_count}/{sh.max_capacity} seats
                          </span>
                        </div>
                        <div className="suraksha-progress-track">
                          <div
                            className="suraksha-progress-fill"
                            style={{
                              transform: `scaleX(${Math.max(0.04, seatFillRatio)})`,
                              backgroundColor: seatFillRatio >= 1 ? '#a32020' : '#1d3310',
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Eligibility Reason + Compact Action */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-[#e6e7df]">
                      <div className="text-[12px] flex items-start gap-1.5 min-w-0">
                        {evalObj ? (
                          evalObj.eligible ? (
                            <>
                              <CheckCircle2
                                className="w-3.5 h-3.5 text-[#175424] shrink-0 mt-0.5"
                                aria-hidden="true"
                              />
                              <span className="text-[#175424] font-medium">
                                {evalObj.inclusion_reasons.join(' · ')}
                              </span>
                            </>
                          ) : (
                            <>
                              <Lock
                                className="w-3.5 h-3.5 text-[#8f4f00] shrink-0 mt-0.5"
                                aria-hidden="true"
                              />
                              <span className="text-[#8f4f00] font-medium">
                                {evalObj.exclusion_reasons.join(' ')}
                              </span>
                            </>
                          )
                        ) : (
                          <span className="text-[#586056]">
                            Save responder profile to compute verified eligibility.
                          </span>
                        )}
                      </div>

                      <div className="shrink-0">
                        {existingApp ? (
                          <Badge
                            variant={
                              existingApp.status === 'APPROVED'
                                ? 'verified'
                                : existingApp.status === 'REJECTED'
                                ? 'critical'
                                : 'pending'
                            }
                            size="sm"
                          >
                            {existingApp.status}
                          </Badge>
                        ) : profile ? (
                          <Button
                            variant={evalObj?.eligible ? 'brand' : 'secondary'}
                            size="sm"
                            className="!min-h-[34px] !px-3 text-[12px]"
                            disabled={!evalObj?.eligible || sh.status !== 'OPEN' || sh.assigned_count >= sh.max_capacity}
                            onClick={async () => {
                              setFeedback(null);
                              try {
                                await apiApplyToShift(
                                  profile,
                                  sh.id,
                                  'Ready to support sector deployment'
                                );
                                setFeedback({
                                  type: 'ok',
                                  text: `Application submitted for "${sh.title}".`,
                                });
                                setTick((t) => t + 1);
                              } catch (err) {
                                setFeedback({
                                  type: 'err',
                                  text: err instanceof Error ? err.message : 'Cannot apply',
                                });
                              }
                            }}
                          >
                            {sh.assigned_count >= sh.max_capacity ? 'Shift Full' : !evalObj?.eligible ? 'Verification Required' : 'Apply'}
                          </Button>
                        ) : (
                          <Link to="/login">
                            <Button
                              variant="secondary"
                              size="sm"
                              className="!min-h-[34px] !px-3 text-[12px]"
                            >
                              Sign In to Apply
                            </Button>
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Compact Linked Relief Needs Strip */}
          {opportunities.length > 0 && (
            <div className="bg-white border border-[#dadcd2] rounded-xl p-4 shadow-card space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15px] font-semibold text-[#141812]">
                  Sector Relief Needs ({opportunities.length})
                </h2>
                <Link
                  to="/disasters"
                  className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#1d3310] hover:underline"
                >
                  All Sectors <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </Link>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {opportunities.map((opp) => {
                  const ratio =
                    opp.target_quantity > 0
                      ? Math.min(1, opp.fulfilled_quantity / opp.target_quantity)
                      : 0;
                  return (
                    <div
                      key={opp.requirement_id}
                      className="p-3 rounded-lg bg-[#f6f5f0] border border-[#dadcd2] space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-1.5">
                        <span className="text-[13px] font-semibold text-[#141812] leading-snug line-clamp-2">
                          {opp.title}
                        </span>
                        <Badge
                          variant={
                            opp.preliminary_eligibility === 'LIKELY_ELIGIBLE'
                              ? 'verified'
                              : 'pending'
                          }
                          size="sm"
                        >
                          {opp.city}
                        </Badge>
                      </div>
                      <div className="text-[12px] text-[#586056] tabular-nums">
                        {opp.fulfilled_quantity} / {opp.target_quantity} {opp.unit}
                      </div>
                      <div className="suraksha-progress-track">
                        <div
                          className="suraksha-progress-fill bg-[#175424]"
                          style={{ transform: `scaleX(${Math.max(0.04, ratio)})` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ACTIVE ASSIGNMENTS, CHECK-IN/OUT & SERVICE LEDGER */}
      {activeTab === 'assignments' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-8 bg-white border border-[#dadcd2] rounded-xl p-4 space-y-3 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[16px] font-semibold text-[#141812]">
                  Assignments &amp; Check-In Attendance ({myAssignments.length})
                </h2>
                <p className="text-[12px] text-[#586056]">
                  Check-in &amp; check-out stay pending until an independent NGO supervisor approves hours.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <label htmlFor="demo-shift-len" className="text-[12px] text-[#586056]">
                  Duration:
                </label>
                <select
                  id="demo-shift-len"
                  value={demoShiftDurationHours}
                  onChange={(e) => setDemoShiftDurationHours(e.target.value as 'REAL' | '2')}
                  className="text-[12px] bg-[#f6f5f0] text-[#141812] !min-h-[32px] !py-1 !px-2"
                >
                  <option value="2">+2h Shift Preset</option>
                  <option value="REAL">Real Elapsed Time</option>
                </select>
              </div>
            </div>

            {myAssignments.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] flex flex-wrap items-center justify-between gap-3 text-[13px] text-[#586056]">
                <span>
                  No shift offers or active assignments yet. Apply to an open shift or check with your NGO coordinator.
                </span>
                <Button variant="brand" size="sm" onClick={() => setActiveTab('shifts')}>
                  Browse Open Shifts
                </Button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {myAssignments.map((assign) => {
                  const sh = allShifts.find((s) => s.id === assign.shift_id);
                  const attEvents = listAttendanceEventsForAssignment(assign.id);
                  const checkInEv = attEvents.find((e) => e.event_type === 'CHECK_IN');
                  const checkOutEv = attEvents.find((e) => e.event_type === 'CHECK_OUT');
                  const enteredCode = siteCodeInputs[assign.id] || '';

                  const resolveCheckOutTime = () => {
                    if (demoShiftDurationHours === '2' && checkInEv) {
                      const inMs = new Date(checkInEv.device_recorded_at).getTime();
                      return new Date(inMs + 120 * 60000).toISOString();
                    }
                    return new Date().toISOString();
                  };

                  return (
                    <div
                      key={assign.id}
                      className="p-3.5 rounded-xl bg-[#ebf1e3] border border-[#b8cca3] space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[14px] font-semibold text-[#141812] truncate">
                            {sh?.title || assign.shift_id}
                          </div>
                          <div className="text-[12px] text-[#363c34] tabular-nums">
                            {sh?.site_city} · Capacity{' '}
                            {sh ? `${sh.assigned_count}/${sh.max_capacity}` : '-'}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <Badge
                            variant={
                              assign.status === 'ACCEPTED' || assign.status === 'COMPLETED'
                                ? 'verified'
                                : assign.status === 'DECLINED'
                                ? 'critical'
                                : 'pending'
                            }
                            size="sm"
                          >
                            {assign.status}
                          </Badge>
                          {assign.status === 'OFFERED' && (
                            <>
                              <Button
                                variant="brand"
                                size="sm"
                                className="!min-h-[32px] !px-2.5 text-[12px]"
                                onClick={async () => {
                                  setFeedback(null);
                                  try {
                                    const res = await apiRespondToAssignment(
                                      profile,
                                      assign.id,
                                      'ACCEPTED'
                                    );
                                    setFeedback({
                                      type: 'ok',
                                      text: `Assignment accepted! Shift capacity updated (${res.shift.assigned_count}/${res.shift.max_capacity}).`,
                                    });
                                    setTick((t) => t + 1);
                                  } catch (err) {
                                    setFeedback({
                                      type: 'err',
                                      text:
                                        err instanceof Error ? err.message : 'Cannot accept shift',
                                    });
                                  }
                                }}
                              >
                                Accept
                              </Button>
                              <Button
                                variant="secondary"
                                size="sm"
                                className="!min-h-[32px] !px-2.5 text-[12px]"
                                onClick={async () => {
                                  setFeedback(null);
                                  try {
                                    await apiRespondToAssignment(profile, assign.id, 'DECLINED');
                                    setFeedback({ type: 'ok', text: 'Assignment declined cleanly.' });
                                    setTick((t) => t + 1);
                                  } catch (err) {
                                    setFeedback({
                                      type: 'err',
                                      text: err instanceof Error ? err.message : 'Error',
                                    });
                                  }
                                }}
                              >
                                Decline
                              </Button>
                            </>
                          )}
                        </div>
                      </div>

                      {assign.status === 'ACCEPTED' && (
                        <div className="p-2.5 rounded-lg bg-white border border-[#b8cca3] flex flex-col sm:flex-row sm:items-center gap-2">
                          <Input
                            aria-label="Site check-in code"
                            value={enteredCode}
                            onChange={(e) =>
                              setSiteCodeInputs((prev) => ({
                                ...prev,
                                [assign.id]: e.target.value,
                              }))
                            }
                            placeholder="Site code (e.g., SRK-1234) optional offline…"
                            className="!min-h-[34px] !py-1 text-[12px] flex-1"
                          />
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            {!checkInEv ? (
                              <>
                                <Button
                                  variant="brand"
                                  size="sm"
                                  className="!min-h-[34px] !px-3 text-[12px]"
                                  onClick={async () => {
                                    setFeedback(null);
                                    try {
                                      await apiRecordAttendanceEvent(profile, {
                                        assignment_id: assign.id,
                                        event_type: 'CHECK_IN',
                                        client_event_id: newPhase2Id('chk'),
                                        site_challenge_code: enteredCode || null,
                                      });
                                      setFeedback({
                                        type: 'ok',
                                        text: 'Check-In recorded (Pending supervisor review).',
                                      });
                                      setTick((t) => t + 1);
                                    } catch (err) {
                                      setFeedback({
                                        type: 'err',
                                        text: err instanceof Error ? err.message : 'Check-in failed',
                                      });
                                    }
                                  }}
                                >
                                  Check In
                                </Button>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  className="!min-h-[34px] !px-3 text-[12px]"
                                  onClick={() => {
                                    saveOfflineAttendanceDraft(profile, {
                                      assignment_id: assign.id,
                                      event_type: 'CHECK_IN',
                                      site_challenge_code: enteredCode || null,
                                    });
                                    setFeedback({
                                      type: 'ok',
                                      text: 'Saved Check-In offline draft for this account.',
                                    });
                                    setTick((t) => t + 1);
                                  }}
                                >
                                  Offline Draft
                                </Button>
                              </>
                            ) : !checkOutEv ? (
                              <>
                                <Button
                                  variant="brand"
                                  size="sm"
                                  className="!min-h-[34px] !px-3 text-[12px]"
                                  onClick={async () => {
                                    setFeedback(null);
                                    try {
                                      await apiRecordAttendanceEvent(profile, {
                                        assignment_id: assign.id,
                                        event_type: 'CHECK_OUT',
                                        client_event_id: newPhase2Id('chk'),
                                        site_challenge_code: enteredCode || null,
                                        device_recorded_at: resolveCheckOutTime(),
                                      });
                                      setFeedback({
                                        type: 'ok',
                                        text: 'Check-Out logged (Pending supervisor approval before crediting hours).',
                                      });
                                      setTick((t) => t + 1);
                                    } catch (err) {
                                      setFeedback({
                                        type: 'err',
                                        text: err instanceof Error ? err.message : 'Check-out failed',
                                      });
                                    }
                                  }}
                                >
                                  Check Out
                                </Button>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  className="!min-h-[34px] !px-3 text-[12px]"
                                  onClick={() => {
                                    saveOfflineAttendanceDraft(profile, {
                                      assignment_id: assign.id,
                                      event_type: 'CHECK_OUT',
                                      site_challenge_code: enteredCode || null,
                                      device_recorded_at: resolveCheckOutTime(),
                                    });
                                    setFeedback({ type: 'ok', text: 'Saved Check-Out offline draft.' });
                                    setTick((t) => t + 1);
                                  }}
                                >
                                  Offline Out
                                </Button>
                              </>
                            ) : (
                              <Badge
                                variant={
                                  checkOutEv.verification_status === 'APPROVED'
                                    ? 'verified'
                                    : 'pending'
                                }
                                size="sm"
                              >
                                Attendance: {checkOutEv.verification_status}
                              </Badge>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Sidebar: Service Ledger + Offline Drafts + Case Bridges */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-white border border-[#dadcd2] rounded-xl p-4 shadow-card space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15px] font-semibold text-[#141812]">Verified Service Ledger</h2>
                <span className="text-[16px] font-semibold text-[#175424] tabular-nums">
                  {verifiedHoursSummary.verifiedHours} hrs
                </span>
              </div>
              <p className="text-[12px] text-[#586056] tabular-nums">
                {verifiedHoursSummary.verifiedMinutes} verified minutes - {verifiedHoursSummary.pendingAssignmentsCount} pending supervisor audit.
              </p>

              {myOfflineDrafts.length > 0 && (
                <div className="pt-2.5 border-t border-[#e6e7df] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-[#141812]">
                      Offline Drafts ({myOfflineDrafts.length})
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="!min-h-[30px] !px-2.5 text-[11px]"
                      onClick={async () => {
                        setFeedback(null);
                        try {
                          const res = await apiFlushOfflineAttendance(profile);
                          setFeedback({
                            type: res.failedCount > 0 ? 'err' : 'ok',
                            text: `Flushed offline drafts: ${res.syncedCount} synced (pending review), ${res.failedCount} failed.`,
                          });
                          setTick((t) => t + 1);
                        } catch (err) {
                          setFeedback({
                            type: 'err',
                            text: err instanceof Error ? err.message : 'Flush error',
                          });
                        }
                      }}
                    >
                      Flush Drafts
                    </Button>
                  </div>
                  {myOfflineDrafts.map((d) => (
                    <div
                      key={d.id}
                      className="flex items-center justify-between gap-2 bg-[#f6f5f0] px-2.5 py-1.5 rounded-lg border border-[#dadcd2] text-[12px]"
                    >
                      <span className="font-mono">
                        {d.event_type} ({d.device_recorded_at.slice(11, 16)})
                      </span>
                      <Badge
                        variant={
                          d.sync_state === 'SYNCED_PENDING_REVIEW'
                            ? 'pending'
                            : d.sync_state === 'FAILED'
                            ? 'critical'
                            : 'shade'
                        }
                        size="sm"
                      >
                        {d.sync_state}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {canVoice && (
              <Link
                to="/report/voice"
                className="p-3.5 rounded-xl bg-white border border-[#dadcd2] hover:border-[#1d3310] shadow-card flex items-center justify-between gap-2 transition-colors"
              >
                <div className="flex items-center gap-2 text-[13px] font-semibold text-[#141812]">
                  <Radio className="w-4 h-4 text-[#c25e00]" aria-hidden="true" />
                  <span>Voice &amp; Radio Intake Parser</span>
                </div>
                <ArrowRight className="w-4 h-4 text-[#1d3310]" aria-hidden="true" />
              </Link>
            )}

            {myAssistedCases.length > 0 && (
              <div className="bg-white border border-[#dadcd2] rounded-xl p-4 shadow-card space-y-2">
                <div className="text-[13px] font-semibold text-[#141812]">
                  Submitted Case Provenance ({myAssistedCases.length})
                </div>
                {myAssistedCases.map((mc) => (
                  <div
                    key={mc.case_id}
                    className="px-2.5 py-1.5 rounded-lg bg-[#f6f5f0] border border-[#dadcd2] flex items-center justify-between text-[12px]"
                  >
                    <span className="font-mono font-semibold text-[#141812]">
                      {mc.case_uid} ({mc.case_type})
                    </span>
                    <Badge
                      variant={mc.status === 'VERIFIED_MATCH' ? 'verified' : 'pending'}
                      size="sm"
                    >
                      {mc.status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: PROFILE ONBOARDING, SKILLS & CREDENTIALS */}
      {activeTab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left 7 cols: Compact 2/3-col Onboarding Form */}
          <form
            onSubmit={handleSaveProfile}
            className="lg:col-span-7 bg-white border border-[#dadcd2] rounded-xl p-4 space-y-3 shadow-card"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[16px] font-semibold text-[#141812]">
                Responder Profile &amp; Availability
              </h2>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick location presets">
                {[
                  { c: 'Kullu', s: 'Himachal Pradesh', m: 'FIELD' as const },
                  { c: 'Mandi', s: 'Himachal Pradesh', m: 'FIELD' as const },
                  { c: 'Jaipur', s: 'Rajasthan', m: 'CITY_REMOTE' as const },
                ].map((loc) => (
                  <button
                    key={loc.c}
                    type="button"
                    onClick={() => {
                      isProfileDirtyRef.current = true;
                      setCity(loc.c);
                      setStateName(loc.s);
                      setMode(loc.m);
                    }}
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                      city.toLowerCase() === loc.c.toLowerCase()
                        ? 'bg-[#ebf1e3] border-[#1d3310] text-[#1d3310]'
                        : 'bg-[#f6f5f0] border-[#dadcd2] text-[#363c34] hover:border-[#bfc3b6]'
                    }`}
                  >
                    {loc.c}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <Input
                label="Full Name"
                value={fullName}
                onChange={(e) => {
                  isProfileDirtyRef.current = true;
                  setFullName(e.target.value);
                }}
                placeholder="e.g., Rohan Mehra…"
                required
              />
              <Input
                label="City"
                value={city}
                onChange={(e) => {
                  isProfileDirtyRef.current = true;
                  setCity(e.target.value);
                }}
                placeholder="Kullu"
                required
              />
              <Input
                label="State"
                value={stateName}
                onChange={(e) => {
                  isProfileDirtyRef.current = true;
                  setStateName(e.target.value);
                }}
                placeholder="Himachal Pradesh"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <Input
                label="Phone"
                type="tel"
                value={phone}
                onChange={(e) => {
                  isProfileDirtyRef.current = true;
                  setPhone(e.target.value);
                }}
                placeholder="+91 98…"
              />
              <Input
                label="Languages"
                value={languagesText}
                onChange={(e) => {
                  isProfileDirtyRef.current = true;
                  setLanguagesText(e.target.value);
                }}
                placeholder="Hindi, English"
              />
              <div className="space-y-1">
                <label htmlFor="vol-mode" className="block type-label text-[#363c34]">
                  Mode
                </label>
                <select
                  id="vol-mode"
                  value={mode}
                  onChange={(e) => {
                    isProfileDirtyRef.current = true;
                    setMode(e.target.value as VolunteerParticipationMode);
                  }}
                  className="w-full text-[13px] bg-white text-[#141812]"
                >
                  <option value="FIELD">Field (On-Site)</option>
                  <option value="CITY_REMOTE">City Remote</option>
                  <option value="BOTH">Both Tracks</option>
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="vol-affil" className="block type-label text-[#363c34]">
                  Affiliation
                </label>
                <select
                  id="vol-affil"
                  value={affiliationType}
                  onChange={(e) => {
                    isProfileDirtyRef.current = true;
                    const nextAffil = e.target.value as VolunteerAffiliationType;
                    setAffiliationType(nextAffil);
                    if (nextAffil === 'NGO_AFFILIATED' && !existingVp) {
                      setConsentOrgInfo(true);
                    }
                  }}
                  className="w-full text-[13px] bg-white text-[#141812]"
                >
                  <option value="INDEPENDENT">Independent</option>
                  <option value="NGO_AFFILIATED">NGO Affiliated</option>
                </select>
              </div>
            </div>

            {affiliationType === 'NGO_AFFILIATED' && (
              <div className="space-y-1">
                <label htmlFor="vol-org" className="block type-label text-[#363c34]">
                  Affiliated Relief Organization
                </label>
                <select
                  id="vol-org"
                  value={affiliatedOrgId}
                  onChange={(e) => {
                    isProfileDirtyRef.current = true;
                    setAffiliatedOrgId(e.target.value);
                  }}
                  className="w-full text-[13px] bg-white text-[#141812]"
                >
                  {organizations.map((org) => (
                    <option key={org.id} value={org.id}>
                      {org.name} ({org.verification_status})
                    </option>
                  ))}
                </select>
                {!consentOrgInfo && (
                  <p className="text-[11px] text-[#8f4f00]">
                    Enable NGO sharing consent below so the selected organization receives your affiliation request.
                  </p>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <div className="space-y-1">
                <label htmlFor="vol-avail" className="block type-label text-[#363c34]">
                  Availability
                </label>
                <select
                  id="vol-avail"
                  value={availabilityStatus}
                  onChange={(e) => {
                    isProfileDirtyRef.current = true;
                    setAvailabilityStatus(e.target.value as VolunteerAvailabilityStatus);
                  }}
                  className="w-full text-[13px] bg-white text-[#141812]"
                >
                  <option value="IMMEDIATE">Immediate</option>
                  <option value="WEEKDAYS">Weekdays</option>
                  <option value="WEEKENDS">Weekends</option>
                  <option value="ON_CALL">On Call</option>
                  <option value="UNAVAILABLE">Unavailable</option>
                </select>
              </div>
              <Input
                label="Hrs / Week"
                type="number"
                value={hoursPerWeek}
                onChange={(e) => {
                  isProfileDirtyRef.current = true;
                  setHoursPerWeek(e.target.value);
                }}
              />
              <Input
                label="Emergency Contact"
                value={emergencyName}
                onChange={(e) => {
                  isProfileDirtyRef.current = true;
                  setEmergencyName(e.target.value);
                }}
                placeholder="Next of kin"
              />
              <Input
                label="Emergency Phone"
                type="tel"
                value={emergencyPhone}
                onChange={(e) => {
                  isProfileDirtyRef.current = true;
                  setEmergencyPhone(e.target.value);
                }}
                placeholder="+91 98…"
              />
            </div>

            <Input
              label="Relief Experience"
              value={experienceSummary}
              onChange={(e) => {
                isProfileDirtyRef.current = true;
                setExperienceSummary(e.target.value);
              }}
              placeholder="Camp logistics, bilingual intake…"
            />

            <div className="space-y-1.5 p-3 rounded-lg bg-[#f6f5f0] border border-[#dadcd2] text-[12px] text-[#363c34]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={adultConfirmed}
                  onChange={(e) => {
                    isProfileDirtyRef.current = true;
                    setAdultConfirmed(e.target.checked);
                  }}
                  className="rounded border-[#bfc3b6] accent-[#1d3310]"
                />
                <span>I confirm responder age is 18+ (minor protection policy enabled).</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentLocation}
                  onChange={(e) => {
                    isProfileDirtyRef.current = true;
                    setConsentLocation(e.target.checked);
                  }}
                  className="rounded border-[#bfc3b6] accent-[#1d3310]"
                />
                <span>One-time check-in geo verification (no continuous GPS tracking).</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentOrgInfo}
                  onChange={(e) => {
                    isProfileDirtyRef.current = true;
                    setConsentOrgInfo(e.target.checked);
                  }}
                  className="rounded border-[#bfc3b6] accent-[#1d3310]"
                />
                <span>Share contact &amp; skills with assigned affiliated NGO.</span>
              </label>
            </div>

            <div className="flex justify-end">
              {profile ? (
                <Button
                  type="submit"
                  variant="brand"
                  size="sm"
                  leftIcon={<Users className="w-3.5 h-3.5" />}
                >
                  {existingVp ? 'Update Responder Profile' : 'Submit Volunteer Onboarding'}
                </Button>
              ) : (
                <Link to="/login">
                  <Button type="button" variant="brand" size="sm">
                    Sign In as Volunteer to Save
                  </Button>
                </Link>
              )}
            </div>
          </form>

          {/* Right 5 cols: Verified & Pending Skills + Credential Submission */}
          <div className="lg:col-span-5 bg-white border border-[#dadcd2] rounded-xl p-4 space-y-3 shadow-card">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[16px] font-semibold text-[#141812] flex items-center gap-1.5">
                <Award className="w-4 h-4 text-[#1d3310]" aria-hidden="true" />
                <span>Skills &amp; Credentials</span>
              </h2>
              <span className="text-[11px] text-[#586056]">Independent audit required</span>
            </div>

            {!profile ? (
              <div className="p-3 rounded-lg bg-[#f6f5f0] border border-[#dadcd2] text-[13px] text-[#586056]">
                Sign in as a volunteer to declare skills and upload supporting credentials.
              </div>
            ) : (
              <>
                {initialBundle.skills.length === 0 && initialBundle.credentials.length === 0 ? (
                  <div className="p-3 rounded-lg bg-[#f6f5f0] border border-[#dadcd2] text-[12px] text-[#586056]">
                    No skills or certificates added yet.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {initialBundle.skills.map((s) => (
                      <div
                        key={s.id}
                        className="px-3 py-2 rounded-lg bg-[#f6f5f0] border border-[#dadcd2] flex items-center justify-between gap-2 text-[12px]"
                      >
                        <div>
                          <span className="font-semibold text-[#141812]">{s.skill_name}</span>
                          <span className="text-[#586056] ml-1.5">({s.category})</span>
                        </div>
                        {s.is_hazardous_skill && (
                          <Badge variant="pending" size="sm">
                            Strict Gate
                          </Badge>
                        )}
                      </div>
                    ))}
                    {initialBundle.credentials.map((c) => (
                      <div
                        key={c.id}
                        className="px-3 py-2 rounded-lg bg-white border border-[#dadcd2] flex items-center justify-between gap-2 text-[12px]"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-[#141812] block truncate">
                            {c.credential_title}
                          </span>
                          <span className="text-[11px] text-[#586056]">{c.issuer_name}</span>
                        </div>
                        <Badge
                          variant={
                            c.status === 'VERIFIED'
                              ? 'verified'
                              : c.status === 'REJECTED'
                              ? 'critical'
                              : 'pending'
                          }
                          size="sm"
                        >
                          {c.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}

                <form onSubmit={handleAddSkill} className="pt-2.5 border-t border-[#e6e7df] space-y-2">
                  <div className="text-[12px] font-semibold text-[#141812]">Declare Skill</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Input
                      label="Skill"
                      value={skillName}
                      onChange={(e) => setSkillName(e.target.value)}
                      placeholder="Trauma First Aid"
                      required
                    />
                    <div className="space-y-1">
                      <label htmlFor="skill-cat" className="block type-label text-[#363c34]">
                        Category
                      </label>
                      <select
                        id="skill-cat"
                        value={skillCategory}
                        onChange={(e) =>
                          setSkillCategory(e.target.value as VolunteerSkillCategory)
                        }
                        className="w-full text-[13px] bg-white text-[#141812]"
                      >
                        <option value="LOGISTICS">Logistics</option>
                        <option value="MEDICAL">Medical (Hazardous)</option>
                        <option value="RESCUE">Rescue (Hazardous)</option>
                        <option value="FAMILY_DESK">Family Desk</option>
                        <option value="SHELTER">Shelter Mgmt</option>
                        <option value="COMMUNICATION">Regional Comms</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 items-end">
                    <Input
                      label="Years"
                      type="number"
                      value={skillYears}
                      onChange={(e) => setSkillYears(e.target.value)}
                    />
                    <Button
                      type="submit"
                      variant="secondary"
                      size="sm"
                      leftIcon={<PlusCircle className="w-3.5 h-3.5" />}
                    >
                      Add Skill
                    </Button>
                  </div>
                </form>

                <form
                  onSubmit={handleSubmitCredential}
                  className="pt-2.5 border-t border-[#e6e7df] space-y-2"
                >
                  <div className="text-[12px] font-semibold text-[#141812]">
                    Submit Credential Evidence
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Input
                      label="Title"
                      value={credTitle}
                      onChange={(e) => setCredTitle(e.target.value)}
                      placeholder="Red Cross First Aid"
                      required
                    />
                    <Input
                      label="Issuer"
                      value={credIssuer}
                      onChange={(e) => setCredIssuer(e.target.value)}
                      placeholder="Indian Red Cross"
                      required
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <Input
                      label="Cert ID"
                      value={credCertNum}
                      onChange={(e) => setCredCertNum(e.target.value)}
                      placeholder="Optional"
                    />
                    <Input
                      label="Evidence"
                      value={credEvidence}
                      onChange={(e) => setCredEvidence(e.target.value)}
                      placeholder="cert.pdf"
                    />
                    <Input
                      label="Expiry"
                      type="date"
                      value={credExpiry}
                      onChange={(e) => setCredExpiry(e.target.value)}
                    />
                  </div>
                  <Button type="submit" variant="brand" size="sm" className="w-full">
                    Submit Credential for Audit
                  </Button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
