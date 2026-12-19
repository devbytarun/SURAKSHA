import React, { useState } from 'react';
import type { MatchResult } from '../../types/index.ts';
import type { FullCaseData } from '../../services/caseService.ts';
import { evaluateChildSafeguards } from '../../lib/anti-trafficking.ts';
import { scoreFaceMatch } from '../../lib/faceRecognition.ts';
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  HelpCircle,
  X,
  FileCheck,
  AlertTriangle,
  ScanFace,
} from 'lucide-react';
import { Button } from '../ui/Button.tsx';
import { Badge } from '../ui/Badge.tsx';

interface SideBySideCompareProps {
  matchResult: MatchResult;
  sourceCase: FullCaseData;
  candidateCase: FullCaseData;
  onClose: () => void;
  onConfirmAction: (
    action: 'VERIFIED' | 'REJECTED' | 'MORE_INFO_NEEDED',
    reason: string,
    guardianIdVerified?: boolean
  ) => void;
}

export const SideBySideCompare: React.FC<SideBySideCompareProps> = ({
  matchResult,
  sourceCase,
  candidateCase,
  onClose,
  onConfirmAction,
}) => {
  const [selectedAction, setSelectedAction] = useState<'VERIFIED' | 'REJECTED' | 'MORE_INFO_NEEDED'>('VERIFIED');
  const [reason, setReason] = useState(
    'Strong multi-attribute alignment on distinct physical scars, clothing clues, and identifiers. Confirmed positive match.'
  );
  const [guardianProofVerified, setGuardianProofVerified] = useState(false);

  const isMinor =
    evaluateChildSafeguards(sourceCase.attributes.age, sourceCase.attributes.approximate_age).isMinor ||
    evaluateChildSafeguards(candidateCase.attributes.age, candidateCase.attributes.approximate_age).isMinor;
  const faceMatch = scoreFaceMatch(sourceCase, candidateCase);

  const rows = [
    {
      label: 'Subject Name',
      source: sourceCase.attributes.full_name || 'Not provided',
      candidate: candidateCase.attributes.full_name || 'Unidentified',
    },
    {
      label: 'Age / Approx Age',
      source: `${sourceCase.attributes.age || 'Unknown'} yrs`,
      candidate: `~${candidateCase.attributes.approximate_age || candidateCase.attributes.age || 'Unknown'} yrs`,
    },
    {
      label: 'Gender',
      source: sourceCase.attributes.gender || 'Unknown',
      candidate: candidateCase.attributes.gender || 'Unknown',
    },
    {
      label: 'Blood Group',
      source: sourceCase.attributes.blood_group || 'Unknown',
      candidate: candidateCase.attributes.blood_group || 'Unknown',
    },
    {
      label: 'Build & Appearance',
      source: `${sourceCase.attributes.build || '—'}, Hair: ${sourceCase.attributes.hair_colour || '—'}`,
      candidate: `${candidateCase.attributes.build || '—'}, Hair: ${candidateCase.attributes.hair_colour || '—'}`,
    },
    {
      label: 'Physical Marks & Scars',
      source: sourceCase.attributes.scars || sourceCase.attributes.birthmarks || 'None noted',
      candidate: candidateCase.attributes.scars || candidateCase.attributes.birthmarks || 'None noted',
    },
    {
      label: 'Clothing Observed',
      source: sourceCase.attributes.clothing || 'None noted',
      candidate: candidateCase.attributes.clothing || 'None noted',
    },
    {
      label: 'Accessories / Items',
      source: sourceCase.attributes.accessories || 'None noted',
      candidate: candidateCase.attributes.accessories || 'None noted',
    },
    {
      label: 'Location / Landmark',
      source: sourceCase.report.found_location || 'Not specified',
      candidate: candidateCase.report.found_location || 'Not specified',
    },
    {
      label: 'Primary Distinguishing Clue',
      source: sourceCase.attributes.identifying_clue || 'None',
      candidate: candidateCase.attributes.identifying_clue || 'None',
      highlight: true,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-[#141814]/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-labelledby="side-compare-title"
    >
      <div className="bg-white border border-[#e4e6e2] rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-dropdown overflow-hidden my-auto">
        <div className="p-5 sm:p-6 bg-[#141814] text-white flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono text-[#c9d7ba]">
              <span>{sourceCase.case.case_uid} (Missing)</span>
              <span>↔</span>
              <span>{candidateCase.case.case_uid} (Found)</span>
            </div>
            <h2 id="side-compare-title" className="text-xl sm:text-2xl font-medium text-white mt-1">
              Side-by-Side Verification Audit
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparison dialog"
            className="p-2 text-white/75 hover:text-white rounded-xl hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-6">
          <div className="p-4 sm:p-5 bg-[#f6f7f5] border border-[#e4e6e2] rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs font-semibold text-[#141814]">
                Algorithmic Confidence Assessment
              </div>
              <p className="text-xs text-[#646a63] mt-1">{matchResult.explanation}</p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <Badge
                variant={
                  matchResult.confidenceTier === 'HIGH'
                    ? 'verified'
                    : matchResult.confidenceTier === 'MEDIUM'
                    ? 'pending'
                    : 'shade'
                }
                size="sm"
              >
                {matchResult.confidenceTier} Confidence
              </Badge>
              <div className="text-right">
                <div className="text-2xl font-medium text-[#141814] tabular-nums">{matchResult.score}%</div>
                <div className="text-[11px] text-[#646a63]">Score</div>
              </div>
            </div>
          </div>

          {(sourceCase.media?.storage_path || candidateCase.media?.storage_path) && (
            <div className="p-4 rounded-xl bg-[#f6f7f5] border border-[#e4e6e2] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#141814]">
                  <ScanFace className="w-4 h-4 text-[#1d3310]" aria-hidden="true" />
                  <span>MILAN Media &amp; Face Recognition Audit</span>
                </div>
                {faceMatch.hasFacePair ? (
                  <Badge variant={faceMatch.faceScore >= 75 ? 'verified' : 'pending'} size="sm">
                    Face Similarity: {faceMatch.faceScore}% (Combined {faceMatch.combinedScore}%)
                  </Badge>
                ) : (
                  <Badge variant="shade" size="sm">Partial Portrait Coverage</Badge>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-lg bg-white border border-[#e4e6e2] flex items-center gap-3">
                  {sourceCase.media?.storage_path ? (
                    <img
                      src={sourceCase.media.storage_path}
                      alt={`Family report portrait for ${sourceCase.case.case_uid}`}
                      width={64}
                      height={64}
                      className="w-16 h-16 rounded-lg object-cover border border-[#dadcd2] shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-lg bg-[#f0efe8] border border-dashed border-[#bfc3b6] flex items-center justify-center text-[10px] text-[#646a63] shrink-0">
                      No Photo
                    </div>
                  )}
                  <div className="min-w-0 text-xs">
                    <div className="font-semibold text-[#141814] truncate">
                      Family Report ({sourceCase.case.case_uid})
                    </div>
                    <div className="text-[11px] text-[#646a63]">
                      Quality: {sourceCase.media?.face_quality ? `${sourceCase.media.face_quality}%` : 'N/A'}
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-white border border-[#e4e6e2] flex items-center gap-3">
                  {candidateCase.media?.storage_path ? (
                    <img
                      src={candidateCase.media.storage_path}
                      alt={`Found intake portrait for ${candidateCase.case.case_uid}`}
                      width={64}
                      height={64}
                      className="w-16 h-16 rounded-lg object-cover border border-[#dadcd2] shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-lg bg-[#f0efe8] border border-dashed border-[#bfc3b6] flex items-center justify-center text-[10px] text-[#646a63] shrink-0">
                      No Photo
                    </div>
                  )}
                  <div className="min-w-0 text-xs">
                    <div className="font-semibold text-[#141814] truncate">
                      {candidateCase.report.source_type || 'NGO'} Intake ({candidateCase.case.case_uid})
                    </div>
                    <div className="text-[11px] text-[#646a63]">
                      Quality: {candidateCase.media?.face_quality ? `${candidateCase.media.face_quality}%` : 'N/A'}
                    </div>
                  </div>
                </div>
              </div>

              {faceMatch.regions && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  {[
                    { label: 'Eye / Brow', val: faceMatch.regions.eyeBrow },
                    { label: 'Mid-Face', val: faceMatch.regions.midFace },
                    { label: 'Jaw Contour', val: faceMatch.regions.jawContour },
                    { label: 'Tone Match', val: faceMatch.regions.toneConsistency },
                  ].map((r) => (
                    <div key={r.label} className="px-2.5 py-1.5 rounded-lg bg-white border border-[#e4e6e2]">
                      <div className="text-[#646a63]">{r.label}</div>
                      <div className="font-mono font-semibold text-[#1d3310] tabular-nums">{r.val}%</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {isMinor && (
            <div className="p-4 rounded-xl bg-[#fdf0f0] border border-[#ebc2c2] text-xs text-[#a32424] space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Anti-Trafficking Child Safeguard Engaged (Minor Under 18)</span>
              </div>
              <p className="leading-relaxed text-[#7c1b1b]">
                National SOP requires verified government ID of the claimant guardian and dual-officer clearance before any minor handover.
              </p>
              <label className="flex items-center gap-2 font-medium pt-1 cursor-pointer select-none text-[#141814]">
                <input
                  type="checkbox"
                  checked={guardianProofVerified}
                  onChange={(e) => setGuardianProofVerified(e.target.checked)}
                  className="rounded border-[#ebc2c2] accent-[#2d3f18]"
                />
                <span>I confirm guardian identity proof and photo alignment have been audited.</span>
              </label>
            </div>
          )}

          <div className="border border-[#e4e6e2] rounded-xl overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#f6f7f5] text-[#646a63] font-medium border-b border-[#e4e6e2]">
                <tr>
                  <th className="p-3.5 w-1/4">Attribute</th>
                  <th className="p-3.5 w-[37.5%] border-l border-r border-[#e4e6e2] text-[#141814]">
                    Family Report ({sourceCase.case.case_uid})
                  </th>
                  <th className="p-3.5 w-[37.5%] text-[#141814]">
                    Rescue Intake ({candidateCase.case.case_uid})
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e4e6e2]">
                {rows.map((r) => (
                  <tr key={r.label} className={r.highlight ? 'bg-[#eef3e8]' : ''}>
                    <td className="p-3.5 font-medium text-[#141814]">{r.label}</td>
                    <td className="p-3.5 text-[#3f453f] border-l border-r border-[#e4e6e2]">{r.source}</td>
                    <td className="p-3.5 text-[#3f453f]">{r.candidate}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-[#f6f7f5] border border-[#e4e6e2] rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-[#141814] flex items-center gap-2">
              <FileCheck className="w-4 h-4 text-[#2d3f18]" aria-hidden="true" />
              Coordinator Verification Decision
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                {
                  id: 'VERIFIED' as const,
                  title: 'Verify Match',
                  sub: 'Confirmed positive reunion',
                  icon: CheckCircle2,
                  activeClass: 'bg-[#2d3f18] text-white border-[#2d3f18]',
                },
                {
                  id: 'REJECTED' as const,
                  title: 'Reject Match',
                  sub: 'False positive candidate',
                  icon: XCircle,
                  activeClass: 'bg-[#a32424] text-white border-[#a32424]',
                },
                {
                  id: 'MORE_INFO_NEEDED' as const,
                  title: 'Request Info',
                  sub: 'Require shelter photo/call',
                  icon: HelpCircle,
                  activeClass: 'bg-[#855200] text-white border-[#855200]',
                },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = selectedAction === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedAction(opt.id)}
                    aria-pressed={active}
                    className={`p-3.5 rounded-xl border text-left transition-colors flex items-center justify-between ${
                      active
                        ? opt.activeClass
                        : 'bg-white hover:bg-[#eceeed] border-[#e4e6e2] text-[#141814]'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-semibold">{opt.title}</div>
                      <div className={`text-[11px] ${active ? 'text-white/80' : 'text-[#646a63]'}`}>
                        {opt.sub}
                      </div>
                    </div>
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </button>
                );
              })}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="audit-reason" className="block text-xs font-medium text-[#3f453f]">
                Evidentiary Audit Justification
              </label>
              <textarea
                id="audit-reason"
                rows={2}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Explain the evidentiary justification for this decision…"
                className="w-full px-3.5 py-2.5 text-xs text-[#141814] border border-[#e4e6e2] rounded-xl bg-white"
              />
            </div>
          </div>
        </div>

        <div className="p-4 bg-white border-t border-[#e4e6e2] flex items-center justify-end gap-3">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="brand"
            size="sm"
            disabled={isMinor && selectedAction === 'VERIFIED' && !guardianProofVerified}
            onClick={() => onConfirmAction(selectedAction, reason, guardianProofVerified)}
            leftIcon={<ShieldCheck className="w-4 h-4" />}
          >
            Confirm Decision in Audit Log
          </Button>
        </div>
      </div>
    </div>
  );
};
