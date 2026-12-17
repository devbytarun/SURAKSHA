import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Lock, FileCheck2, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { listDisasters } from '../services/disasterService.ts';
import { getHydratedCsrImpact } from '../services/backendSync.ts';
import { subscribeStoreUpdates } from '../lib/storeEvents.ts';
import { Badge } from '../components/ui/Badge.tsx';
import { Button } from '../components/ui/Button.tsx';
import { LiveActivityStrip } from '../components/ecosystem/LiveActivityStrip.tsx';

export const CsrImpactPage: React.FC = () => {
  const { profile, switchDemoRole } = useAuth();
  const [disasterFilter, setDisasterFilter] = useState('ALL');
  const [periodFilter, setPeriodFilter] = useState('ALL');
  const [storeTick, setStoreTick] = useState(0);

  useEffect(() => subscribeStoreUpdates(() => setStoreTick((t) => t + 1)), []);

  const disasters = useMemo(() => {
    void storeTick;
    return listDisasters();
  }, [storeTick]);

  const summaries = useMemo(
    () => {
      void storeTick;
      return getHydratedCsrImpact(profile, {
        disasterId: disasterFilter,
        reportingPeriod: periodFilter,
      });
    },
    [profile, disasterFilter, periodFilter, storeTick]
  );

  const totals = useMemo(() => {
    return summaries.reduce(
      (acc, s) => ({
        hours: Math.round((acc.hours + s.approved_service_hours) * 10) / 10,
        pendingAtt: acc.pendingAtt + s.pending_attendance_events,
        confirmedUnits: acc.confirmedUnits + s.confirmed_units_delivered,
        pendingDeliveries: acc.pendingDeliveries + s.pending_deliveries_count,
      }),
      { hours: 0, pendingAtt: 0, confirmedUnits: 0, pendingDeliveries: 0 }
    );
  }, [summaries]);

  return (
    <div className="space-y-6 pb-12 font-body suraksha-enter">
      {/* Header */}
      <div className="bg-white border border-[#dadcd2] rounded-2xl p-6 sm:p-8 shadow-card flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2.5 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="brand" size="sm">CSR & Sponsor Accountability Portal</Badge>
            <Badge variant="verified" size="sm">
              <Lock className="w-3 h-3" aria-hidden="true" />
              Privacy-Preserving Audit Ledger
            </Badge>
            {profile && (
              <Badge variant="outline" size="sm">Viewing as: {profile.role}</Badge>
            )}
          </div>
          <h1 className="type-hero text-[#141812]">
            Trace verified hours and field impact directly to funded projects.
          </h1>
          <p className="type-body text-[#586056]">
            Separates pending check-ins and unconfirmed deliveries from supervisor-approved volunteer hours and independently confirmed physical relief output.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5 shrink-0">
          {profile?.role !== 'CSR' && (
            <Button variant="brand" size="md" onClick={() => void switchDemoRole('CSR')}>
              Switch to CSR Sponsor Role
            </Button>
          )}
          <Link to="/disasters">
            <Button variant="secondary" size="md">Disasters</Button>
          </Link>
          <Link to="/ngo">
            <Button variant="secondary" size="md">NGO Operations</Button>
          </Link>
        </div>
      </div>

      {/* Live Telemetry */}
      <LiveActivityStrip highlightMode="CSR" />

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#dadcd2] rounded-2xl p-4 sm:px-6 shadow-card">
        <span className="text-[14px] font-semibold text-[#141812]">Filter Funded Project Impact</span>
        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Filter CSR by disaster"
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
            aria-label="Filter CSR by reporting period"
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value)}
            className="text-[13px] bg-[#f6f5f0] !min-h-[36px] !py-1"
          >
            <option value="ALL">All Periods</option>
            <option value="Q3 2026">Q3 2026</option>
            <option value="Q4 2026">Q4 2026</option>
          </select>
        </div>
      </div>

      {/* Verified vs Pending KPI Separation */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#b6d9be] rounded-2xl p-5 space-y-2 shadow-card">
          <Badge variant="verified" size="sm">Approved Service Ledger</Badge>
          <h2 className="type-card text-[#141812]">Verified Volunteer Hours</h2>
          <div className="text-3xl font-semibold text-[#175424] tabular-nums">{totals.hours} hrs</div>
          <p className="text-[13px] text-[#586056]">Supervisor-approved ledger totals across funded shifts.</p>
        </div>

        <div className="bg-white border border-[#efc784] rounded-2xl p-5 space-y-2 shadow-card">
          <Badge variant="pending" size="sm">Pending Review</Badge>
          <h2 className="type-card text-[#141812]">Awaiting Attendance Audit</h2>
          <div className="text-3xl font-semibold text-[#8f4f00] tabular-nums">{totals.pendingAtt} events</div>
          <p className="text-[13px] text-[#586056]">Check-ins/outs awaiting corroboration (0 hrs credited).</p>
        </div>

        <div className="bg-white border border-[#b8cca3] rounded-2xl p-5 space-y-2 shadow-card">
          <Badge variant="brand" size="sm">Confirmed Outputs</Badge>
          <h2 className="type-card text-[#141812]">Confirmed Relief Delivered</h2>
          <div className="text-3xl font-semibold text-[#1d3310] tabular-nums">{totals.confirmedUnits} units</div>
          <p className="text-[13px] text-[#586056]">Independently confirmed physical supply handovers only.</p>
        </div>

        <div className="bg-white border border-[#dadcd2] rounded-2xl p-5 space-y-2 shadow-card">
          <Badge variant="shade" size="sm">Unconfirmed Submissions</Badge>
          <h2 className="type-card text-[#141812]">Pending Deliveries</h2>
          <div className="text-3xl font-semibold text-[#141812] tabular-nums">{totals.pendingDeliveries} batches</div>
          <p className="text-[13px] text-[#586056]">Excluded from confirmed totals until receipt verified.</p>
        </div>
      </div>

      {/* Funded Project Drill-Down */}
      <div className="space-y-4">
        {summaries.length === 0 ? (
          <div className="bg-white border border-[#dadcd2] rounded-2xl p-8 text-center space-y-2 shadow-card">
            <h2 className="type-card text-[#141812]">No sponsor allocations matched your active role filter</h2>
            <p className="text-[14px] text-[#586056]">
              Switch to the CSR Sponsor or ADMIN evaluation persona above, or clear disaster/period filters.
            </p>
          </div>
        ) : (
          summaries.map((proj) => (
            <div key={proj.allocation_id} className="bg-white border border-[#dadcd2] rounded-2xl p-6 space-y-4 shadow-card">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#dadcd2] pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1.5">
                    <Badge variant="brand" size="sm">{proj.reporting_period}</Badge>
                    <Badge variant={proj.ngo_verification_status === 'VERIFIED' ? 'verified' : 'pending'} size="sm">
                      NGO: {proj.ngo_verification_status}
                    </Badge>
                  </div>
                  <h2 className="type-section text-[#141812]">{proj.project_title}</h2>
                  <div className="text-[13px] text-[#586056] mt-0.5">
                    {proj.disaster_name} - {proj.organization_name} ({proj.sponsor_name})
                  </div>
                </div>

                <div className="flex items-center gap-6 text-[13px] tabular-nums shrink-0 bg-[#f6f5f0] px-4 py-3 rounded-xl border border-[#dadcd2]">
                  <div>
                    <div className="text-[#586056]">Approved Hours</div>
                    <div className="text-xl font-semibold text-[#175424]">{proj.approved_service_hours} hrs</div>
                  </div>
                  <div>
                    <div className="text-[#586056]">Confirmed Units</div>
                    <div className="text-xl font-semibold text-[#141812]">{proj.confirmed_units_delivered}</div>
                  </div>
                </div>
              </div>

              {proj.evidence_receipts.length === 0 ? (
                <div className="p-4 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] text-[13px] text-[#586056]">
                  No approved service hours or confirmed relief deliveries logged in this period yet (0 fabricated estimates).
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="text-[14px] font-semibold text-[#141812]">
                    Redacted Verification Receipts ({proj.evidence_receipts.length})
                  </div>
                  {proj.evidence_receipts.map((rec) => (
                    <div key={rec.receipt_id} className="p-3.5 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] flex flex-wrap items-center justify-between gap-2 text-[13px]">
                      <div>
                        <span className="font-mono font-semibold text-[#1d3310]">{rec.receipt_id}</span>{' '}
                        <span className="text-[#363c34]">({rec.receipt_type}): {rec.summary}</span>
                      </div>
                      <span className="font-mono text-[12px] text-[#586056] tabular-nums">{rec.verified_at.slice(0, 10)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Redaction & Anti-Fabrication Standards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-white border border-[#dadcd2] rounded-2xl p-6 space-y-2.5 shadow-card">
          <div className="flex items-center gap-2 text-[15px] font-semibold text-[#141812]">
            <Lock className="w-4 h-4 text-[#1d3310]" aria-hidden="true" />
            Strict Privacy & Data Redaction Guarantee
          </div>
          <p className="text-[13px] text-[#586056] leading-relaxed">
            CSR sponsor views never include survivor names, minor protection records, identity proofs, volunteer personal phone numbers, or continuous GPS trails. Only aggregate project-level approved hours and confirmed delivery receipts appear.
          </p>
        </div>

        <div className="bg-[#f0efe8] border border-[#dadcd2] rounded-2xl p-6 space-y-2.5">
          <div className="flex items-center gap-2 text-[15px] font-semibold text-[#141812]">
            <FileCheck2 className="w-4 h-4 text-[#1d3310]" aria-hidden="true" />
            Measured vs Estimated Reporting Policy
          </div>
          <p className="text-[13px] text-[#586056] leading-relaxed">
            Suraksha never fabricates CO2 savings or synthetic impact multipliers. Every number above traces directly to verified service ledger entries or confirmed physical delivery receipts.
          </p>
          <Link to="/command" className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#1d3310] hover:underline pt-1">
            <span>View Disaster Command Center</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className="p-4 rounded-xl bg-[#eaf5ec] border border-[#b6d9be] text-[13px] text-[#175424] flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>
          Redaction Active: Only Sponsor-scoped funded allocations and verified ledger/delivery receipts are displayed.
        </span>
      </div>
    </div>
  );
};
