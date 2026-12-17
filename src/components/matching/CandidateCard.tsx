import React from 'react';
import { Link } from 'react-router-dom';
import type { MatchResult } from '../../types/index.ts';
import type { FullCaseData } from '../../services/caseService.ts';
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  ArrowRight,
  User,
  MapPin,
  FileText,
} from 'lucide-react';
import { Button } from '../ui/Button.tsx';
import { Badge } from '../ui/Badge.tsx';

interface CandidateCardProps {
  matchResult: MatchResult;
  sourceCase: FullCaseData;
  candidateCase: FullCaseData;
  onSelectReview: () => void;
  onVerify?: () => void;
  onReject?: () => void;
}

export const CandidateCard: React.FC<CandidateCardProps> = ({
  matchResult,
  sourceCase,
  candidateCase,
  onSelectReview,
  onVerify,
  onReject,
}) => {
  return (
    <div className="bg-white border border-[#e4e6e2] rounded-2xl p-6 sm:p-8 shadow-card space-y-6 font-body">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#e4e6e2] pb-5">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="text-xs font-mono font-semibold text-[#141814] bg-[#f6f7f5] px-2.5 py-1 rounded-lg border border-[#e4e6e2]">
              {sourceCase.case.case_uid} ↔ {candidateCase.case.case_uid}
            </span>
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
          </div>
          <p className="text-xs text-[#646a63] mt-1.5">
            Reconciling missing person report with field rescue admission
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right">
            <div className="text-3xl font-medium text-[#141814] leading-none tabular-nums">
              {matchResult.score}%
            </div>
            <div className="text-[11px] text-[#646a63] mt-0.5">Match Score</div>
          </div>
          <div className="w-16 bg-[#f6f7f5] border border-[#e4e6e2] h-2 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full ${
                matchResult.confidenceTier === 'HIGH'
                  ? 'bg-[#2d3f18]'
                  : matchResult.confidenceTier === 'MEDIUM'
                  ? 'bg-[#855200]'
                  : 'bg-[#8d938b]'
              }`}
              style={{ width: `${matchResult.score}%` }}
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-[#f6f7f5] border border-[#e4e6e2] rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Badge variant="shade" size="sm">Reported Missing</Badge>
            <span className="font-mono text-xs font-semibold text-[#141814]">
              {sourceCase.case.case_uid}
            </span>
          </div>
          <div className="font-medium text-[#141814] text-sm flex items-center gap-1.5 pt-1">
            <User className="w-4 h-4 text-[#646a63]" aria-hidden="true" />
            {sourceCase.attributes.full_name || 'Name Unknown'}
          </div>
          <div className="text-xs text-[#3f453f] space-y-1">
            <div>
              Age: <strong className="text-[#141814]">{sourceCase.attributes.age || 'Unknown'} yrs</strong> · Blood:{' '}
              <strong className="text-[#141814]">{sourceCase.attributes.blood_group || 'Unknown'}</strong>
            </div>
            <div className="flex items-start gap-1 text-[#646a63]">
              <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
              <span className="truncate">{sourceCase.report.found_location || 'Last location not noted'}</span>
            </div>
            <div className="text-[#646a63] truncate">
              Clue: <span className="text-[#141814] font-medium">{sourceCase.attributes.identifying_clue || 'None'}</span>
            </div>
          </div>
        </div>

        <div className="bg-[#eef3e8] border border-[#c9d7ba] rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Badge variant="verified" size="sm">Found / Rescued</Badge>
            <span className="font-mono text-xs font-semibold text-[#141814]">
              {candidateCase.case.case_uid}
            </span>
          </div>
          <div className="font-medium text-[#141814] text-sm flex items-center gap-1.5 pt-1">
            <User className="w-4 h-4 text-[#2d3f18]" aria-hidden="true" />
            {candidateCase.attributes.full_name || 'Unidentified'}
          </div>
          <div className="text-xs text-[#3f453f] space-y-1">
            <div>
              Age: <strong className="text-[#141814]">~{candidateCase.attributes.approximate_age || 'Unknown'} yrs</strong> · Blood:{' '}
              <strong className="text-[#141814]">{candidateCase.attributes.blood_group || 'Unknown'}</strong>
            </div>
            <div className="flex items-start gap-1">
              <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#2d3f18]" aria-hidden="true" />
              <span className="truncate">{candidateCase.report.found_location || 'Shelter location'}</span>
            </div>
            <div className="truncate">
              Clue: <span className="text-[#141814] font-medium">{candidateCase.attributes.identifying_clue || 'None'}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="p-4 bg-[#f6f7f5] border border-[#e4e6e2] rounded-xl space-y-2.5">
        <div className="text-xs font-semibold text-[#141814] flex items-center justify-between gap-2">
          <span>Evidence Analysis</span>
          <span className="text-xs text-[#646a63] font-normal tabular-nums">
            Completeness: {matchResult.dataCompleteness}%
          </span>
        </div>
        <p className="text-xs text-[#3f453f] leading-relaxed">{matchResult.explanation}</p>

        <div className="flex flex-wrap gap-1.5 pt-1">
          {matchResult.matchedFields.map((f) => (
            <span
              key={f.field}
              className="text-[11px] font-medium px-2.5 py-0.5 rounded-full flex items-center gap-1 border bg-[#eef6f0] text-[#1d5e2c] border-[#c3dfc9]"
            >
              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
              {f.field.replace(/_/g, ' ')}: {Math.round(f.score * 100)}%
            </span>
          ))}
          {matchResult.conflictingFields.map((f) => (
            <span
              key={f.field}
              className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[#fdf0f0] text-[#a32424] border border-[#ebc2c2] flex items-center gap-1"
            >
              <XCircle className="w-3 h-3" aria-hidden="true" />
              {f.field.replace(/_/g, ' ')} mismatch
            </span>
          ))}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={onSelectReview}
          rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
        >
          Compare Side-by-Side
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/dossier/${sourceCase.case.id}/${candidateCase.case.id}`} className="flex-1 sm:flex-initial">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<FileText className="w-3.5 h-3.5" />}
              className="w-full"
            >
              Forensic Dossier
            </Button>
          </Link>
          {onReject && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onReject}
              leftIcon={<XCircle className="w-3.5 h-3.5 text-[#a32424]" />}
              className="flex-1 sm:flex-initial text-[#a32424] hover:bg-[#fdf0f0] hover:border-[#ebc2c2]"
            >
              Reject
            </Button>
          )}
          {onVerify && (
            <Button
              type="button"
              variant="brand"
              size="sm"
              onClick={onVerify}
              leftIcon={<ShieldCheck className="w-4 h-4" />}
              className="flex-1 sm:flex-initial"
            >
              Verify Match
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};
