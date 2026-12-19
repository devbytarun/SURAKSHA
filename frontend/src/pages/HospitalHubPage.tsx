import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Building2,
  PlusCircle,
  Radio,
  Search,
  Lock,
  MapPin,
  ArrowRight,
  Stethoscope,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { hasPermission } from '../lib/permissions.ts';
import { getCasesForUser, getLocalCases } from '../services/caseService.ts';
import { listDisasterLocations } from '../services/disasterService.ts';
import { subscribeStoreUpdates } from '../lib/storeEvents.ts';
import { Badge } from '../components/ui/Badge.tsx';
import { Button } from '../components/ui/Button.tsx';

export const HospitalHubPage: React.FC = () => {
  const { profile, switchDemoRole } = useAuth();
  const navigate = useNavigate();
  const [tick, setTick] = useState(0);
  const [switching, setSwitching] = useState(false);

  useEffect(() => subscribeStoreUpdates(() => setTick((t) => t + 1)), []);

  const canCreateHospitalReport = hasPermission(profile?.role, 'CREATE_HOSPITAL_REPORT');
  const canViewMedical =
    profile?.role === 'HOSPITAL' || profile?.role === 'ADMIN' || profile?.role === 'REVIEWER';

  const { hospitalCases, hospitalSites, stats } = useMemo(() => {
    void tick;
    const visible = profile ? getCasesForUser(profile) : getLocalCases();
    const hCases = visible.filter((c) => c.report.source_type === 'HOSPITAL');
    const sites = listDisasterLocations().filter((l) => l.location_type === 'HOSPITAL');
    return {
      hospitalCases: hCases,
      hospitalSites: sites,
      stats: {
        totalHospitalIntakes: hCases.length,
        nonVerbalCount: hCases.filter((c) => c.report.comm_status === 'CANNOT_COMMUNICATE').length,
        activeSitesCount: sites.length,
        verifiedReunionsCount: hCases.filter((c) => c.case.status === 'VERIFIED_MATCH').length,
      },
    };
  }, [profile, tick]);

  const handleSwitchToHospital = async () => {
    setSwitching(true);
    await switchDemoRole('HOSPITAL');
    setSwitching(false);
  };

  return (
    <div className="space-y-5 pb-12 font-body suraksha-enter">
      <section className="bg-white border border-[#dadcd2] rounded-xl p-5 sm:p-6 shadow-card space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="hospital" size="sm">
                <Stethoscope className="w-3 h-3" aria-hidden="true" />
                <span>Hospital Trauma &amp; Triage</span>
              </Badge>
              <Badge variant="verified" size="sm">
                <Lock className="w-3 h-3" aria-hidden="true" />
                <span>Medical Privacy Quarantined</span>
              </Badge>
              {profile?.role === 'HOSPITAL' && (
                <Badge variant="brand" size="sm">
                  Active Role: {profile.organization_name || 'Hospital'}
                </Badge>
              )}
            </div>
            <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.02em] leading-tight text-[#141812]">
              Hospital Clinical Intake &amp; Triage Console
            </h1>
            <p className="text-[13px] text-[#586056] max-w-2xl">
              Register unidentified or unconscious trauma patients, attach face identification photos under clinical privacy lock, and reconcile ambulance referrals against missing person filings.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canCreateHospitalReport ? (
              <>
                <Button
                  variant="brand"
                  size="sm"
                  onClick={() => navigate('/report/hospital')}
                  leftIcon={<PlusCircle className="w-4 h-4" />}
                >
                  New Hospital Intake
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate('/report/voice')}
                  leftIcon={<Radio className="w-4 h-4" />}
                >
                  Voice Triage
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="brand"
                  size="sm"
                  isLoading={switching}
                  onClick={handleSwitchToHospital}
                  leftIcon={<Building2 className="w-4 h-4" />}
                >
                  Switch to Hospital Role
                </Button>
                <Link to="/signup">
                  <Button variant="secondary" size="sm">
                    Register Hospital
                  </Button>
                </Link>
              </>
            )}
            <Link to="/cases">
              <Button variant="secondary" size="sm" leftIcon={<Search className="w-4 h-4" />}>
                Case Directory
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: 'Hospital Intakes',
            value: String(stats.totalHospitalIntakes),
            sub: 'Clinical trauma logs',
            tone: 'text-[#1a4b7c]',
          },
          {
            label: 'Non-Communicative',
            value: String(stats.nonVerbalCount),
            sub: 'Observation-only identification',
            tone: 'text-[#8f4f00]',
          },
          {
            label: 'Hospital Triage Sites',
            value: String(stats.activeSitesCount),
            sub: 'Active disaster nodes',
            tone: 'text-[#141812]',
          },
          {
            label: 'Verified Reunions',
            value: String(stats.verifiedReunionsCount),
            sub: 'Family handover cleared',
            tone: 'text-[#175424]',
          },
        ].map((item) => (
          <div
            key={item.label}
            className="bg-white border border-[#dadcd2] rounded-xl px-4 py-3 shadow-card"
          >
            <div className="text-[11px] font-medium text-[#586056]">{item.label}</div>
            <div className={`text-[22px] font-semibold tabular-nums mt-0.5 ${item.tone}`}>
              {item.value}
            </div>
            <div className="text-[11px] text-[#586056] mt-0.5">{item.sub}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <section className="lg:col-span-7 bg-white border border-[#dadcd2] rounded-xl p-4 sm:p-5 shadow-card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-semibold text-[#141812]">
                Hospital Trauma &amp; Inpatient Cases ({hospitalCases.length})
              </h2>
              <p className="text-[12px] text-[#586056]">
                Clinical diagnostic details remain visible only to Hospital, Reviewer, and Admin roles.
              </p>
            </div>
            {canCreateHospitalReport && (
              <Link
                to="/report/hospital"
                className="text-[12px] font-semibold text-[#1d3310] hover:underline inline-flex items-center gap-1 shrink-0"
              >
                Admit Patient <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            )}
          </div>

          {hospitalCases.length === 0 ? (
            <div className="p-5 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] text-[13px] text-[#586056]">
              No hospital clinical admissions recorded yet. Switch to the Hospital role to submit a trauma intake.
            </div>
          ) : (
            <div className="divide-y divide-[#e6e7df] border border-[#dadcd2] rounded-xl overflow-hidden">
              {hospitalCases.map((entry) => (
                <div
                  key={entry.case.id}
                  className="p-3.5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[11px] font-semibold text-[#1a4b7c] bg-[#edf4fb] px-2 py-0.5 rounded border border-[#bfd4eb]">
                        {entry.case.case_uid || entry.case.id}
                      </span>
                      <Badge variant="hospital" size="sm">HOSPITAL</Badge>
                      <Badge
                        variant={entry.case.status === 'VERIFIED_MATCH' ? 'verified' : 'pending'}
                        size="sm"
                      >
                        {entry.case.status.replace(/_/g, ' ')}
                      </Badge>
                    </div>
                    <div className="text-[14px] font-semibold text-[#141812] truncate">
                      {entry.attributes.full_name || 'Unidentified Clinical Inpatient'}
                      {entry.attributes.approximate_age ? ` (~${entry.attributes.approximate_age} yrs)` : ''}
                    </div>
                    <div className="text-[12px] text-[#586056] truncate">
                      {entry.report.found_location || 'Hospital Triage Ward'}
                      {entry.attributes.blood_group ? ` - Blood ${entry.attributes.blood_group}` : ''}
                    </div>
                    {canViewMedical && entry.attributes.condition_status && (
                      <div className="text-[11px] text-[#1a4b7c] bg-[#edf4fb]/70 border border-[#bfd4eb] rounded-lg px-2.5 py-1">
                        Clinical Status: {entry.attributes.condition_status}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Link to={`/cases/${entry.case.id}`}>
                      <Button variant="secondary" size="sm">
                        Inspect Record
                      </Button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-[#dadcd2] rounded-xl p-4 sm:p-5 shadow-card space-y-3">
            <h2 className="text-[16px] font-semibold text-[#141812] flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#1d3310]" aria-hidden="true" />
              <span>Designated Hospital Triage Nodes ({hospitalSites.length})</span>
            </h2>
            {hospitalSites.length === 0 ? (
              <p className="text-[12px] text-[#586056]">
                No hospital nodes registered in active disaster corridors yet.
              </p>
            ) : (
              <div className="space-y-2">
                {hospitalSites.map((site) => (
                  <div
                    key={site.id}
                    className="p-3 rounded-lg bg-[#f6f5f0] border border-[#dadcd2] space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-[#141812]">{site.name}</span>
                      <Badge variant="hospital" size="sm">HOSPITAL</Badge>
                    </div>
                    <div className="text-[12px] text-[#586056]">
                      {site.city}, {site.district}, {site.state}
                    </div>
                    {site.address_notes && (
                      <p className="text-[11px] text-[#586056]">{site.address_notes}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-[#edf4fb] border border-[#bfd4eb] rounded-xl p-4 space-y-2 text-[12px] text-[#1a4b7c]">
            <div className="font-semibold flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Clinical Safeguard &amp; Face Matching Protocol</span>
            </div>
            <p className="leading-relaxed">
              Hospital staff can log anatomical scars, blood group, and consented face portraits for unconscious patients. Face recognition candidates are routed exclusively to Command and Reviewer queues for dual-officer human verification before family contact.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
};
