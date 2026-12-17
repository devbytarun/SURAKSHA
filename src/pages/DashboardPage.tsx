import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.tsx';
import { getCasesForUser, getLocalCases } from '../services/caseService.ts';
import {
  Users,
  Building2,
  ShieldCheck,
  PlusCircle,
  Clock,
  ArrowRight,
  CheckCircle2,
  Heart,
  Phone,
  Radio,
  FileText,
  Search,
  Lock,
  RefreshCw,
  Compass,
} from 'lucide-react';
import { Button } from '../components/ui/Button.tsx';
import { Badge } from '../components/ui/Badge.tsx';

interface MetricItem {
  label: string;
  value: string;
  sub: string;
  tone?: 'default' | 'olive' | 'pending' | 'critical';
}

interface ModuleItem {
  title: string;
  desc: string;
  to?: string;
  ctaLabel?: string;
  meta?: string;
  icon: React.ComponentType<{ className?: string }>;
}

const MetricGrid: React.FC<{ items: MetricItem[] }> = ({ items }) => (
  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
    {items.map((m) => {
      const valColor =
        m.tone === 'olive'
          ? 'text-[#1d5e2c]'
          : m.tone === 'pending'
          ? 'text-[#855200]'
          : m.tone === 'critical'
          ? 'text-[#a32424]'
          : 'text-[#141814]';
      return (
        <div
          key={m.label}
          className="bg-white border border-[#e4e6e2] rounded-2xl p-5 sm:p-6 shadow-card"
        >
          <div className="text-xs font-medium text-[#646a63]">{m.label}</div>
          <div className={`text-3xl font-medium tracking-tight mt-2 tabular-nums ${valColor}`}>
            {m.value}
          </div>
          <div className="text-xs text-[#646a63] mt-1">{m.sub}</div>
        </div>
      );
    })}
  </div>
);

const ModuleGrid: React.FC<{ items: ModuleItem[] }> = ({ items }) => (
  <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
    {items.map((mod) => {
      const Icon = mod.icon;
      return (
        <div
          key={mod.title}
          className="bg-white border border-[#e4e6e2] rounded-2xl p-6 shadow-card flex flex-col justify-between space-y-4"
        >
          <div className="space-y-2">
            <div className="flex items-center gap-2 font-medium text-sm text-[#141814]">
              <Icon className="w-4 h-4 text-[#2d3f18]" aria-hidden="true" />
              <span>{mod.title}</span>
            </div>
            <p className="text-xs text-[#646a63] leading-relaxed">{mod.desc}</p>
          </div>
          {mod.to && mod.ctaLabel ? (
            <Link
              to={mod.to}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2d3f18] hover:underline pt-1"
            >
              <span>{mod.ctaLabel}</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          ) : mod.meta ? (
            <div className="text-[11px] text-[#646a63] pt-2 border-t border-[#e4e6e2]">{mod.meta}</div>
          ) : null}
        </div>
      );
    })}
  </div>
);

const HelplineGrid: React.FC<{ title: string; subtitle?: string }> = ({ title, subtitle }) => (
  <div className="bg-white border border-[#e4e6e2] rounded-2xl p-6 sm:p-8 shadow-card space-y-4">
    <div className="flex items-center gap-2 text-[#141814] font-medium text-base">
      <Phone className="w-4 h-4 text-[#2d3f18]" aria-hidden="true" />
      <span>{title}</span>
    </div>
    {subtitle && <p className="text-xs text-[#646a63]">{subtitle}</p>}
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
      {[
        { href: 'tel:1078', num: '1078', name: 'NDMA Helpline', sub: 'National Disaster Management' },
        { href: 'tel:112', num: '112', name: 'National Emergency', sub: 'Police, Fire & Rescue' },
        { href: 'tel:1098', num: '1098', name: 'Childline India', sub: 'Unaccompanied Children' },
        { href: 'tel:+919876543210', num: '+91 98765 43210', name: 'Family Reunion Desk', sub: 'NDRF Central Coordination' },
      ].map((h) => (
        <a
          key={h.name}
          href={h.href}
          className="p-4 bg-[#f6f7f5] border border-[#e4e6e2] rounded-xl hover:border-[#2d3f18] hover:bg-[#eef3e8] transition-colors block text-center"
        >
          <div className="font-mono text-lg font-semibold text-[#141814] tabular-nums truncate">
            {h.num}
          </div>
          <div className="text-xs font-medium text-[#141814] mt-1">{h.name}</div>
          <div className="text-[11px] text-[#646a63]">{h.sub}</div>
        </a>
      ))}
    </div>
  </div>
);

