import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ShieldCheck,
  Activity,
  Users,
  Building2,
  FileText,
  Lock,
  ArrowRight,
  Search,
  MapPin,
  RotateCcw,
  ScanFace,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { hasPermission } from '../lib/permissions.ts';
import { getLocalCases } from '../services/caseService.ts';
import { CommandDualReviewSection } from '../components/command/CommandDualReviewSection.tsx';
import { listDisasters } from '../services/disasterService.ts';
import {
  listOrganizationsForActor,
  listReliefRequirements,
  listPhase2AuditLogs,
} from '../services/orgService.ts';
import { listVolunteersForReview } from '../services/volunteerService.ts';
import { listIntegrationEventsForActor } from '../services/coordinationService.ts';
import {
  apiFetchAuthUsers,
  apiReviewVolunteerCredential,
  apiVerifyAuthUser,
  apiVerifyOrganization,
  apiVerifyVolunteerProfile,
  fetchCommandCenterSummary,
  getHydratedCommandSummary,
  type AuthUserSummary,
  type CommandCenterSummary,
} from '../services/backendSync.ts';
import { subscribeStoreUpdates } from '../lib/storeEvents.ts';
import type {
  OrgVerificationStatus,
  VerificationStatus,
  VolunteerVerificationStatus,
  CredentialVerificationStatus,
} from '../types/index.ts';
import { Badge } from '../components/ui/Badge.tsx';
import { Button } from '../components/ui/Button.tsx';

type CommandTab = 'queues' | 'review' | 'sectors' | 'audit';

const SECTOR_CITIES = ['Kullu', 'Mandi', 'Shimla', 'Jaipur'] as const;

