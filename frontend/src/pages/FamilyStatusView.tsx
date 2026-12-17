import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getLocalCases } from '../services/caseService.ts';
import { subscribeStoreUpdates } from '../lib/storeEvents.ts';
import {
  Heart,
  Clock,
  CheckCircle2,
  Phone,
  ArrowLeft,
  MapPin,
  RefreshCw,
} from 'lucide-react';
import { Button } from '../components/ui/Button.tsx';
import { Badge } from '../components/ui/Badge.tsx';

export const FamilyStatusView: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [storeTick, setStoreTick] = useState(0);

  useEffect(() => subscribeStoreUpdates(() => setStoreTick((t) => t + 1)), []);

  const { caseData, summaryStats } = React.useMemo(() => {
    void storeTick;
    const all = getLocalCases();
    const foundCase = all.find((c) => c.case.id === id || c.case.case_uid === id) || null;
    const foundCount = all.filter((c) => c.case.case_type === 'FOUND').length;
    const uniqueLocations = new Set(
      all.map((c) => c.report.found_location).filter(Boolean)
    ).size;
    return {
      caseData: foundCase,
      summaryStats: {
        foundCount,
        uniqueLocations: Math.max(uniqueLocations, 1),
      },
    };
  }, [id, storeTick]);

  if (!caseData) {
    return (
      <div className="max-w-xl mx-auto my-12 p-8 bg-white border border-[#e4e6e2] rounded-2xl text-center space-y-4 shadow-card">
        <h2 className="text-xl font-medium text-[#141814]">Case Not Found</h2>
        <p className="text-xs text-[#646a63]">
          The requested case identifier does not exist in the active shelter registry.
        </p>
        <Button
          variant="brand"
          size="sm"
          onClick={() => navigate('/cases')}
          leftIcon={<ArrowLeft className="w-4 h-4" />}
        >
          Back to Cases Registry
        </Button>
      </div>
    );
  }

  const { case: c, attributes: a } = caseData;

  return (
    <div className="max-w-2xl mx-auto space-y-6 pb-12 font-body">
      <div className="flex items-center justify-between gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => navigate(-1)}
          leftIcon={<ArrowLeft className="w-4 h-4" />}
        >
          Back to Case Record
        </Button>

        <span className="text-xs text-[#646a63] flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5" aria-hidden="true" /> Live Status
        </span>
      </div>

      <div className="bg-white border border-[#e4e6e2] rounded-2xl p-6 sm:p-10 shadow-card space-y-8">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 bg-[#eef3e8] text-[#2d3f18] rounded-xl flex items-center justify-center mx-auto border border-[#c9d7ba]">
            <Heart className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center justify-center gap-2 mb-2 flex-wrap">
              <span className="text-xs font-mono font-semibold text-[#141814] bg-[#f6f7f5] px-2.5 py-1 rounded-md border border-[#e4e6e2]">
                Case #{c.case_uid}
              </span>
              <Badge
                variant={c.status === 'VERIFIED_MATCH' ? 'verified' : c.status === 'POSSIBLE_MATCH' ? 'pending' : 'shade'}
                size="sm"
              >
                {c.status.replace('_', ' ')}
              </Badge>
            </div>
            <h1 className="text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-[#141814] mt-1">
              Case Status: {a.full_name || 'Missing Relative'}
            </h1>
            <p className="text-xs sm:text-sm text-[#646a63] max-w-md mx-auto mt-1.5 leading-relaxed">
              Verified update on active coordination across rescue shelters and hospital registries.
            </p>
          </div>
        </div>

        {c.status === 'VERIFIED_MATCH' ? (
          <div className="p-6 bg-[#eef6f0] border border-[#c3dfc9] rounded-xl text-[#1d5e2c] space-y-4">
            <div className="flex items-center gap-2 font-semibold text-base">
              <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
              Verified Match Confirmed
            </div>
            <p className="text-xs leading-relaxed">
              Relief coordinators have verified that {a.full_name || 'your relative'} is located and safe at a designated relief shelter.
            </p>

            <div className="p-4 bg-white rounded-xl border border-[#c3dfc9] space-y-2 text-xs text-[#141814]">
              <div className="font-semibold text-sm flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#1d5e2c]" aria-hidden="true" /> Current Location & Contact
              </div>
              <div>
                <strong>Relief Center:</strong>{' '}
                {caseData.report.found_location || 'Designated Relief Coordination Desk'}
              </div>
              <div>
                <strong>Coordinating Source:</strong>{' '}
                {caseData.report.referral_info || (caseData.report.source_type ? `${caseData.report.source_type.replace('_', ' ')} Unit` : 'Verified Relief Coordinator')}
              </div>
              <div>
                <strong>Case Tracking UID:</strong>{' '}
                <span className="font-mono font-semibold bg-[#f6f7f5] px-2 py-0.5 rounded border border-[#e4e6e2]">
                  {c.case_uid}
                </span>
              </div>
              <div className="pt-2 border-t border-[#e4e6e2] flex items-center gap-2 text-[#1d5e2c] font-semibold">
                <Phone className="w-4 h-4" aria-hidden="true" /> 24/7 Family Reunion Desk: +91 98765 43210
              </div>
            </div>
          </div>
        ) : c.status === 'POSSIBLE_MATCH' ? (
          <div className="p-6 bg-[#fdf6e7] border border-[#ebd4a4] rounded-xl space-y-4">
            <div className="flex items-center gap-2 font-semibold text-base text-[#855200]">
              <Clock className="w-5 h-5" aria-hidden="true" />
              Potential Match Under Verification
            </div>
            <p className="text-xs text-[#855200] leading-relaxed">
              A candidate survivor in a rescue shelter shares physical characteristics with your report.
            </p>
            <div className="p-4 bg-white rounded-xl border border-[#ebd4a4] text-xs space-y-1">
              <strong className="text-[#141814] font-semibold">Why is verification still pending?</strong>
              <p className="text-[#646a63] leading-relaxed">
                To prevent false hope, an authorized humanitarian officer physically verifies identifying clues before releasing location details.
              </p>
            </div>
          </div>
        ) : (
          <div className="p-6 bg-[#f6f7f5] border border-[#e4e6e2] rounded-xl space-y-2.5">
            <div className="flex items-center gap-2 font-semibold text-base text-[#141814]">
              <RefreshCw className="w-4 h-4 text-[#2d3f18]" aria-hidden="true" />
              Active Search & Continuous Cross-Matching
            </div>
            <p className="text-xs text-[#646a63] leading-relaxed">
              Your report is registered and checked against incoming survivor admissions across field rescue camps and hospitals.
            </p>
          </div>
        )}

        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="p-4 bg-[#f6f7f5] border border-[#e4e6e2] rounded-xl">
            <div className="text-2xl font-medium text-[#141814] tabular-nums">{summaryStats.foundCount}</div>
            <div className="text-[11px] text-[#646a63] mt-1">Shelter Intakes (Registry)</div>
          </div>
          <div className="p-4 bg-[#f6f7f5] border border-[#e4e6e2] rounded-xl">
            <div className="text-2xl font-medium text-[#141814] tabular-nums">{summaryStats.uniqueLocations}</div>
            <div className="text-[11px] text-[#646a63] mt-1">Active Zones</div>
          </div>
          <div className="p-4 bg-[#f6f7f5] border border-[#e4e6e2] rounded-xl">
            <div className="text-2xl font-medium text-[#141814] tabular-nums">Active</div>
            <div className="text-[11px] text-[#646a63] mt-1">Match Sweep</div>
          </div>
        </div>

        <div className="p-5 bg-[#f6f7f5] border border-[#e4e6e2] rounded-xl text-xs space-y-2">
          <div className="font-semibold text-[#141814]">Attributes Tracked in System</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[#646a63]">
            <div>
              Name: <strong className="text-[#141814] font-medium">{a.full_name || '—'}</strong>
            </div>
            <div>
              Age: <strong className="text-[#141814] font-medium">{a.age || '—'} yrs</strong>
            </div>
            <div>
              Clothing: <strong className="text-[#141814] font-medium">{a.clothing || '—'}</strong>
            </div>
            <div>
              Key Clue: <strong className="text-[#141814] font-medium">{a.identifying_clue || '—'}</strong>
            </div>
          </div>
        </div>

        <div className="text-center pt-1">
          <p className="text-xs text-[#646a63] mb-3">
            Have additional photographs or updated clothing details?
          </p>
          <a href="tel:1078" className="inline-flex items-center gap-2">
            <Button variant="brand" size="md" leftIcon={<Phone className="w-4 h-4" />}>
              Call National Disaster Helpline (1078)
            </Button>
          </a>
        </div>
      </div>
    </div>
  );
};
