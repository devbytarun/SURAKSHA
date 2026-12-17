import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.tsx';
import { getLocalCases } from '../services/caseService.ts';
import { subscribeStoreUpdates } from '../lib/storeEvents.ts';
import {
  Users,
  Building2,
  ShieldCheck,
  PlusCircle,
  ArrowRight,
  Phone,
  Radio,
  FileText,
  Search,
  Lock,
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
  const [storeTick, setStoreTick] = useState(0);

  useEffect(() => subscribeStoreUpdates(() => setStoreTick((t) => t + 1)), []);

  const role = profile?.role || 'VOLUNTEER';
  const { registryStats } = React.useMemo(() => {
    void storeTick;
    const all = getLocalCases();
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
  }, [storeTick]);

  const roleLabels: Record<string, string> = {
    NGO: 'Relief Organization (NGO)',
    HOSPITAL: 'Hospital / Medical Center',
    REVIEWER: 'Verification Reviewer',
    ADMIN: 'System Administrator',
    VOLUNTEER: 'Community Volunteer',
    CSR: 'CSR Impact Auditor',
  };

  // 1. REVIEWER DASHBOARD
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

  // 3. NGO DASHBOARD
  if (role === 'NGO') {
    return (
      <div className="space-y-8 pb-12 font-body">
        <DashboardHeader
          roleLabel={roleLabels.NGO}
          scopeBadge="Field Relief Command"
          welcomeName={profile?.full_name || 'Rajesh Verma'}
          subtitle={`${profile?.organization_name || 'Himalayan Relief Alliance'} · Shelter registry & evacuation coordination`}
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
