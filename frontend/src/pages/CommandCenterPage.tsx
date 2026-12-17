import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  Activity,
  Users,
  Building2,
  FileText,
  Lock,
  ArrowRight,
  Search,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { hasPermission } from '../lib/permissions.ts';
import { getLocalCases } from '../services/caseService.ts';
import { listDisasters } from '../services/disasterService.ts';
import {
  listOrganizationsForActor,
  listReliefRequirements,
  listPhase2AuditLogs,
} from '../services/orgService.ts';
import {
  listVolunteersForReview,
} from '../services/volunteerService.ts';
import { listIntegrationEventsForActor } from '../services/coordinationService.ts';
import {
  apiReviewVolunteerCredential,
  apiVerifyOrganization,
  apiVerifyVolunteerProfile,
  fetchCommandCenterSummary,
  getHydratedCommandSummary,
  type CommandCenterSummary,
} from '../services/backendSync.ts';
import { subscribeStoreUpdates } from '../lib/storeEvents.ts';
import type {
  OrgVerificationStatus,
  VolunteerVerificationStatus,
  CredentialVerificationStatus,
} from '../types/index.ts';
import { Badge } from '../components/ui/Badge.tsx';
import { Button } from '../components/ui/Button.tsx';
import { LiveActivityStrip } from '../components/ecosystem/LiveActivityStrip.tsx';
import { SectorTerrainMap } from '../components/ecosystem/SectorTerrainMap.tsx';

