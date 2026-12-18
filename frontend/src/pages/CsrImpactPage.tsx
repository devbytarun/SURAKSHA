import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Lock, FileCheck2, RotateCcw } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { listDisasters } from '../services/disasterService.ts';
import { getHydratedCsrImpact } from '../services/backendSync.ts';
import { subscribeStoreUpdates } from '../lib/storeEvents.ts';
import { Badge } from '../components/ui/Badge.tsx';
import { Button } from '../components/ui/Button.tsx';

export const CsrImpactPage: React.FC = () => {
  const { profile, switchDemoRole } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [storeTick, setStoreTick] = useState(0);

  const disasterFilter = searchParams.get('disaster') || 'ALL';
  const periodFilter = searchParams.get('period') || 'ALL';

  const updateFilter = (key: 'disaster' | 'period', value: string) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === 'ALL') next.delete(key);
    else next.set(key, value);
    setSearchParams(next, { replace: true });
  };

  useEffect(() => subscribeStoreUpdates(() => setStoreTick((t) => t + 1)), []);

  const disasters = useMemo(() => {
    void storeTick;
    return listDisasters();
  }, [storeTick]);

  const summaries = useMemo(() => {
    void storeTick;
    return getHydratedCsrImpact(profile, {
      disasterId: disasterFilter,
      reportingPeriod: periodFilter,
    });
  }, [profile, disasterFilter, periodFilter, storeTick]);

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

  const hasFilters = disasterFilter !== 'ALL' || periodFilter !== 'ALL';

  return (
    <div className="space-y-4 pb-10 font-body suraksha-enter">
      <details className="rounded-xl border border-[#dadcd2] bg-white p-4">
        <summary className="cursor-pointer font-semibold">CSR demonstration data (fictional)</summary>
        <p className="mt-3 text-sm">Illustrative relief project: Valley Shelter Support. Sample funding: INR 250,000. Sample volunteer service: 120 hours. Sample supplies: 500 kits. These examples are not verified deliveries, receipts, or live impact totals.</p>
      </details>
      {/* Compact Sponsor Header + Inline Disaster / Period Filters */}
      <section className="bg-white border border-[#dadcd2] rounded-xl p-4 sm:p-5 shadow-card space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="brand" size="sm">CSR Sponsor Ledger</Badge>
              <Badge variant="verified" size="sm">
                <Lock className="w-3 h-3" aria-hidden="true" />
                Privacy-Preserving
              </Badge>
              {profile && (
                <Badge variant="outline" size="sm">Role: {profile.role}</Badge>
              )}
            </div>
            <h1 className="text-[22px] sm:text-[25px] font-semibold tracking-[-0.02em] leading-tight text-[#141812]">
              Sponsored Impact &amp; Audit Receipts
            </h1>
            <p className="text-[13px] text-[#586056]">
              Supervisor-approved volunteer hours and independently confirmed physical relief units reconciled strictly to funded projects.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {profile?.role !== 'CSR' && (
              <Button variant="brand" size="sm" onClick={() => void switchDemoRole('CSR')}>
                Switch to CSR Role
              </Button>
            )}
            <select
              aria-label="Filter CSR by disaster"
              value={disasterFilter}
              onChange={(e) => updateFilter('disaster', e.target.value)}
              className="text-[12px] bg-[#f6f5f0] text-[#141812] !min-h-[36px] !py-1 !px-2.5"
            >
              <option value="ALL">All Disasters</option>
              {disasters.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter CSR by reporting period"
              value={periodFilter}
              onChange={(e) => updateFilter('period', e.target.value)}
              className="text-[12px] bg-[#f6f5f0] text-[#141812] !min-h-[36px] !py-1 !px-2.5"
            >
              <option value="ALL">All Periods</option>
              <option value="Q3 2026">Q3 2026</option>
              <option value="Q4 2026">Q4 2026</option>
            </select>
            {hasFilters && (
              <Button
                variant="ghost"
                size="sm"
                className="!min-h-[36px] !px-2.5 text-[12px]"
                onClick={() => {
                  const next = new URLSearchParams(searchParams);
                  next.delete('disaster');
                  next.delete('period');
                  setSearchParams(next, { replace: true });
                }}
                leftIcon={<RotateCcw className="w-3 h-3" />}
              >
                Reset
              </Button>
            )}
          </div>
        </div>
      </section>

      {/* Compact Verified vs Pending 4-Cell Separation Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="bg-white border border-[#b6d9be] rounded-xl px-4 py-3 shadow-card space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-[#586056]">Verified Hours</span>
            <Badge variant="verified" size="sm">Approved</Badge>
          </div>
          <div className="text-[22px] font-semibold text-[#175424] tabular-nums leading-tight">
            {totals.hours} hrs
          </div>
          <p className="text-[11px] text-[#586056]">Supervisor-signed service ledger.</p>
        </div>

        <div className="bg-white border border-[#efc784] rounded-xl px-4 py-3 shadow-card space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-[#586056]">Pending Audit</span>
            <Badge variant="pending" size="sm">Held</Badge>
          </div>
          <div className="text-[22px] font-semibold text-[#8f4f00] tabular-nums leading-tight">
            {totals.pendingAtt} events
          </div>
          <p className="text-[11px] text-[#586056]">Awaiting review (0 hrs credited).</p>
        </div>

        <div className="bg-white border border-[#b8cca3] rounded-xl px-4 py-3 shadow-card space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-[#586056]">Confirmed Relief</span>
            <Badge variant="brand" size="sm">Verified</Badge>
          </div>
          <div className="text-[22px] font-semibold text-[#1d3310] tabular-nums leading-tight">
            {totals.confirmedUnits} units
          </div>
          <p className="text-[11px] text-[#586056]">Confirmed physical delivery receipts.</p>
        </div>

        <div className="bg-white border border-[#dadcd2] rounded-xl px-4 py-3 shadow-card space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-[#586056]">Pending Batches</span>
            <Badge variant="shade" size="sm">Excluded</Badge>
          </div>
          <div className="text-[22px] font-semibold text-[#141812] tabular-nums leading-tight">
            {totals.pendingDeliveries} batches
          </div>
          <p className="text-[11px] text-[#586056]">Excluded until independent sign-off.</p>
        </div>
      </div>

      {/* Funded Project Drill-Down */}
      <div className="space-y-3">
        {summaries.length === 0 ? (
          <div className="bg-white border border-[#dadcd2] rounded-xl p-6 text-center space-y-1.5 shadow-card">
            <h2 className="text-[16px] font-semibold text-[#141812]">
              No sponsor allocations matched your active filter
            </h2>
            <p className="text-[13px] text-[#586056]">
              Switch to the CSR Sponsor or ADMIN evaluation persona above, or clear disaster and period filters.
            </p>
          </div>
        ) : (
          summaries.map((proj) => (
            <div
              key={proj.allocation_id}
              className="bg-white border border-[#dadcd2] rounded-xl p-4 space-y-3 shadow-card"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#e6e7df] pb-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 mb-1">
                    <Badge variant="brand" size="sm">{proj.reporting_period}</Badge>
                    <Badge
                      variant={proj.ngo_verification_status === 'VERIFIED' ? 'verified' : 'pending'}
                      size="sm"
                    >
                      NGO: {proj.ngo_verification_status}
                    </Badge>
                  </div>
                  <h2 className="text-[17px] font-semibold text-[#141812] leading-snug">
                    {proj.project_title}
                  </h2>
                  <div className="text-[12px] text-[#586056] mt-0.5">
                    {proj.disaster_name} - {proj.organization_name} ({proj.sponsor_name})
                  </div>
                </div>

                <div className="flex items-center gap-5 text-[12px] tabular-nums shrink-0 bg-[#f6f5f0] px-3.5 py-2 rounded-lg border border-[#dadcd2]">
                  <div>
                    <div className="text-[#586056]">Approved Hours</div>
                    <div className="text-[17px] font-semibold text-[#175424]">
                      {proj.approved_service_hours} hrs
                    </div>
                  </div>
                  <div>
                    <div className="text-[#586056]">Confirmed Units</div>
                    <div className="text-[17px] font-semibold text-[#141812]">
                      {proj.confirmed_units_delivered}
                    </div>
                  </div>
                </div>
              </div>

              {proj.evidence_receipts.length === 0 ? (
                <div className="px-3.5 py-2.5 rounded-lg bg-[#f6f5f0] border border-[#dadcd2] text-[12px] text-[#586056]">
                  No approved service hours or confirmed relief deliveries logged in this period yet (0 fabricated estimates).
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="text-[12px] font-semibold text-[#141812]">
                    Redacted Verification Receipts ({proj.evidence_receipts.length})
                  </div>
                  {proj.evidence_receipts.map((rec) => (
                    <div
                      key={rec.receipt_id}
                      className="px-3 py-2 rounded-lg bg-[#f6f5f0] border border-[#dadcd2] flex flex-wrap items-center justify-between gap-2 text-[12px]"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-semibold text-[#1d3310]">{rec.receipt_id}</span>{' '}
                        <span className="text-[#363c34]">
                          ({rec.receipt_type}): {rec.summary}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-[#586056] tabular-nums shrink-0">
                        {rec.verified_at.slice(0, 10)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Unified Compact Privacy & Anti-Fabrication Standard */}
      <div className="bg-[#f0efe8] border border-[#dadcd2] rounded-xl p-3.5 grid grid-cols-1 md:grid-cols-2 gap-3 text-[12px] text-[#363c34]">
        <div className="flex items-start gap-2">
          <Lock className="w-4 h-4 text-[#1d3310] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <span className="font-semibold text-[#141812] block">Strict Privacy &amp; Redaction</span>
            Sponsor views exclude survivor identities, minor custody guards, phone numbers, and GPS tracks.
          </div>
        </div>
        <div className="flex items-start gap-2">
          <FileCheck2 className="w-4 h-4 text-[#1d3310] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <span className="font-semibold text-[#141812] block">Zero Fabricated Metrics</span>
            Every number traces strictly to signed supervisor service ledgers or confirmed delivery receipts.
          </div>
        </div>
      </div>
    </div>
  );
};