const DashboardHeader: React.FC<{
  roleLabel: string;
  scopeBadge: string;
  welcomeName: string;
  subtitle: string;
  actions: React.ReactNode;
}> = ({ roleLabel, scopeBadge, welcomeName, subtitle, actions }) => (
  <div className="bg-white border border-[#e4e6e2] rounded-2xl p-6 sm:p-8 shadow-card flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
    <div className="space-y-2 min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="shade" size="sm">
          {roleLabel}
        </Badge>
        <Badge variant="brand" size="sm">
          {scopeBadge}
        </Badge>
      </div>
      <h1 className="text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-[#141814]">
        Welcome, {welcomeName}
      </h1>
      <p className="text-xs sm:text-sm text-[#646a63]">{subtitle}</p>
    </div>
    <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">{actions}</div>
  </div>
);

export const DashboardPage: React.FC = () => {
  const { profile } = useAuth();
  const navigate = useNavigate();

  const role = profile?.role || 'FAMILY';
  const { userCases, registryStats } = React.useMemo(() => {
    const all = getLocalCases();
    const scoped = getCasesForUser(profile);
    const missingCount = all.filter((c) => c.case.case_type === 'MISSING').length;
    const foundCount = all.filter((c) => c.case.case_type === 'FOUND').length;
    const hospitalCount = all.filter((c) => c.report.source_type === 'HOSPITAL').length;
    const possibleCount = all.filter(
      (c) => c.case.status === 'POSSIBLE_MATCH' || c.case.status === 'UNDER_REVIEW'
    ).length;
    const verifiedCount = all.filter((c) => c.case.status === 'VERIFIED_MATCH').length;
    const minorCount = all.filter(
      (c) =>
        (c.attributes.age !== null && c.attributes.age < 18) ||
        (c.attributes.approximate_age !== null && c.attributes.approximate_age < 18)
    ).length;
    const activeZonesCount = new Set(
      all.map((c) => c.report.found_location).filter(Boolean)
    ).size;

    return {
      userCases: scoped,
      registryStats: {
        totalCount: all.length,
        missingCount,
        foundCount,
        hospitalCount,
        possibleCount,
        verifiedCount,
        minorCount,
        activeZonesCount,
      },
    };
  }, [profile]);

  const roleLabels: Record<string, string> = {
    FAMILY: 'Family Member / Relative',
    NGO: 'Relief Organization (NGO)',
    ARMY_RESCUE: 'Army / Civil Rescue Unit',
    HOSPITAL: 'Hospital / Medical Center',
    REVIEWER: 'Verification Reviewer',
    ADMIN: 'System Administrator',
    VOLUNTEER: 'Community Volunteer',
  };

  // 1. FAMILY DASHBOARD
  if (role === 'FAMILY') {
    const familyCases = userCases.filter(
      (c) =>
        c.case.case_type === 'MISSING' ||
        c.case.created_by === profile?.id ||
        c.case.created_by === 'family-demo'
    );

    return (
      <div className="space-y-8 pb-12 max-w-5xl mx-auto font-body">
        <DashboardHeader
          roleLabel={roleLabels.FAMILY}
          scopeBadge="Family Support Portal"
          welcomeName={profile?.full_name || 'Anita Sharma'}
          subtitle="Live status tracking for your reported missing relatives across emergency relief nodes."
          actions={
            <Button
              variant="brand"
              size="md"
              onClick={() => navigate('/report/missing')}
              leftIcon={<PlusCircle className="w-4 h-4" />}
              className="w-full md:w-auto"
            >
              Report Another Missing Person
            </Button>
          }
        />

        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-medium text-[#141814]">My Missing Person Case Reports</h2>
              <p className="text-xs text-[#646a63] mt-0.5">
                Continuously monitored by humanitarian search teams
              </p>
            </div>
            <span className="text-xs text-[#646a63] font-medium tabular-nums">
              {familyCases.length} Registered Report{familyCases.length !== 1 ? 's' : ''}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4">
            {familyCases.map((item) => {
              const { case: c, attributes: a, report: r } = item;
              const isVerified = c.status === 'VERIFIED_MATCH';
              const isPossible = c.status === 'POSSIBLE_MATCH';

              return (
                <div
                  key={c.id}
                  className="bg-white border border-[#e4e6e2] rounded-2xl p-6 shadow-card space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#e4e6e2] pb-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[#eef3e8] border border-[#c9d7ba] flex items-center justify-center text-[#2d3f18] shrink-0">
                        <Heart className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-[#141814] text-base">
                            {a.full_name || 'Missing Relative'}
                          </span>
                          <span className="font-mono text-xs font-semibold text-[#141814] bg-[#f6f7f5] px-2.5 py-0.5 rounded-md border border-[#e4e6e2]">
                            {c.case_uid}
                          </span>
                        </div>
                        <div className="text-xs text-[#646a63] mt-0.5">
                          {a.age ? `Age ${a.age}` : 'Age Unknown'} · {a.gender || 'Unknown'} · Last seen: {r.found_location || 'Incident zone'}
                        </div>
                      </div>
                    </div>

                    <Badge
                      variant={isVerified ? 'verified' : isPossible ? 'pending' : 'shade'}
                      size="md"
                      icon={
                        isVerified ? (
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        )
                      }
                    >
                      {isVerified ? 'Verified Match' : isPossible ? 'Match Under Audit' : 'Searching'}
                    </Badge>
                  </div>

                  <div
                    className={`p-4 rounded-xl text-xs leading-relaxed border ${
                      isVerified
                        ? 'bg-[#eef6f0] border-[#c3dfc9] text-[#1d5e2c]'
                        : isPossible
                        ? 'bg-[#fdf6e7] border-[#ebd4a4] text-[#855200]'
                        : 'bg-[#f6f7f5] border-[#e4e6e2] text-[#3f453f]'
                    }`}
                  >
                    {isVerified ? (
                      <div className="space-y-1">
                        <strong className="flex items-center gap-1.5 text-sm font-semibold">
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" /> Match Confirmed by Relief Coordinators
                        </strong>
                        <p>
                          Your relative has been verified at Camp Relief Zone 2. Open the Status Tracker for reunion desk details.
                        </p>
                      </div>
                    ) : isPossible ? (
                      <div className="space-y-1">
                        <strong className="flex items-center gap-1.5 text-sm font-semibold">
                          <Clock className="w-4 h-4" aria-hidden="true" /> Potential Match Under Verification
                        </strong>
                        <p>
                          A rescue camp intake shares physical characteristics with your report. Officers are verifying identifying marks with shelter staff.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <strong className="flex items-center gap-1.5 text-sm font-semibold text-[#141814]">
                          <RefreshCw className="w-4 h-4 text-[#2d3f18]" aria-hidden="true" /> Active Search in Progress
                        </strong>
                        <p>
                          Your report is active across relief shelters and checked against incoming boat rescues and medical registrations.
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="text-xs text-[#646a63]">
                      Identifying clue: <strong className="text-[#141814] font-medium">{a.identifying_clue || a.scars || 'Recorded'}</strong>
                    </div>

                    <div className="flex items-center gap-2">
                      <Link to={`/cases/${c.id}`}>
                        <Button variant="secondary" size="sm">
                          Case Record
                        </Button>
                      </Link>
                      <Link to={`/cases/${c.id}/status`}>
                        <Button variant="brand" size="sm" leftIcon={<Heart className="w-3.5 h-3.5" />}>
                          Live Status Tracker
                        </Button>
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            { num: String(registryStats.foundCount), label: 'Rescue Intakes (Registry)', sub: 'Shelter & camp arrivals' },
            { num: String(registryStats.activeZonesCount), label: 'Active Relief Zones', sub: 'Logged shelter & hospital points' },
            { num: String(registryStats.verifiedCount), label: 'Verified Reunions', sub: 'Dual-officer confirmed' },
          ].map((stat) => (
            <div key={stat.label} className="bg-white border border-[#e4e6e2] rounded-2xl p-5 shadow-card text-center">
              <div className="text-2xl font-medium text-[#141814] tabular-nums">{stat.num}</div>
              <div className="text-xs font-medium text-[#141814] mt-1">{stat.label}</div>
              <div className="text-[11px] text-[#646a63] mt-0.5">{stat.sub}</div>
            </div>
          ))}
        </div>

        <HelplineGrid
          title="Official Emergency Helpline Directory"
          subtitle="Call national disaster desks for urgent assistance or updates on a missing relative."
        />

        <div className="p-5 bg-[#f6f7f5] border border-[#e4e6e2] rounded-2xl text-xs space-y-1.5">
          <div className="font-semibold text-[#141814] flex items-center gap-1.5">
            <Lock className="w-4 h-4 text-[#646a63]" aria-hidden="true" />
            Victim Protection & Data Safeguards
          </div>
          <p className="text-[#646a63] leading-relaxed">
            Detailed shelter rosters, clinical records, and internal match scores are restricted to vetted humanitarian personnel to protect vulnerable survivors.
          </p>
        </div>
      </div>
    );
  }

  // 2. REVIEWER DASHBOARD
  if (role === 'REVIEWER') {
    return (
      <div className="space-y-8 pb-12 font-body">
        <DashboardHeader
          roleLabel={roleLabels.REVIEWER}
          scopeBadge="Humanitarian Audit Authority"
          welcomeName={profile?.full_name || 'Kavita Nair'}
          subtitle={`${profile?.organization_name || 'Disaster Coordination Cell'} · Multi-attribute verification audit active`}
          actions={
            <>
              <Button
                variant="brand"
                size="md"
                onClick={() => navigate('/review')}
                leftIcon={<ShieldCheck className="w-4 h-4" />}
              >
                Open Verification Queue
              </Button>
              <Button
                variant="secondary"
                size="md"
                onClick={() => navigate('/dossier')}
                leftIcon={<FileText className="w-4 h-4" />}
              >
                Forensic Dossiers
              </Button>
            </>
          }
        />

        <MetricGrid
          items={[
            { label: 'Awaiting Verification', value: String(registryStats.possibleCount), sub: 'Candidate pairs in registry', tone: 'pending' },
            { label: 'Minor Custody Flags', value: String(registryStats.minorCount), sub: 'Dual-officer custody required', tone: 'critical' },
            { label: 'Found / Shelter Logs', value: String(registryStats.foundCount), sub: 'Active survivor records' },
            { label: 'Verified Reunions', value: String(registryStats.verifiedCount), sub: 'Audited in active registry', tone: 'olive' },
          ]}
        />

        <ModuleGrid
          items={[
            {
              title: 'Side-by-Side Audit',
              desc: 'Compare deterministic matrices, physical scars, clothing, and field notes side by side.',
              to: '/review',
              ctaLabel: 'Audit Candidates',
              icon: ShieldCheck,
            },
            {
              title: 'Forensic Verification Dossiers',
              desc: 'Inspect multi-factor confidence ratings, breakdown scores, and discrepancy alerts.',
              to: '/dossier',
              ctaLabel: 'View Dossier Engine',
              icon: FileText,
            },
            {
              title: 'Disaster Case Registry',
              desc: 'Browse operational logs across missing, found, and hospitalized intakes.',
              to: '/cases',
              ctaLabel: 'Browse Directory',
              icon: Search,
            },
          ]}
        />

        <div className="bg-white border border-[#e4e6e2] rounded-2xl p-6 shadow-card space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-medium text-[#141814]">Candidates Requiring Human Audit</h3>
              <p className="text-xs text-[#646a63] mt-0.5">High-confidence candidates matching physical clues</p>
            </div>
            <Link to="/review" className="text-xs font-semibold text-[#2d3f18] hover:underline flex items-center gap-1 shrink-0">
              View Full Queue <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#f6f7f5] text-[#646a63] font-medium border-b border-[#e4e6e2]">
                <tr>
                  <th className="p-3.5">Candidate Match Pair</th>
                  <th className="p-3.5">Matched Physical Features</th>
                  <th className="p-3.5">Score</th>
                  <th className="p-3.5">Protocol</th>
                  <th className="p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e4e6e2]">
                <tr className="hover:bg-[#f6f7f5]/70 transition-colors">
                  <td className="p-3.5 font-medium text-[#141814]">
                    Aarav Sharma (9) vs Unidentified Minor (~9)
                    <div className="font-mono text-[11px] text-[#646a63] mt-0.5">
                      SURAKSHA-2026-081 vs SURAKSHA-2026-094
                    </div>
                  </td>
                  <td className="p-3.5 text-[#3f453f]">Left forearm scar, red polo shirt, black wrist thread</td>
                  <td className="p-3.5 font-mono font-semibold text-[#855200] tabular-nums">88%</td>
                  <td className="p-3.5">
                    <Badge variant="brand" size="sm" icon={<Lock className="w-3 h-3" />}>
                      Protected Minor
                    </Badge>
                  </td>
                  <td className="p-3.5 text-right">
                    <Link to="/review" className="text-[#2d3f18] font-semibold hover:underline">
                      Audit Candidate
                    </Link>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // 3. HOSPITAL DASHBOARD
  if (role === 'HOSPITAL') {
    return (
      <div className="space-y-8 pb-12 font-body">
        <DashboardHeader
          roleLabel={roleLabels.HOSPITAL}
          scopeBadge="Clinical Triage Center"
          welcomeName={profile?.full_name || 'Dr. Sunita Patel'}
          subtitle={`${profile?.organization_name || 'Central Trauma Hospital'} · Emergency inpatient reconciliation`}
          actions={
            <>
              <Button
                variant="brand"
                size="md"
                onClick={() => navigate('/report/hospital')}
                leftIcon={<PlusCircle className="w-4 h-4" />}
              >
                Hospital Patient Intake
              </Button>
              <Button
                variant="secondary"
                size="md"
                onClick={() => navigate('/report/voice')}
                leftIcon={<Radio className="w-4 h-4" />}
              >
                Voice Intake
              </Button>
            </>
          }
        />

        <MetricGrid
          items={[
            { label: 'Hospital Intakes', value: String(registryStats.hospitalCount), sub: 'Clinical trauma logs in registry' },
            { label: 'Total Registry Cases', value: String(registryStats.totalCount), sub: 'Active operational entries' },
            { label: 'Verified Reunions', value: String(registryStats.verifiedCount), sub: 'Next of kin verified', tone: 'olive' },
            { label: 'Pending Match Audit', value: String(registryStats.possibleCount), sub: 'Reviewers cross-checking', tone: 'pending' },
          ]}
        />

        <ModuleGrid
          items={[
            {
              title: 'Unidentified Inpatient Intake',
              desc: 'Log physical scars, surgical marks, tattoos, and clothing for non-communicative trauma patients.',
              to: '/report/hospital',
              ctaLabel: 'New Hospital Intake',
              icon: Building2,
            },
            {
              title: 'Radio & Voice Parser',
              desc: 'Dictate physician triage notes and intake audio directly into structured attributes.',
              to: '/report/voice',
              ctaLabel: 'Open Voice Parser',
              icon: Radio,
            },
            {
              title: 'Case Directory',
              desc: 'Search missing person records filed by relatives to cross-reference patient physical marks.',
              to: '/cases',
              ctaLabel: 'Search Cases',
              icon: Search,
            },
          ]}
        />
      </div>
    );
  }

  // 4. NGO / ARMY_RESCUE DASHBOARD
  if (role === 'NGO' || role === 'ARMY_RESCUE') {
    return (
      <div className="space-y-8 pb-12 font-body">
        <DashboardHeader
          roleLabel={roleLabels[role]}
          scopeBadge="Field Rescue Command"
          welcomeName={profile?.full_name || (role === 'ARMY_RESCUE' ? 'Major Vikram Rathore' : 'Rajesh Verma')}
          subtitle={`${profile?.organization_name || 'NDRF Rescue Unit 8'} · Shelter registry & evacuation coordination`}
          actions={
            <>
              <Button
                variant="brand"
                size="md"
                onClick={() => navigate('/report/found')}
                leftIcon={<PlusCircle className="w-4 h-4" />}
              >
                Register Rescued / Found Person
              </Button>
              <Button
                variant="secondary"
                size="md"
                onClick={() => navigate('/report/voice')}
                leftIcon={<Radio className="w-4 h-4" />}
              >
                Radio / Voice Intake
              </Button>
              <Button
                variant="secondary"
                size="md"
                onClick={() => navigate('/ngo')}
                leftIcon={<Building2 className="w-4 h-4" />}
              >
                NGO Ops Console
              </Button>
            </>
          }
        />

        <MetricGrid
          items={[
            { label: 'Shelter Intakes', value: String(registryStats.foundCount), sub: 'Rescued records in registry' },
            { label: 'Minor Custody Flags', value: String(registryStats.minorCount), sub: 'Under child protective custody', tone: 'critical' },
            { label: 'Potential Matches', value: String(registryStats.possibleCount), sub: 'Reviewers cross-referencing', tone: 'pending' },
            { label: 'Completed Reunions', value: String(registryStats.verifiedCount), sub: 'Handover protocols signed', tone: 'olive' },
          ]}
        />

        <ModuleGrid
          items={[
            {
              title: 'Shelter Intake Registration',
              desc: 'Log evacuated individuals and trauma survivors. Supports non-verbal and distressed victims.',
              to: '/report/found',
              ctaLabel: 'Launch Rescue Intake',
              icon: Building2,
            },
            {
              title: 'Radio Dispatch & Voice AI',
              desc: 'Convert tactical boat radio transmissions and field voice notes into verified case records.',
              to: '/report/voice',
              ctaLabel: 'Open Voice Parser',
              icon: Radio,
            },
            {
              title: 'Disaster Case Registry',
              desc: 'Check active missing person reports filed by families to assist on-the-ground identification.',
              to: '/cases',
              ctaLabel: 'Browse Directory',
              icon: Search,
            },
          ]}
        />
      </div>
    );
  }

  // 5. VOLUNTEER DASHBOARD
  if (role === 'VOLUNTEER') {
    return (
      <div className="space-y-8 pb-12 font-body">
        <DashboardHeader
          roleLabel={roleLabels.VOLUNTEER}
          scopeBadge="Field Volunteer Support"
          welcomeName={profile?.full_name || 'Rohan Mehra'}
          subtitle={`${profile?.organization_name || 'Community Volunteer Corps'} · Community disaster relief & family support`}
          actions={
            <div className="flex flex-wrap gap-2">
              <Button
                variant="brand"
                size="md"
                onClick={() => navigate('/volunteer')}
                leftIcon={<Users className="w-4 h-4" />}
              >
                Open Volunteer Hub
              </Button>
              <Button
                variant="secondary"
                size="md"
                onClick={() => navigate('/disasters')}
                leftIcon={<Compass className="w-4 h-4" />}
              >
                Active Disasters
              </Button>
              <Button
                variant="secondary"
                size="md"
                onClick={() => navigate('/cases')}
                leftIcon={<Search className="w-4 h-4" />}
              >
                Public Directory
              </Button>
            </div>
          }
        />

        <MetricGrid
          items={[
            { label: 'Public Missing Reports', value: String(registryStats.missingCount), sub: 'Active registry reports' },
            { label: 'Shelter Arrivals', value: String(registryStats.foundCount), sub: 'Accommodated in relief camps' },
            { label: 'Active Relief Zones', value: String(registryStats.activeZonesCount), sub: 'Logged coordination zones', tone: 'olive' },
            { label: 'Verified Reunions', value: String(registryStats.verifiedCount), sub: 'Reunited by search teams', tone: 'olive' },
          ]}
        />

        <ModuleGrid
          items={[
            {
              title: 'Field & City Volunteer Hub',
              desc: 'Configure your city or field deployment mode, review skill verification gates, and explore relief tasks.',
              to: '/volunteer',
              ctaLabel: 'Open Volunteer Hub',
              icon: Users,
            },
            {
              title: 'Disasters & Relief Needs',
              desc: 'Browse open disaster requirements including Himachal flood sectors and remote city help desks.',
              to: '/disasters',
              ctaLabel: 'Browse Requirements',
              icon: Compass,
            },
            {
              title: 'Public Case Directory',
              desc: 'Look up registered missing persons by name, physical marks, or district while assisting in shelters.',
              to: '/cases',
              ctaLabel: 'Search Cases',
              icon: Search,
            },
          ]}
        />

        <div className="bg-white border border-[#e4e6e2] rounded-2xl p-6 sm:p-8 shadow-card space-y-4">
          <div className="flex items-center gap-2 font-medium text-[#141814] text-base">
            <ShieldCheck className="w-5 h-5 text-[#1d5e2c]" aria-hidden="true" />
            Volunteer Field Protocol & Ethical Safeguards
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            {[
              {
                title: '1. Minor Protection',
                desc: 'Never separate an unaccompanied minor from shelter coordinators. Child reunions require dual-officer magistrate sign-off.',
              },
              {
                title: '2. Victim Dignity & Privacy',
                desc: 'Do not photograph distressed survivors or post unverified case files on personal channels.',
              },
              {
                title: '3. Verified Escalation',
                desc: 'If you recognize someone from a missing report, notify the on-site NDRF or police coordinator immediately.',
              },
            ].map((p) => (
              <div key={p.title} className="p-4 bg-[#f6f7f5] border border-[#e4e6e2] rounded-xl space-y-1">
                <strong className="text-[#141814] block font-semibold">{p.title}</strong>
                <p className="text-[#646a63] leading-relaxed">{p.desc}</p>
              </div>
            ))}
          </div>
        </div>

        <HelplineGrid title="Official Emergency & Relief Helplines" />
      </div>
    );
  }

  // 6. ADMIN DASHBOARD
  return (
    <div className="space-y-8 pb-12 font-body">
      <DashboardHeader
        roleLabel={roleLabels.ADMIN}
        scopeBadge="System Coordination Grid"
        welcomeName={profile?.full_name || 'Administrator'}
        subtitle={`${profile?.organization_name || 'Suraksha Disaster Coordination HQ'} · Central grid operations & oversight`}
        actions={
          <>
            <Button
              variant="secondary"
              size="md"
              onClick={() => navigate('/cases')}
              leftIcon={<Search className="w-4 h-4" />}
            >
              Case Directory
            </Button>
            <Button
              variant="brand"
              size="md"
              onClick={() => navigate('/command')}
              leftIcon={<Compass className="w-4 h-4" />}
            >
              Disaster Command Center
            </Button>
            <Button
              variant="secondary"
              size="md"
              onClick={() => navigate('/review')}
              leftIcon={<ShieldCheck className="w-4 h-4" />}
            >
              Verification Audit
            </Button>
            <Button
              variant="secondary"
              size="md"
              onClick={() => navigate('/dossier')}
              leftIcon={<FileText className="w-4 h-4" />}
            >
              Forensic Dossiers
            </Button>
          </>
        }
      />

      <MetricGrid
        items={[
          { label: 'Missing Cases', value: String(registryStats.missingCount), sub: 'Active reports in registry' },
          { label: 'Found / Rescued', value: String(registryStats.foundCount), sub: 'Camp & shelter intakes' },
          { label: 'Potential Matches', value: String(registryStats.possibleCount), sub: 'Algorithmic candidates', tone: 'pending' },
          { label: 'Verified Matches', value: String(registryStats.verifiedCount), sub: 'Reunited by reviewers', tone: 'olive' },
        ]}
      />

      <ModuleGrid
        items={[
          {
            title: 'Family Reporting Portal',
            desc: 'Record missing person details: height, hair colour, birthmarks, footwear, and personal clothing.',
            to: '/report/missing',
            ctaLabel: 'Launch Missing Intake',
            icon: Users,
          },
          {
            title: 'Rescue Camp Intake',
            desc: 'Field reports for shelter arrivals. Supports non-communicative and unidentified survivors.',
            to: '/report/found',
            ctaLabel: 'Launch Rescue Intake',
            icon: Building2,
          },
          {
            title: 'Hospital Patient Intake',
            desc: 'Register trauma patients, unconscious victims, and inpatient referrals under clinical privacy.',
            to: '/report/hospital',
            ctaLabel: 'Launch Hospital Intake',
            icon: Building2,
          },
          {
            title: 'Radio & Voice AI Parser',
            desc: 'Transcribe tactical boat radio transmissions and emergency voice notes into structured attributes.',
            to: '/report/voice',
            ctaLabel: 'Open Voice Parser',
            icon: Radio,
          },
          {
            title: 'Review & Verification Audit',
            desc: 'Side-by-side evidence inspection: view field comparisons, matched attributes, and conflict indicators.',
            to: '/review',
            ctaLabel: 'Review Candidates',
            icon: ShieldCheck,
          },
          {
            title: 'Forensic Dossier Engine',
            desc: 'Multi-factor confidence scoring, discrepancy detection, and printable verification certificates.',
            to: '/dossier',
            ctaLabel: 'Forensic Dossiers',
            icon: FileText,
          },
        ]}
      />
    </div>
  );
};