export const CommandCenterPage: React.FC = () => {
  const { profile } = useAuth();
  const [tick, setTick] = useState(0);
  const [disasterFilter, setDisasterFilter] = useState('ALL');
  const [orgFilter, setOrgFilter] = useState('ALL');
  const [cityFilter, setCityFilter] = useState('');
  const [actionFeedback, setActionFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [remoteSummary, setRemoteSummary] = useState<CommandCenterSummary | null>(null);

  useEffect(() => subscribeStoreUpdates(() => setTick((t) => t + 1)), []);

  const isAdmin = profile?.role === 'ADMIN';
  const canReview = hasPermission(profile?.role, 'REVIEW_MATCH');
  const canDossier = hasPermission(profile?.role, 'VIEW_FORENSIC_DOSSIER');

  const { stats, disasters, orgs, requirements, auditLogs, volunteerQueue, integrationEvents, summary } = useMemo(() => {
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

  const handleVerifyVolunteer = async (vpId: string, status: VolunteerVerificationStatus) => {
    setActionFeedback(null);
    try {
      const upd = await apiVerifyVolunteerProfile(profile, vpId, status, `Command verification decision: ${status}`);
      setActionFeedback({ type: 'ok', text: `Volunteer "${upd.full_name}" set to ${upd.verification_status}.` });
      setTick((t) => t + 1);
    } catch (err) {
      setActionFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Volunteer verification blocked.' });
    }
  };

  const handleReviewCred = async (credId: string, status: CredentialVerificationStatus) => {
    setActionFeedback(null);
    try {
      const upd = await apiReviewVolunteerCredential(profile, credId, status, `Command review: ${status}`);
      setActionFeedback({ type: 'ok', text: `Credential "${upd.credential_title}" set to ${upd.status}.` });
      setTick((t) => t + 1);
    } catch (err) {
      setActionFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Credential review blocked.' });
    }
  };

  const handleVerifyOrg = async (orgId: string, nextStatus: OrgVerificationStatus) => {
    setActionFeedback(null);
    try {
      const updated = await apiVerifyOrganization(profile, orgId, nextStatus, `Command Center decision: ${nextStatus}`);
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

  return (
    <div className="space-y-6 pb-12 font-body suraksha-enter">
      {/* Header */}
      <div className="bg-white border border-[#dadcd2] rounded-2xl p-6 sm:p-8 shadow-card flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2.5 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="brand" size="sm">Disaster Command Center</Badge>
            <Badge variant="verified" size="sm">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Role-Quarantined Audit Grid
            </Badge>
          </div>
          <h1 className="type-hero text-[#141812]">
            Unified Humanitarian Command & Verification
          </h1>
          <p className="type-body text-[#586056]">
            Consolidated state oversight across disaster corridors, missing and found survivor reconciliation, NGO verification approvals, volunteer credential clearance, and delivery ledgers.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5 shrink-0">
          {canReview && (
            <Link to="/review">
              <Button variant="brand" size="md" leftIcon={<ShieldCheck className="w-4 h-4" />}>
                Verification Queue
              </Button>
            </Link>
          )}
          {canDossier && (
            <Link to="/dossier">
              <Button variant="secondary" size="md" leftIcon={<FileText className="w-4 h-4" />}>
                Forensic Dossiers
              </Button>
            </Link>
          )}
          <Link to="/cases">
            <Button variant="secondary" size="md" leftIcon={<Search className="w-4 h-4" />}>
              Case Registry
            </Button>
          </Link>
        </div>
      </div>

      {/* Live Telemetry Strip */}
      <LiveActivityStrip refreshKey={tick} highlightMode="COMMAND" />

      {actionFeedback && (
        <div
          role="status"
          className={`p-4 rounded-xl border text-[14px] font-medium ${
            actionFeedback.type === 'ok'
              ? 'bg-[#eaf5ec] border-[#b6d9be] text-[#175424]'
              : 'bg-[#fdf0f0] border-[#e8bcbc] text-[#a32020]'
          }`}
        >
          {actionFeedback.text}
        </div>
      )}

      {/* Terrain Sector Filter + Consolidated Operational Metrics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5">
          <SectorTerrainMap
            selectedCity={cityFilter || 'ALL'}
            onSelectCity={(c) => setCityFilter(c)}
            title="Command Sector Telemetry Filter"
            subtitle="Click a disaster node to scope Command Center metrics below."
          />
        </div>

        <div className="lg:col-span-7 bg-white border border-[#dadcd2] rounded-2xl p-6 space-y-5 shadow-card">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="type-section text-[#141812]">Consolidated Rollup</h2>
              <p className="text-[13px] text-[#586056]">
                Excludes unverified attendance or unconfirmed delivery drafts cleanly.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Filter Command Center by disaster"
                value={disasterFilter}
                onChange={(e) => setDisasterFilter(e.target.value)}
                className="text-[13px] bg-[#f6f5f0] !min-h-[36px] !py-1"
              >
                <option value="ALL">All Disasters</option>
                {disasters.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
              <select
                aria-label="Filter Command Center by organization"
                value={orgFilter}
                onChange={(e) => setOrgFilter(e.target.value)}
                className="text-[13px] bg-[#f6f5f0] !min-h-[36px] !py-1"
              >
                <option value="ALL">All NGOs</option>
                {orgs.map((o) => (
                  <option key={o.id} value={o.id}>{o.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {[
              { label: 'Active Disasters', val: `${summary.activeDisastersCount}/${summary.totalDisastersCount}`, sub: `${summary.affectedLocationsCount} sites` },
              { label: 'Missing / Found', val: `${summary.missingCasesCount} / ${summary.foundCasesCount}`, sub: `${summary.pendingCaseReviewsCount} pending review` },
              { label: 'Verified Responders', val: `${summary.verifiedVolunteersCount}/${summary.registeredVolunteersCount}`, sub: 'cleared / registered' },
              { label: 'Verified NGOs', val: `${summary.verifiedOrganizationsCount}/${summary.activeOrganizationsCount}`, sub: 'approved partners' },
              { label: 'Requirements', val: `${summary.openRequirementsCount} open`, sub: `${summary.fulfilledRequirementsCount} fulfilled` },
              { label: 'Approved Impact', val: `${summary.verifiedServiceHours}h · ${summary.confirmedDeliveredUnits}u`, sub: `${summary.volunteerAssignmentsCount} active shifts` },
            ].map((c) => (
              <div key={c.label} className="p-4 rounded-xl bg-[#f6f5f0] border border-[#dadcd2]">
                <div className="text-[12px] font-medium text-[#586056]">{c.label}</div>
                <div className="text-xl font-semibold text-[#141812] tabular-nums mt-1">{c.val}</div>
                <div className="text-[12px] text-[#586056] mt-0.5">{c.sub}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-2 border-t border-[#dadcd2]">
            {[
              { label: 'Missing', value: String(stats.missing), tone: 'text-[#141812]' },
              { label: 'Found', value: String(stats.found), tone: 'text-[#141812]' },
              { label: 'Pending Audit', value: String(stats.pendingReview), tone: 'text-[#8f4f00]' },
              { label: 'Minor Guards', value: String(stats.minors), tone: 'text-[#a32020]' },
              { label: 'Reunited', value: String(stats.verified), tone: 'text-[#175424]' },
            ].map((kpi) => (
              <div key={kpi.label} className="p-3 rounded-xl bg-white border border-[#dadcd2]">
                <div className="text-[12px] font-medium text-[#586056]">{kpi.label}</div>
                <div className={`text-2xl font-semibold mt-1 tabular-nums ${kpi.tone}`}>{kpi.value}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ADMIN Organization Verification Queue */}
      <div className="bg-white border border-[#dadcd2] rounded-2xl p-6 space-y-4 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="type-card text-[#141812] flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#1d3310]" aria-hidden="true" />
              Organization Verification Directory ({orgs.length})
            </h2>
            <p className="text-[13px] text-[#586056]">
              Only verified organizations can publish relief requirements or offer shifts. Self-verification is blocked.
            </p>
          </div>
          <Badge variant={isAdmin ? 'verified' : 'shade'} size="sm">
            {isAdmin ? 'Admin Controls Enabled' : 'Read-Only Summary'}
          </Badge>
        </div>

        <div className="divide-y divide-[#dadcd2] border border-[#dadcd2] rounded-xl overflow-hidden">
          {orgs.map((o) => (
            <div key={o.id} className="p-4 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[15px] font-semibold text-[#141812]">{o.name}</span>
                  <span className="font-mono text-[12px] bg-[#f6f5f0] px-2 py-0.5 rounded border border-[#dadcd2]">
                    {o.registration_number}
                  </span>
                </div>
                <div className="text-[13px] text-[#586056]">{o.city}, {o.state}</div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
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
                    {o.verification_status !== 'VERIFIED' && (
                      <Button variant="brand" size="sm" onClick={() => handleVerifyOrg(o.id, 'VERIFIED')}>Verify</Button>
                    )}
                    {o.verification_status === 'VERIFIED' && (
                      <Button variant="secondary" size="sm" onClick={() => handleVerifyOrg(o.id, 'SUSPENDED')}>Suspend</Button>
                    )}
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ADMIN Volunteer & Credential Verification Queue */}
      {isAdmin && (
        <div className="bg-white border border-[#dadcd2] rounded-2xl p-6 space-y-4 shadow-card">
          <div>
            <h2 className="type-card text-[#141812] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#1d3310]" aria-hidden="true" />
              Volunteer & Credential Verification Queue ({volunteerQueue.length})
            </h2>
            <p className="text-[13px] text-[#586056]">
              Clear volunteer identity profiles and verify skill evidence before hazardous medical/rescue deployment.
            </p>
          </div>

          <div className="divide-y divide-[#dadcd2] border border-[#dadcd2] rounded-xl overflow-hidden">
            {volunteerQueue.map(({ profile: vp, credentials }) => (
              <div key={vp.id} className="p-4 bg-white space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-[15px] font-semibold text-[#141812]">{vp.full_name}</div>
                    <div className="text-[13px] text-[#586056]">
                      {vp.city}, {vp.state} · {vp.participation_mode} · {vp.affiliation_type}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Badge
                      variant={vp.verification_status === 'VERIFIED' ? 'verified' : vp.verification_status === 'SUSPENDED' ? 'critical' : 'pending'}
                      size="sm"
                    >
                      {vp.verification_status}
                    </Badge>
                    {vp.verification_status !== 'VERIFIED' && (
                      <Button variant="brand" size="sm" onClick={() => handleVerifyVolunteer(vp.id, 'VERIFIED')}>Verify Volunteer</Button>
                    )}
                    {vp.verification_status === 'VERIFIED' && (
                      <Button variant="secondary" size="sm" onClick={() => handleVerifyVolunteer(vp.id, 'SUSPENDED')}>Suspend</Button>
                    )}
                  </div>
                </div>

                {credentials.length > 0 && (
                  <div className="space-y-2 pl-3 border-l-2 border-[#b8cca3]">
                    {credentials.map((cred) => (
                      <div key={cred.id} className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                        <span className="text-[#363c34]">{cred.credential_title} ({cred.issuer_name})</span>
                        <div className="flex items-center gap-2">
                          <Badge variant={cred.status === 'VERIFIED' ? 'verified' : 'pending'} size="sm">{cred.status}</Badge>
                          {cred.status !== 'VERIFIED' && (
                            <Button variant="brand" size="sm" onClick={() => handleReviewCred(cred.id, 'VERIFIED')}>Verify Cred</Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Navigation Shortcuts */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white border border-[#dadcd2] rounded-2xl p-6 flex flex-col justify-between space-y-4 shadow-card">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-[15px] font-semibold text-[#141812]">
              <Activity className="w-4 h-4 text-[#1d3310]" aria-hidden="true" />
              Active Disasters ({disasters.length})
            </div>
            <p className="text-[13px] text-[#586056]">
              Manage disaster events and operational nodes across {requirements.length} published requirements.
            </p>
          </div>
          <Link to="/disasters" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#1d3310] hover:underline">
            Open Disasters Hub <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="bg-white border border-[#dadcd2] rounded-2xl p-6 flex flex-col justify-between space-y-4 shadow-card">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-[15px] font-semibold text-[#141812]">
              <Users className="w-4 h-4 text-[#1d3310]" aria-hidden="true" />
              Volunteer Verification & Dispatch
            </div>
            <p className="text-[13px] text-[#586056]">
              Coordinate verified field volunteers and city-based remote assistance desks safely.
            </p>
          </div>
          <Link to="/volunteer" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#1d3310] hover:underline">
            Open Volunteer Network <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="bg-white border border-[#dadcd2] rounded-2xl p-6 flex flex-col justify-between space-y-4 shadow-card">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-[15px] font-semibold text-[#141812]">
              <Building2 className="w-4 h-4 text-[#1d3310]" aria-hidden="true" />
              NGO Operations & CSR Ledger
            </div>
            <p className="text-[13px] text-[#586056]">
              Inspect organization requirement queues and sponsor-safe verified outputs.
            </p>
          </div>
          <div className="flex items-center gap-4">
            <Link to="/ngo" className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#1d3310] hover:underline">
              NGO Ops <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
            <Link to="/csr" className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#1d3310] hover:underline">
              CSR Ledger <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>

      {/* Audit Trail + Integration Provenance */}
      {isAdmin && auditLogs.length > 0 && (
        <div className="bg-white border border-[#dadcd2] rounded-2xl p-6 space-y-3 shadow-card">
          <h2 className="type-card text-[#141812]">Recent Administrative Audit Trail</h2>
          <div className="space-y-2 text-[13px]">
            {auditLogs.slice(0, 6).map((log) => (
              <div key={log.id} className="p-3 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] flex items-center justify-between gap-2">
                <div>
                  <span className="font-mono font-semibold text-[#1d3310]">{log.action}</span>{' '}
                  <span className="text-[#363c34]">- {log.notes}</span>
                </div>
                <span className="text-[12px] text-[#586056] font-mono shrink-0 tabular-nums">{log.created_at.slice(11, 19)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {integrationEvents.length > 0 && (
        <div className="bg-white border border-[#dadcd2] rounded-2xl p-6 space-y-3 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <h2 className="type-card text-[#141812]">
              Case & Volunteer Integration Provenance ({integrationEvents.length})
            </h2>
            <Badge variant="brand" size="sm">Non-PII Provenance Layer</Badge>
          </div>
          <div className="space-y-2 text-[13px]">
            {integrationEvents.slice(0, 6).map((ev) => (
              <div key={ev.id} className="p-3 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono font-semibold text-[#1d3310]">{ev.event_type}</span>{' '}
                  <span className="font-mono text-[#141812]">({ev.case_uid || ev.case_id})</span>{' '}
                  <span className="text-[#586056]">- {ev.notes}</span>
                </div>
                <Badge variant={ev.review_status === 'VERIFIED_MATCH' ? 'verified' : 'pending'} size="sm">{ev.review_status}</Badge>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Privacy Notice */}
      <div className="p-5 rounded-2xl bg-[#f0efe8] border border-[#dadcd2] flex items-start gap-3 text-[13px] text-[#363c34]">
        <Lock className="w-4 h-4 text-[#1d3310] shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <strong className="text-[#141812] font-semibold block mb-0.5">Sensitive Survivor PII Isolation Active</strong>
          Operational metrics aggregate case states without exposing clinical trauma records, internal reviewer alerts, or confidential witness contacts outside authorized roles.
        </div>
      </div>
    </div>
  );
};
