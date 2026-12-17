import React, { useState, useEffect, useMemo } from 'react';
import { getLocalCases, FullCaseData } from '../services/caseService.ts';
import { apiVerifyCaseMatchDecision } from '../services/backendSync.ts';
import { subscribeStoreUpdates } from '../lib/storeEvents.ts';
import { scoreCandidate } from '../lib/matching.ts';
import type { CandidateRow, MatchResult } from '../types/index.ts';
import { CandidateCard } from '../components/matching/CandidateCard.tsx';
import { SideBySideCompare } from '../components/matching/SideBySideCompare.tsx';
import { CheckCircle2, Inbox, ShieldCheck, X } from 'lucide-react';
import { Badge } from '../components/ui/Badge.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { hasPermission } from '../lib/permissions.ts';
import { AccessDenied } from './AccessDenied.tsx';

interface CandidatePair {
  sourceCase: FullCaseData;
  candidateCase: FullCaseData;
  matchResult: MatchResult;
}

export const ReviewPage: React.FC = () => {
  const { profile } = useAuth();
  const [storeTick, setStoreTick] = useState(0);
  const [activeTab, setActiveTab] = useState<'PENDING' | 'VERIFIED'>('PENDING');
  const [selectedPair, setSelectedPair] = useState<CandidatePair | null>(null);
  const [notification, setNotification] = useState<string | null>(null);

  useEffect(() => subscribeStoreUpdates(() => setStoreTick((t) => t + 1)), []);

  const pairs = useMemo<CandidatePair[]>(() => {
    void storeTick;
    if (!hasPermission(profile?.role, 'REVIEW_MATCH')) {
      return [];
    }
    const allCases = getLocalCases();
    const missingCases = allCases.filter((c) => c.case.case_type === 'MISSING');
    const foundCases = allCases.filter((c) => c.case.case_type === 'FOUND');

    const generatedPairs: CandidatePair[] = [];

    missingCases.forEach((missing) => {
      foundCases.forEach((found) => {
        const candidateRow: CandidateRow = {
          report_id: found.report.id,
          case_id: found.case.id,
          case_uid: found.case.case_uid,
          case_type: found.case.case_type,
          found_location: found.report.found_location,
          full_name: found.attributes.full_name,
          alternative_names: found.attributes.alternative_names,
          age: found.attributes.age,
          approximate_age: found.attributes.approximate_age,
          gender: found.attributes.gender,
          blood_group: found.attributes.blood_group,
          height_cm: found.attributes.height_cm,
          weight_kg: found.attributes.weight_kg,
          build: found.attributes.build,
          hair_description: found.attributes.hair_description,
          hair_colour: found.attributes.hair_colour,
          eye_colour: found.attributes.eye_colour,
          skin_description: found.attributes.skin_description,
          birthmarks: found.attributes.birthmarks,
          scars: found.attributes.scars,
          tattoos: found.attributes.tattoos,
          anatomical_features: found.attributes.anatomical_features,
          clothing: found.attributes.clothing,
          footwear: found.attributes.footwear,
          accessories: found.attributes.accessories,
          belongings: found.attributes.belongings,
          identifying_clue: found.attributes.identifying_clue,
          condition_status: found.attributes.condition_status,
        };

        const result = scoreCandidate(missing.attributes, candidateRow, missing.report.found_location);

        if (result.score >= 25) {
          generatedPairs.push({
            sourceCase: missing,
            candidateCase: found,
            matchResult: result,
          });
        }
      });
    });

    generatedPairs.sort((a, b) => b.matchResult.score - a.matchResult.score);
    return generatedPairs;
  }, [profile?.role, storeTick]);

  if (!hasPermission(profile?.role, 'REVIEW_MATCH')) {
    return (
      <AccessDenied
        moduleName="Candidate Review Queue"
        reason="Only authorized verification officers and administrators can access the candidate review queue."
      />
    );
  }

  const handleDecision = async (
    pair: CandidatePair,
    action: 'VERIFIED' | 'REJECTED' | 'MORE_INFO_NEEDED',
    reason: string,
    guardianIdVerified = false
  ) => {
    try {
      await apiVerifyCaseMatchDecision(
        profile,
        pair.sourceCase.case.id,
        pair.candidateCase.case.id,
        action,
        reason,
        guardianIdVerified
      );
      if (action === 'VERIFIED') {
        setNotification(
          `Case pair verified: ${pair.sourceCase.case.case_uid} and ${pair.candidateCase.case.case_uid} are linked.`
        );
      } else if (action === 'REJECTED') {
        setNotification(`Candidate match rejected. Search continues for ${pair.sourceCase.case.case_uid}.`);
      } else {
        setNotification(`Clarification requested for ${pair.sourceCase.case.case_uid}.`);
      }
      setStoreTick((t) => t + 1);
    } catch (err) {
      setNotification(err instanceof Error ? err.message : 'Verification decision blocked.');
    }

    setSelectedPair(null);
    setTimeout(() => setNotification(null), 6000);
  };

  const filteredPairs = pairs.filter((p) => {
    const isVerified =
      p.sourceCase.case.status === 'VERIFIED_MATCH' ||
      p.candidateCase.case.status === 'VERIFIED_MATCH';
    return activeTab === 'VERIFIED' ? isVerified : !isVerified;
  });

  return (
    <div className="space-y-6 pb-12 font-body">
      <div className="bg-white border border-[#e4e6e2] rounded-2xl p-6 sm:p-8 shadow-card flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="verified" size="sm" icon={<ShieldCheck className="w-3 h-3" />}>
              Human Verification Audit
            </Badge>
            <span className="text-xs text-[#646a63]">Deterministic Matching Engine</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-medium text-[#141814] tracking-[-0.02em] mt-2">
            Match Verification Queue
          </h1>
          <p className="text-sm text-[#646a63] mt-1">
            Audit ranked candidate pairs, inspect conflicting attributes, and verify positive reunions.
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-[#f6f7f5] p-1 rounded-xl border border-[#e4e6e2] w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setActiveTab('PENDING')}
            className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors flex-1 sm:flex-initial tabular-nums ${
              activeTab === 'PENDING'
                ? 'bg-[#141814] text-white'
                : 'text-[#3f453f] hover:text-[#141814]'
            }`}
          >
            Pending Review ({pairs.filter((p) => p.sourceCase.case.status !== 'VERIFIED_MATCH').length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('VERIFIED')}
            className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors flex-1 sm:flex-initial tabular-nums ${
              activeTab === 'VERIFIED'
                ? 'bg-[#2d3f18] text-white'
                : 'text-[#3f453f] hover:text-[#141814]'
            }`}
          >
            Verified ({pairs.filter((p) => p.sourceCase.case.status === 'VERIFIED_MATCH').length})
          </button>
        </div>
      </div>

      {notification && (
        <div
          role="status"
          aria-live="polite"
          className="p-4 bg-[#eef6f0] border border-[#c3dfc9] rounded-xl text-xs text-[#1d5e2c] flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{notification}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotification(null)}
            aria-label="Dismiss notification"
            className="text-[#1d5e2c] hover:text-[#141814] p-1 rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {filteredPairs.length > 0 ? (
        <div className="grid grid-cols-1 gap-6">
          {filteredPairs.map((pair) => (
            <CandidateCard
              key={`${pair.sourceCase.case.id}-${pair.candidateCase.case.id}`}
              matchResult={pair.matchResult}
              sourceCase={pair.sourceCase}
              candidateCase={pair.candidateCase}
              onSelectReview={() => setSelectedPair(pair)}
              onVerify={
                pair.sourceCase.case.status !== 'VERIFIED_MATCH'
                  ? () =>
                      handleDecision(
                        pair,
                        'VERIFIED',
                        'Verified positive match based on multi-attribute physical scar and clothing evidence.'
                      )
                  : undefined
              }
              onReject={
                pair.sourceCase.case.status !== 'VERIFIED_MATCH'
                  ? () =>
                      handleDecision(
                        pair,
                        'REJECTED',
                        'Reviewer determined contradictory features.'
                      )
                  : undefined
              }
            />
          ))}
        </div>
      ) : (
        <div className="bg-white border border-[#e4e6e2] rounded-2xl p-14 text-center space-y-3 shadow-card">
          <div className="w-12 h-12 rounded-full bg-[#f6f7f5] text-[#646a63] flex items-center justify-center mx-auto border border-[#e4e6e2]">
            <Inbox className="w-6 h-6" aria-hidden="true" />
          </div>
          <h3 className="text-lg font-medium text-[#141814]">No Candidate Pairs in this Queue</h3>
          <p className="text-xs text-[#646a63] max-w-sm mx-auto">
            All candidates in this category have been processed, or no pairs exceed the 25% coarse similarity threshold.
          </p>
        </div>
      )}

      {selectedPair && (
        <SideBySideCompare
          matchResult={selectedPair.matchResult}
          sourceCase={selectedPair.sourceCase}
          candidateCase={selectedPair.candidateCase}
          onClose={() => setSelectedPair(null)}
          onConfirmAction={(action, reason, guardianIdVerified) =>
            handleDecision(selectedPair, action, reason, Boolean(guardianIdVerified))
          }
        />
      )}
    </div>
  );
};