export const CommandCenterPage: React.FC = () => {
  const { profile, switchDemoRole } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tick, setTick] = useState(0);
  const [disasterFilter, setDisasterFilter] = useState('ALL');
  const [orgFilter, setOrgFilter] = useState('ALL');
  const [cityFilter, setCityFilter] = useState('');
  const [actionFeedback, setActionFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [remoteSummary, setRemoteSummary] = useState<CommandCenterSummary | null>(null);
  const [registeredUsers, setRegisteredUsers] = useState<AuthUserSummary[]>([]);

  const rawTab = searchParams.get('tab');
  const activeTab: CommandTab =
    rawTab === 'review' || rawTab === 'sectors' || rawTab === 'audit' ? rawTab : 'queues';

  const setActiveTab = (tab: CommandTab) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    setSearchParams(next, { replace: true });
  };

  useEffect(() => subscribeStoreUpdates(() => setTick((t) => t + 1)), []);

  const isAdmin = profile?.role === 'ADMIN';
  const canReview = hasPermission(profile?.role, 'REVIEW_MATCH');
  const canDossier = hasPermission(profile?.role, 'VIEW_FORENSIC_DOSSIER');

  const {
    stats,
    allCases,
    disasters,
    orgs,
    requirements,
    auditLogs,
    volunteerQueue,
    integrationEvents,
    summary,
  } = useMemo(() => {
    void tick;
    const all = getLocalCases();
    const missing = all.filter((c) => c.case.case_type === 'MISSING').length;
    const found = all.filter((c) => c.case.case_type === 'FOUND').length;
    const pendingReview = all.filter(
      (c) => c.case.status === 'POSSIBLE_MATCH' || c.case.status === 'UNDER_REVIEW'
    ).length;
    const verified = all.filter((c) => c.case.status === 'VERIFIED_MATCH').length;
    const minors = all.filter(
      (c) =>
        (c.attributes.age !== null && c.attributes.age < 18) ||
        (c.attributes.approximate_age !== null && c.attributes.approximate_age < 18)
    ).length;

    let intEvents: ReturnType<typeof listIntegrationEventsForActor> = [];
    if (profile && profile.verification_status === 'APPROVED') {
      try {
        intEvents = listIntegrationEventsForActor(profile);
      } catch {
        intEvents = [];
      }
    }

    const cmdSummary = getHydratedCommandSummary({
      disasterId: disasterFilter,
      organizationId: orgFilter,
      city: cityFilter,
    });

    return {
      stats: { total: all.length, missing, found, pendingReview, verified, minors },
      allCases: all,
      disasters: listDisasters(),
      orgs: listOrganizationsForActor(profile),
      requirements: listReliefRequirements(),
      auditLogs: isAdmin ? listPhase2AuditLogs(profile) : [],
      volunteerQueue: isAdmin ? listVolunteersForReview(profile) : [],
      integrationEvents: intEvents,
      summary: remoteSummary ?? cmdSummary,
    };
  }, [profile, isAdmin, tick, disasterFilter, orgFilter, cityFilter, remoteSummary]);

  useEffect(() => {
    let active = true;
    fetchCommandCenterSummary({
      disasterId: disasterFilter,
      organizationId: orgFilter,
      city: cityFilter,
    })
      .then((res) => {
        if (active) setRemoteSummary(res);
      })
      .catch(() => {
        if (active) setRemoteSummary(null);
      });
    return () => {
      active = false;
    };
  }, [disasterFilter, orgFilter, cityFilter, tick]);

  useEffect(() => {
    let active = true;
    if (!isAdmin) {
      return () => {
        active = false;
      };
    }
    apiFetchAuthUsers(profile)
      .then((list) => {
        if (active) setRegisteredUsers(list.filter((u) => !u.id.startsWith('demo-')));
      })
      .catch(() => {
        if (active) setRegisteredUsers([]);
      });
    return () => {
      active = false;
    };
  }, [isAdmin, profile, tick]);

  const handleVerifyUserAccount = async (userId: string, nextStatus: VerificationStatus) => {
    setActionFeedback(null);
    try {
      const updated = await apiVerifyAuthUser(
        profile,
        userId,
        nextStatus,
        `Command Center account decision: ${nextStatus}`
      );
      setActionFeedback({
        type: 'ok',
        text: `Account "${updated.full_name}" (${updated.role}) set to ${updated.verification_status}.`,
      });
      setTick((t) => t + 1);
    } catch (err) {
      setActionFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Account update blocked.',
      });
    }
  };

  const handleVerifyVolunteer = async (vpId: string, status: VolunteerVerificationStatus) => {
    setActionFeedback(null);
    try {
      const upd = await apiVerifyVolunteerProfile(
        profile,
        vpId,
        status,
        `Command verification decision: ${status}`
      );
      setActionFeedback({
        type: 'ok',
        text: `Volunteer "${upd.full_name}" set to ${upd.verification_status}.`,
      });
      setTick((t) => t + 1);
    } catch (err) {
      setActionFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Volunteer verification blocked.',
      });
    }
  };

  const handleReviewCred = async (credId: string, status: CredentialVerificationStatus) => {
    setActionFeedback(null);
    try {
      const upd = await apiReviewVolunteerCredential(
        profile,
        credId,
        status,
        `Command review: ${status}`
      );
      setActionFeedback({
        type: 'ok',
        text: `Credential "${upd.credential_title}" set to ${upd.status}.`,
      });
      setTick((t) => t + 1);
    } catch (err) {
      setActionFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Credential review blocked.',
      });
    }
  };

  const handleVerifyOrg = async (orgId: string, nextStatus: OrgVerificationStatus) => {
    setActionFeedback(null);
    try {
      const updated = await apiVerifyOrganization(
        profile,
        orgId,
        nextStatus,
        `Command Center decision: ${nextStatus}`
      );
      setActionFeedback({
        type: 'ok',
        text: `Organization "${updated.name}" updated to ${updated.verification_status}.`,
      });
      setTick((t) => t + 1);
    } catch (err) {
      setActionFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Verification update blocked.',
      });
    }
  };

  const pendingOrgsCount = orgs.filter((o) => o.verification_status !== 'VERIFIED').length;
  const pendingVolCount = volunteerQueue.filter(
    ({ profile: vp, credentials }) =>
      vp.verification_status !== 'VERIFIED' || credentials.some((c) => c.status !== 'VERIFIED')
  ).length;
  const visibleRegisteredUsers = isAdmin ? registeredUsers : [];
  const pendingAccountSignups = visibleRegisteredUsers.filter((u) => u.verification_status === 'PENDING');
  const totalApprovalQueue = pendingOrgsCount + pendingVolCount + pendingAccountSignups.length;
  const hasFilters = disasterFilter !== 'ALL' || orgFilter !== 'ALL' || cityFilter !== '';

  return (
    <div className="space-y-4 pb-10 font-body suraksha-enter">
      {/* Compact Operational Command Header + Inline Filter Toolbar */}
      <section className="bg-white border border-[#dadcd2] rounded-xl p-4 sm:p-5 shadow-card space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="brand" size="sm">Command Center</Badge>
              <Badge variant="verified" size="sm">
                <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                Role-Quarantined
              </Badge>
            </div>
            <h1 className="text-[22px] sm:text-[25px] font-semibold tracking-[-0.02em] leading-tight text-[#141812]">
              Humanitarian Command &amp; Verification
            </h1>
            <p className="text-[13px] text-[#586056]">
              The matching algorithm ranks pairs of missing and found reports. Open Match Reports to compare evidence, then approve or reject the connection through human review. Approve NGOs and volunteer credentials here.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              variant="brand"
              size="sm"
              onClick={() => setActiveTab('review')}
              leftIcon={<ScanFace className="w-3.5 h-3.5" />}
            >
              Dual Review: Family vs NGO &amp; Face ({stats.pendingReview})
            </Button>
            {canReview && (
              <Link to="/review">
                <Button variant="secondary" size="sm" leftIcon={<ShieldCheck className="w-3.5 h-3.5" />}>
                  Full Review Queue
                </Button>
              </Link>
            )}
            {canDossier && (
              <Link to="/dossier">
                <Button variant="secondary" size="sm" leftIcon={<FileText className="w-3.5 h-3.5" />}>
                  Dossiers
                </Button>
              </Link>
            )}
            <Link to="/cases">
              <Button variant="secondary" size="sm" leftIcon={<Search className="w-3.5 h-3.5" />}>
                Cases ({stats.total})
              </Button>
            </Link>
          </div>
        </div>

        {/* Inline Sector, Disaster & Organization Scope Bar */}
        <div className="pt-2.5 border-t border-[#e6e7df] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Sector city filter">
            <button
              type="button"
              onClick={() => setCityFilter('')}
              className={`px-2.5 py-1 rounded-full text-[12px] font-medium transition-colors cursor-pointer ${
                cityFilter === ''
                  ? 'bg-[#1d3310] text-white'
                  : 'bg-[#f6f5f0] border border-[#dadcd2] text-[#363c34] hover:border-[#1d3310]'
              }`}
            >
              All Sectors
            </button>
            {SECTOR_CITIES.map((city) => {
              const active = cityFilter.toLowerCase() === city.toLowerCase();
              return (
                <button
                  key={city}
                  type="button"
                  onClick={() => setCityFilter(active ? '' : city)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[12px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1d3310] text-white'
                      : 'bg-[#f6f5f0] border border-[#dadcd2] text-[#363c34] hover:border-[#1d3310]'
                  }`}
                >
                  <MapPin className="w-3 h-3" aria-hidden="true" />
                  <span>{city}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter Command Center by disaster"
              value={disasterFilter}
              onChange={(e) => setDisasterFilter(e.target.value)}
              className="text-[12px] bg-[#f6f5f0] text-[#141812] !min-h-[34px] !py-1 !px-2.5"
            >
              <option value="ALL">All Disasters</option>
              {disasters.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter Command Center by organization"
              value={orgFilter}
              onChange={(e) => setOrgFilter(e.target.value)}
              className="text-[12px] bg-[#f6f5f0] text-[#141812] !min-h-[34px] !py-1 !px-2.5"
            >
              <option value="ALL">All NGOs</option>
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
            {hasFilters && (
              <Button
                variant="ghost"
                size="sm"
                className="!min-h-[34px] !px-2.5 text-[12px]"
                onClick={() => {
                  setDisasterFilter('ALL');
                  setOrgFilter('ALL');
                  setCityFilter('');
                }}
                leftIcon={<RotateCcw className="w-3 h-3" />}
              >
                Reset
              </Button>
            )}
          </div>
        </div>
      </section>

      {actionFeedback && (
        <div
          role="status"
          aria-live="polite"
          className={`px-3.5 py-2.5 rounded-xl border text-[13px] font-medium ${
            actionFeedback.type === 'ok'
              ? 'bg-[#eaf5ec] border-[#b6d9be] text-[#175424]'
              : 'bg-[#fdf0f0] border-[#e8bcbc] text-[#a32020]'
          }`}
        >
          {actionFeedback.text}
        </div>
      )}

      {/* Single Compact 6-Metric Command Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {[
          {
            label: 'Active Disasters',
            val: `${summary.activeDisastersCount}/${summary.totalDisastersCount}`,
            sub: `${summary.affectedLocationsCount} field sites`,
            tone: 'text-[#141812]',
          },
          {
            label: 'Missing / Found',
            val: `${summary.missingCasesCount} / ${summary.foundCasesCount}`,
            sub: `${summary.pendingCaseReviewsCount} pending review`,
            tone: 'text-[#141812]',
          },
          {
            label: 'Minor Guards',
            val: String(stats.minors),
            sub: 'custody locked',
            tone: stats.minors > 0 ? 'text-[#a32020]' : 'text-[#141812]',
          },
          {
            label: 'Responders',
            val: `${summary.verifiedVolunteersCount}/${summary.registeredVolunteersCount}`,
            sub: 'cleared / total',
            tone: 'text-[#141812]',
          },
          {
            label: 'Verified NGOs',
            val: `${summary.verifiedOrganizationsCount}/${summary.activeOrganizationsCount}`,
            sub: 'approved partners',
            tone: 'text-[#1d3310]',
          },
          {
            label: 'Approved Impact',
            val: `${summary.verifiedServiceHours}h · ${summary.confirmedDeliveredUnits}u`,
            sub: `${summary.fulfilledRequirementsCount}/${summary.openRequirementsCount + summary.fulfilledRequirementsCount} reqs met`,
            tone: 'text-[#175424]',
          },
        ].map((c) => (
          <div
            key={c.label}
            className="bg-white border border-[#dadcd2] rounded-xl px-3.5 py-2.5 shadow-card"
          >
            <div className="text-[11px] font-medium text-[#586056]">{c.label}</div>
            <div className={`text-[18px] font-semibold tabular-nums mt-0.5 leading-tight ${c.tone}`}>
              {c.val}
            </div>
            <div className="text-[11px] text-[#586056] truncate mt-0.5">{c.sub}</div>
          </div>
        ))}
      </div>

      {/* URL-Synced Workspace Tabs */}
      <nav
        aria-label="Command center workspace sections"
        className="bg-white border border-[#dadcd2] rounded-xl p-1.5 shadow-card flex flex-wrap sm:grid sm:grid-cols-4 gap-1.5"
      >
        <button
          type="button"
          onClick={() => setActiveTab('queues')}
          className={`flex-1 sm:flex-none whitespace-nowrap flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
            activeTab === 'queues'
              ? 'bg-[#1d3310] text-white'
              : 'text-[#363c34] hover:bg-[#f0efe8]'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Approvals</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[11px] tabular-nums ${
              activeTab === 'queues' ? 'bg-white/20 text-white' : 'bg-[#f0efe8] text-[#141812]'
            }`}
          >
            {totalApprovalQueue}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('review')}
          className={`flex-1 sm:flex-none whitespace-nowrap flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
            activeTab === 'review'
              ? 'bg-[#1d3310] text-white'
              : 'text-[#363c34] hover:bg-[#f0efe8]'
          }`}
        >
          <ScanFace className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Dual Review</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[11px] tabular-nums ${
              activeTab === 'review' ? 'bg-white/20 text-white' : 'bg-[#f0efe8] text-[#141812]'
            }`}
          >
            {stats.pendingReview}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('sectors')}
          className={`flex-1 sm:flex-none whitespace-nowrap flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
            activeTab === 'sectors'
              ? 'bg-[#1d3310] text-white'
              : 'text-[#363c34] hover:bg-[#f0efe8]'
          }`}
        >
          <Activity className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Cases &amp; Sectors</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[11px] tabular-nums ${
              activeTab === 'sectors' ? 'bg-white/20 text-white' : 'bg-[#f0efe8] text-[#141812]'
            }`}
          >
            {disasters.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('audit')}
          className={`flex-1 sm:flex-none whitespace-nowrap flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
            activeTab === 'audit'
              ? 'bg-[#1d3310] text-white'
              : 'text-[#363c34] hover:bg-[#f0efe8]'
          }`}
        >
          <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Audit &amp; Logs</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[11px] tabular-nums ${
              activeTab === 'audit' ? 'bg-white/20 text-white' : 'bg-[#f0efe8] text-[#141812]'
            }`}
          >
            {auditLogs.length + integrationEvents.length}
          </span>
        </button>
      </nav>

      {/* TAB 1: ORGANIZATION & VOLUNTEER VERIFICATION QUEUES */}
      {activeTab === 'queues' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Organization Directory (5 cols) */}
          <div className="lg:col-span-5 space-y-4">
            {isAdmin && visibleRegisteredUsers.length > 0 && (
              <div className="bg-white border border-[#dadcd2] rounded-xl p-4 space-y-3 shadow-card">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-[16px] font-semibold text-[#141812] truncate">
                      Account Registrations ({visibleRegisteredUsers.length})
                    </h2>
                    <p className="text-[12px] text-[#586056]">
                      Approve or reject newly registered NGO, Volunteer, and Hospital accounts.
                    </p>
                  </div>
                  <Badge variant={pendingAccountSignups.length > 0 ? 'pending' : 'verified'} size="sm">
                    {pendingAccountSignups.length} pending
                  </Badge>
                </div>

                <div className="divide-y divide-[#e6e7df] border border-[#dadcd2] rounded-xl overflow-hidden">
                  {visibleRegisteredUsers.map((u) => (
                    <div
                      key={u.id}
                      className="p-3 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[13px] font-semibold text-[#141812] truncate">
                            {u.full_name}
                          </span>
                          <Badge variant="outline" size="sm">{u.role}</Badge>
                        </div>
                        <div className="text-[11px] text-[#586056] truncate">
                          {u.email || u.id}
                          {u.organization_name ? ` · ${u.organization_name}` : ''}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <Badge
                          variant={
                            u.verification_status === 'APPROVED'
                              ? 'verified'
                              : u.verification_status === 'REJECTED' || u.verification_status === 'SUSPENDED'
                              ? 'critical'
                              : 'pending'
                          }
                          size="sm"
                        >
                          {u.verification_status}
                        </Badge>
                        {u.verification_status !== 'APPROVED' && (
                          <Button
                            variant="brand"
                            size="sm"
                            className="!min-h-[30px] !px-2 text-[11px]"
                            onClick={() => handleVerifyUserAccount(u.id, 'APPROVED')}
                          >
                            Approve
                          </Button>
                        )}
                        {u.verification_status === 'PENDING' && (
                          <Button
                            variant="secondary"
                            size="sm"
                            className="!min-h-[30px] !px-2 text-[11px]"
                            onClick={() => handleVerifyUserAccount(u.id, 'REJECTED')}
                          >
                            Reject
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="bg-white border border-[#dadcd2] rounded-xl p-4 space-y-3 shadow-card">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-[16px] font-semibold text-[#141812] flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-[#1d3310] shrink-0" aria-hidden="true" />
                  <span className="truncate">NGO Directory ({orgs.length})</span>
                </h2>
                <p className="text-[12px] text-[#586056]">
                  Verified NGOs can open shifts &amp; claim needs. Self-verification blocked.
                </p>
              </div>
              <Badge variant={isAdmin ? 'verified' : 'shade'} size="sm">
                {isAdmin ? 'Admin' : 'Read-Only'}
              </Badge>
            </div>

            <div className="divide-y divide-[#e6e7df] border border-[#dadcd2] rounded-xl overflow-hidden">
              {orgs.map((o) => (
                <div
                  key={o.id}
                  className="p-3 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[14px] font-semibold text-[#141812] truncate">
                        {o.name}
                      </span>
                      <span className="font-mono text-[11px] bg-[#f6f5f0] px-1.5 py-0.5 rounded border border-[#dadcd2]">
                        {o.registration_number}
                      </span>
                    </div>
                    <div className="text-[12px] text-[#586056]">
                      {o.city}, {o.state}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <Badge
                      variant={
                        o.verification_status === 'VERIFIED'
                          ? 'verified'
                          : o.verification_status === 'SUSPENDED' || o.verification_status === 'REJECTED'
                          ? 'critical'
                          : 'pending'
                      }
                      size="sm"
                    >
                      {o.verification_status}
                    </Badge>
                    {isAdmin && (
                      <>
                        {o.verification_status !== 'VERIFIED' ? (
                          <Button
                            variant="brand"
                            size="sm"
                            className="!min-h-[32px] !px-2.5 text-[12px]"
                            onClick={() => handleVerifyOrg(o.id, 'VERIFIED')}
                          >
                            Verify
                          </Button>
                        ) : (
                          <Button
                            variant="secondary"
                            size="sm"
                            className="!min-h-[32px] !px-2.5 text-[12px]"
                            onClick={() => handleVerifyOrg(o.id, 'SUSPENDED')}
                          >
                            Suspend
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
            </div>
          </div>

          {/* Volunteer & Credential Queue (7 cols) */}
          <div className="lg:col-span-7 bg-white border border-[#dadcd2] rounded-xl p-4 space-y-3 shadow-card">
            <div>
              <h2 className="text-[16px] font-semibold text-[#141812] flex items-center gap-1.5">
                <Users className="w-4 h-4 text-[#1d3310] shrink-0" aria-hidden="true" />
                <span>Volunteer &amp; Credential Queue ({volunteerQueue.length})</span>
              </h2>
              <p className="text-[12px] text-[#586056]">
                Approve responder identities and skill evidence before qualified medical or rescue deployment.
              </p>
            </div>

            {!isAdmin ? (
              <div className="p-4 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] text-[13px] text-[#586056]">
                Responder credential review and PII profile verification require an active{' '}
                <strong className="text-[#141812]">ADMIN</strong> role.
              </div>
            ) : (
              <div className="divide-y divide-[#e6e7df] border border-[#dadcd2] rounded-xl overflow-hidden">
                {volunteerQueue.map(({ profile: vp, credentials }) => (
                  <div key={vp.id} className="p-3 bg-white space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[14px] font-semibold text-[#141812] truncate">
                          {vp.full_name}
                        </div>
                        <div className="text-[12px] text-[#586056]">
                          {vp.city}, {vp.state} · {vp.participation_mode} · {vp.affiliation_type}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <Badge
                          variant={
                            vp.verification_status === 'VERIFIED'
                              ? 'verified'
                              : vp.verification_status === 'SUSPENDED'
                              ? 'critical'
                              : 'pending'
                          }
                          size="sm"
                        >
                          {vp.verification_status}
                        </Badge>
                        {vp.verification_status !== 'VERIFIED' ? (
                          <Button
                            variant="brand"
                            size="sm"
                            className="!min-h-[32px] !px-2.5 text-[12px]"
                            onClick={() => handleVerifyVolunteer(vp.id, 'VERIFIED')}
                          >
                            Verify Responder
                          </Button>
                        ) : (
                          <Button
                            variant="secondary"
                            size="sm"
                            className="!min-h-[32px] !px-2.5 text-[12px]"
                            onClick={() => handleVerifyVolunteer(vp.id, 'SUSPENDED')}
                          >
                            Suspend
                          </Button>
                        )}
                      </div>
                    </div>

                    {credentials.length > 0 && (
                      <div className="space-y-1.5 pl-2.5 border-l-2 border-[#b8cca3]">
                        {credentials.map((cred) => (
                          <div
                            key={cred.id}
                            className="flex flex-wrap items-center justify-between gap-2 text-[12px]"
                          >
                            <span className="text-[#363c34] min-w-0 truncate">
                              {cred.credential_title} ({cred.issuer_name})
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <Badge variant={cred.status === 'VERIFIED' ? 'verified' : 'pending'} size="sm">
                                {cred.status}
                              </Badge>
                              {cred.status !== 'VERIFIED' && (
                                <Button
                                  variant="brand"
                                  size="sm"
                                  className="!min-h-[28px] !px-2 text-[11px]"
                                  onClick={() => handleReviewCred(cred.id, 'VERIFIED')}
                                >
                                  Verify Cred
                                </Button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: DUAL REVIEW (FAMILY VS NGO REPORTS & FACE RECOGNITION) */}
      {activeTab === 'review' && (
        <CommandDualReviewSection
          profile={profile}
          cases={allCases}
          canDecide={canReview}
          onDecisionCompleted={(message) => {
            setActionFeedback({ type: 'ok', text: message });
            setTick((t) => t + 1);
          }}
          onSwitchToAdmin={async () => {
            await switchDemoRole('ADMIN');
            setTick((t) => t + 1);
          }}
        />
      )}

      {/* TAB 3: CASES PIPELINE & ACTIVE SECTORS */}
      {activeTab === 'sectors' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#dadcd2] rounded-xl p-4 shadow-card space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[15px] font-semibold text-[#141812]">
                Family Reunification Case Pipeline
              </h2>
              {canReview && (
                <Link
                  to="/review"
                  className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#1d3310] hover:underline"
                >
                  Open Verification Queue <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {[
                { label: 'Missing Reports', value: String(stats.missing), tone: 'text-[#141812]' },
                { label: 'Found Reports', value: String(stats.found), tone: 'text-[#141812]' },
                { label: 'Pending Audit', value: String(stats.pendingReview), tone: 'text-[#8f4f00]' },
                { label: 'Minor Guards', value: String(stats.minors), tone: 'text-[#a32020]' },
                { label: 'Reunited', value: String(stats.verified), tone: 'text-[#175424]' },
              ].map((kpi) => (
                <div key={kpi.label} className="px-3 py-2.5 rounded-lg bg-[#f6f5f0] border border-[#dadcd2]">
                  <div className="text-[11px] font-medium text-[#586056]">{kpi.label}</div>
                  <div className={`text-[20px] font-semibold mt-0.5 tabular-nums ${kpi.tone}`}>
                    {kpi.value}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white border border-[#dadcd2] rounded-xl p-4 shadow-card space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15px] font-semibold text-[#141812]">
                  Active Disasters ({disasters.length})
                </h2>
                <Link
                  to="/disasters"
                  className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#1d3310] hover:underline"
                >
                  Disasters Hub <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
              <div className="space-y-2">
                {disasters.map((d) => (
                  <div
                    key={d.id}
                    className="p-3 rounded-lg bg-[#f6f5f0] border border-[#dadcd2] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-[#141812] truncate">{d.name}</div>
                      <div className="text-[12px] text-[#586056] truncate">
                        {d.state} · {d.districts.join(', ')}
                      </div>
                    </div>
                    <Badge variant={d.severity === 'HIGH' ? 'critical' : 'pending'} size="sm">
                      {d.severity}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-[#dadcd2] rounded-xl p-4 shadow-card space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15px] font-semibold text-[#141812]">
                  Relief Requirements ({requirements.length})
                </h2>
                <div className="flex items-center gap-3">
                  <Link
                    to="/ngo"
                    className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#1d3310] hover:underline"
                  >
                    NGO Ops <ArrowRight className="w-3 h-3" aria-hidden="true" />
                  </Link>
                  <Link
                    to="/csr"
                    className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#1d3310] hover:underline"
                  >
                    CSR Ledger <ArrowRight className="w-3 h-3" aria-hidden="true" />
                  </Link>
                </div>
              </div>
              <div className="space-y-2">
                {requirements.slice(0, 4).map((req) => (
                  <div
                    key={req.id}
                    className="p-3 rounded-lg bg-[#f6f5f0] border border-[#dadcd2] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-[#141812] truncate">{req.title}</div>
                      <div className="text-[12px] text-[#586056] tabular-nums">
                        {req.fulfilled_quantity} / {req.target_quantity} {req.unit}
                      </div>
                    </div>
                    <Badge variant={req.status === 'FULFILLED' ? 'verified' : 'pending'} size="sm">
                      {req.status}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ADMINISTRATIVE AUDIT LOGS & INTEGRATION PROVENANCE */}
      {activeTab === 'audit' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-[#dadcd2] rounded-xl p-4 space-y-2.5 shadow-card">
              <h2 className="text-[15px] font-semibold text-[#141812]">
                Administrative Audit Trail ({auditLogs.length})
              </h2>
              {!isAdmin ? (
                <p className="text-[13px] text-[#586056]">
                  System audit history is restricted to authorized ADMIN personnel.
                </p>
              ) : auditLogs.length === 0 ? (
                <p className="text-[13px] text-[#586056]">No audit events recorded yet.</p>
              ) : (
                <div className="space-y-1.5 text-[12px]">
                  {auditLogs.slice(0, 8).map((log) => (
                    <div
                      key={log.id}
                      className="px-3 py-2 rounded-lg bg-[#f6f5f0] border border-[#dadcd2] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 truncate">
                        <span className="font-mono font-semibold text-[#1d3310]">{log.action}</span>{' '}
                        <span className="text-[#363c34]">- {log.notes}</span>
                      </div>
                      <span className="text-[11px] text-[#586056] font-mono shrink-0 tabular-nums">
                        {log.created_at.slice(11, 19)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-[#dadcd2] rounded-xl p-4 space-y-2.5 shadow-card">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15px] font-semibold text-[#141812]">
                  Integration Provenance ({integrationEvents.length})
                </h2>
                <Badge variant="brand" size="sm">Non-PII</Badge>
              </div>
              {integrationEvents.length === 0 ? (
                <p className="text-[13px] text-[#586056]">
                  No volunteer-assisted case events recorded under active filter.
                </p>
              ) : (
                <div className="space-y-1.5 text-[12px]">
                  {integrationEvents.slice(0, 8).map((ev) => (
                    <div
                      key={ev.id}
                      className="px-3 py-2 rounded-lg bg-[#f6f5f0] border border-[#dadcd2] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 truncate">
                        <span className="font-mono font-semibold text-[#1d3310]">{ev.event_type}</span>{' '}
                        <span className="font-mono text-[#141812]">({ev.case_uid || ev.case_id})</span>{' '}
                        <span className="text-[#586056]">- {ev.notes}</span>
                      </div>
                      <Badge
                        variant={ev.review_status === 'VERIFIED_MATCH' ? 'verified' : 'pending'}
                        size="sm"
                      >
                        {ev.review_status}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="px-3.5 py-2.5 rounded-xl bg-[#f0efe8] border border-[#dadcd2] flex items-center gap-2.5 text-[12px] text-[#363c34]">
            <Lock className="w-3.5 h-3.5 text-[#1d3310] shrink-0" aria-hidden="true" />
            <span>
              <strong className="text-[#141812] font-semibold">Survivor PII Isolation Active:</strong>{' '}
              Aggregated metrics never expose clinical trauma notes, reviewer internal alerts, or confidential witness contacts outside authorized roles.
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
