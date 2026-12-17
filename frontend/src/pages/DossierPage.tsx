import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { getLocalCases } from '../services/caseService.ts';
import { subscribeStoreUpdates } from '../lib/storeEvents.ts';
import { scoreCandidate } from '../lib/matching.ts';
import { generateVerificationDossier } from '../lib/dossier.ts';
import type { VerificationDossier, DiscrepancyAlert } from '../lib/dossier.ts';
import type { CandidateRow, FieldComparison } from '../types/index.ts';
import {
  ShieldCheck,
  AlertTriangle,
  AlertOctagon,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Printer,
  Download,
  ArrowLeft,
  Clock,
  TrendingUp,
  Lock,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { Button } from '../components/ui/Button.tsx';
import { Badge } from '../components/ui/Badge.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { hasPermission } from '../lib/permissions.ts';
import { AccessDenied } from './AccessDenied.tsx';

const ScoreGauge: React.FC<{ score: number; size?: number }> = ({ score, size = 136 }) => {
  const [animatedScore, setAnimatedScore] = useState(0);
  const radius = (size - 16) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (circumference * animatedScore) / 100;

  useEffect(() => {
    const timer = setTimeout(() => setAnimatedScore(score), 100);
    return () => clearTimeout(timer);
  }, [score]);

  const color = score >= 75 ? '#2d3f18' : score >= 50 ? '#855200' : '#a32424';

  return (
    <div className="relative flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#eceeed" strokeWidth="7" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          style={{ transition: 'stroke-dashoffset 800ms var(--ease-out)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-medium text-[#141814] tabular-nums">{animatedScore}</span>
        <span className="text-[11px] text-[#646a63]">/ 100</span>
      </div>
    </div>
  );
};

const EvidenceBar: React.FC<{ field: FieldComparison }> = ({ field }) => {
  const pct = Math.round(field.score * 100);
  const barColor =
    field.status === 'match'
      ? 'bg-[#2d3f18]'
      : field.status === 'partial'
      ? 'bg-[#855200]'
      : field.status === 'mismatch'
      ? 'bg-[#a32424]'
      : 'bg-[#8d938b]';
  const textColor =
    field.status === 'match'
      ? 'text-[#1d5e2c]'
      : field.status === 'partial'
      ? 'text-[#855200]'
      : field.status === 'mismatch'
      ? 'text-[#a32424]'
      : 'text-[#646a63]';
  const StatusIcon =
    field.status === 'match'
      ? CheckCircle2
      : field.status === 'partial'
      ? AlertTriangle
      : field.status === 'mismatch'
      ? XCircle
      : HelpCircle;

  return (
    <div className="p-3.5 rounded-xl border-b border-[#e4e6e2] last:border-b-0 space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          <StatusIcon className={`w-3.5 h-3.5 ${textColor} shrink-0`} aria-hidden="true" />
          <span className="font-medium text-[#141814] capitalize">
            {field.field.replace(/_/g, ' ')}
          </span>
        </div>
        <span className={`font-mono text-xs font-semibold tabular-nums ${textColor}`}>{pct}%</span>
      </div>
      <div className="h-2 bg-[#f6f7f5] rounded-full overflow-hidden border border-[#e4e6e2]">
        <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
      </div>
      {(field.sourceValue || field.candidateValue) && (
        <div className="flex items-center justify-between text-[11px] text-[#646a63] pt-0.5 gap-3">
          <span className="truncate max-w-[48%]">Source: {field.sourceValue || '—'}</span>
          <span className="truncate max-w-[48%] text-right">Candidate: {field.candidateValue || '—'}</span>
        </div>
      )}
    </div>
  );
};

const AlertCard: React.FC<{ alert: DiscrepancyAlert }> = ({ alert }) => {
  const isCritical = alert.severity === 'CRITICAL_CONFLICT';
  const isGap = alert.severity === 'DATA_GAP';

  return (
    <div
      className={`p-4 rounded-xl border ${
        isCritical
          ? 'bg-[#fdf0f0] border-[#ebc2c2]'
          : isGap
          ? 'bg-[#f6f7f5] border-[#e4e6e2]'
          : 'bg-[#fdf6e7] border-[#ebd4a4]'
      }`}
    >
      <div className="flex items-start gap-3">
        <div
          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
            isCritical
              ? 'bg-white text-[#a32424] border border-[#ebc2c2]'
              : isGap
              ? 'bg-white text-[#646a63] border border-[#e4e6e2]'
              : 'bg-white text-[#855200] border border-[#ebd4a4]'
          }`}
        >
          {isCritical ? (
            <AlertOctagon className="w-4 h-4" aria-hidden="true" />
          ) : isGap ? (
            <HelpCircle className="w-4 h-4" aria-hidden="true" />
          ) : (
            <AlertTriangle className="w-4 h-4" aria-hidden="true" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <Badge variant={isCritical ? 'critical' : isGap ? 'shade' : 'pending'} size="sm">
              {alert.severity.replace(/_/g, ' ')}
            </Badge>
            <span className="text-[11px] text-[#646a63]">{alert.field}</span>
          </div>
          <h4 className="text-sm font-medium text-[#141814]">{alert.title}</h4>
          <p className="text-xs text-[#3f453f] mt-1 leading-relaxed">{alert.description}</p>
          {(alert.sourceValue || alert.candidateValue) && (
            <div className="flex flex-wrap items-center gap-2 mt-2 text-xs">
              {alert.sourceValue && (
                <span className="text-[11px] bg-white px-2 py-0.5 rounded-md border border-[#e4e6e2] text-[#3f453f]">
                  Source: <strong className="text-[#141814] font-medium">{alert.sourceValue}</strong>
                </span>
              )}
              {alert.candidateValue && (
                <span className="text-[11px] bg-white px-2 py-0.5 rounded-md border border-[#e4e6e2] text-[#3f453f]">
                  Candidate: <strong className="text-[#141814] font-medium">{alert.candidateValue}</strong>
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const DossierPage: React.FC = () => {
  const { sourceId, candidateId } = useParams<{ sourceId: string; candidateId: string }>();
  const { profile } = useAuth();
  const [dossier, setDossier] = useState<VerificationDossier | null>(null);
  const [showRawDossier, setShowRawDossier] = useState(false);
  const [storeTick, setStoreTick] = useState(0);

  useEffect(() => subscribeStoreUpdates(() => setStoreTick((t) => t + 1)), []);

  useEffect(() => {
    void storeTick;
    const allCases = getLocalCases();
    const sourceCase = sourceId
      ? allCases.find((c) => c.case.id === sourceId)
      : allCases.find((c) => c.case.case_type === 'MISSING' && c.case.status === 'POSSIBLE_MATCH');
    const candidateCase = candidateId
      ? allCases.find((c) => c.case.id === candidateId)
      : allCases.find((c) => c.case.case_type === 'FOUND' && c.case.status === 'POSSIBLE_MATCH');

    if (!sourceCase || !candidateCase) return;

    const candidateRow: CandidateRow = {
      report_id: candidateCase.report.id,
      case_id: candidateCase.case.id,
      case_uid: candidateCase.case.case_uid,
      case_type: candidateCase.case.case_type,
      found_location: candidateCase.report.found_location,
      full_name: candidateCase.attributes.full_name,
      alternative_names: candidateCase.attributes.alternative_names,
      age: candidateCase.attributes.age,
      approximate_age: candidateCase.attributes.approximate_age,
      gender: candidateCase.attributes.gender,
      blood_group: candidateCase.attributes.blood_group,
      height_cm: candidateCase.attributes.height_cm,
      weight_kg: candidateCase.attributes.weight_kg,
      build: candidateCase.attributes.build,
      hair_description: candidateCase.attributes.hair_description,
      hair_colour: candidateCase.attributes.hair_colour,
      eye_colour: candidateCase.attributes.eye_colour,
      skin_description: candidateCase.attributes.skin_description,
      birthmarks: candidateCase.attributes.birthmarks,
      scars: candidateCase.attributes.scars,
      tattoos: candidateCase.attributes.tattoos,
      anatomical_features: candidateCase.attributes.anatomical_features,
      clothing: candidateCase.attributes.clothing,
      footwear: candidateCase.attributes.footwear,
      accessories: candidateCase.attributes.accessories,
      belongings: candidateCase.attributes.belongings,
      identifying_clue: candidateCase.attributes.identifying_clue,
      condition_status: candidateCase.attributes.condition_status,
    };

    const matchResult = scoreCandidate(sourceCase.attributes, candidateRow, sourceCase.report.found_location);
    const generatedDossier = generateVerificationDossier(
      matchResult,
      sourceCase.case.case_uid || sourceCase.case.id,
      candidateCase.case.case_uid || candidateCase.case.id
    );

    setDossier(generatedDossier);
  }, [sourceId, candidateId, storeTick]);

  if (!hasPermission(profile?.role, 'VIEW_FORENSIC_DOSSIER')) {
    return (
      <AccessDenied
        moduleName="Forensic Verification Dossier"
        reason="Forensic similarity dossiers and algorithmic matrices are restricted to verification reviewers and system administrators."
      />
    );
  }

  const handlePrint = () => {
    if (!dossier) return;
    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(
      `<pre style="font-family:monospace;font-size:12px;white-space:pre-wrap;max-width:800px;margin:40px auto;">${dossier.officialDossierText}</pre>`
    );
    w.document.title = 'Suraksha Verification Dossier';
    w.document.close();
    w.print();
  };

  const handleDownload = () => {
    if (!dossier) return;
    const blob = new Blob([dossier.officialDossierText], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Suraksha_Dossier_${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!dossier) {
    return (
      <div className="max-w-3xl mx-auto py-16 text-center space-y-4">
        <div className="w-14 h-14 bg-[#f6f7f5] border border-[#e4e6e2] rounded-2xl flex items-center justify-center mx-auto">
          <ShieldCheck className="w-7 h-7 text-[#2d3f18]" aria-hidden="true" />
        </div>
        <h2 className="text-xl font-medium text-[#141814]">Generating Forensic Dossier…</h2>
        <p className="text-sm text-[#646a63]">Retrieving case records and calculating attribute matrix.</p>
      </div>
    );
  }

  const recConfig =
    dossier.recommendation === 'APPROVE_RECOMMENDED'
      ? {
          bg: 'bg-[#eef6f0]',
          border: 'border-[#c3dfc9]',
          text: 'text-[#1d5e2c]',
          badgeText: 'Recommended for Approval',
          icon: CheckCircle2,
        }
      : dossier.recommendation === 'REJECT_RECOMMENDED'
      ? {
          bg: 'bg-[#fdf0f0]',
          border: 'border-[#ebc2c2]',
          text: 'text-[#a32424]',
          badgeText: 'Reject Recommended',
          icon: XCircle,
        }
      : {
          bg: 'bg-[#fdf6e7]',
          border: 'border-[#ebd4a4]',
          text: 'text-[#855200]',
          badgeText: 'Manual Review Required',
          icon: Clock,
        };

  const RecIcon = recConfig.icon;
  const criticalCount = dossier.discrepancyAlerts.filter((a) => a.severity === 'CRITICAL_CONFLICT').length;
  const benignCount = dossier.discrepancyAlerts.filter((a) => a.severity === 'BENIGN_VARIATION').length;
  const gapCount = dossier.discrepancyAlerts.filter((a) => a.severity === 'DATA_GAP').length;

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12 text-[#3f453f] font-body">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/review"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#646a63] hover:text-[#141814]"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to Match Review Queue</span>
        </Link>
        <div className="text-xs font-mono text-[#646a63]">
          <strong className="text-[#141814]">{dossier.sourceCaseId}</strong> ↔{' '}
          <strong className="text-[#141814]">{dossier.candidateCaseId}</strong>
        </div>
      </div>

      <div className="bg-white border border-[#e4e6e2] rounded-2xl p-6 sm:p-8 shadow-card space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#e4e6e2] gap-2">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#2d3f18]" aria-hidden="true" />
            <h1 className="text-xl sm:text-2xl font-medium tracking-[-0.02em] text-[#141814]">
              Forensic Verification Dossier
            </h1>
          </div>
          <Badge variant="shade" size="sm">
            Simulation Drill Data
          </Badge>
        </div>

        <div className="flex flex-col lg:flex-row items-center gap-8">
          <ScoreGauge score={dossier.score} />

          <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-3 w-full">
            <div className="p-3.5 bg-[#f6f7f5] rounded-xl border border-[#e4e6e2] text-center">
              <div className="text-[11px] text-[#646a63] mb-1">Confidence</div>
              <div
                className={`text-lg font-medium ${
                  dossier.confidenceTier === 'HIGH'
                    ? 'text-[#1d5e2c]'
                    : dossier.confidenceTier === 'MEDIUM'
                    ? 'text-[#855200]'
                    : 'text-[#a32424]'
                }`}
              >
                {dossier.confidenceTier}
              </div>
            </div>

            <div className="p-3.5 bg-[#f6f7f5] rounded-xl border border-[#e4e6e2] text-center">
              <div className="text-[11px] text-[#646a63] mb-1">Completeness</div>
              <div className="text-lg font-medium text-[#141814] tabular-nums">{dossier.dataCompleteness}%</div>
            </div>

            <div className="p-3.5 bg-[#f6f7f5] rounded-xl border border-[#e4e6e2] text-center">
              <div className="text-[11px] text-[#646a63] mb-1">Evidence Fields</div>
              <div className="text-lg font-medium text-[#141814] tabular-nums">
                {dossier.evidenceBreakdown.matched.length + dossier.evidenceBreakdown.conflicting.length}
              </div>
            </div>

            <div className="p-3.5 bg-[#f6f7f5] rounded-xl border border-[#e4e6e2] text-center">
              <div className="text-[11px] text-[#646a63] mb-1">Alerts</div>
              <div className="text-lg font-medium text-[#141814] tabular-nums">{dossier.discrepancyAlerts.length}</div>
            </div>
          </div>
        </div>

        <div className={`p-4 rounded-xl border ${recConfig.bg} ${recConfig.border} flex items-start gap-3`}>
          <RecIcon className={`w-5 h-5 ${recConfig.text} shrink-0 mt-0.5`} aria-hidden="true" />
          <div className="flex-1">
            <strong className={`text-sm font-semibold ${recConfig.text}`}>{recConfig.badgeText}</strong>
            <p className="text-xs text-[#3f453f] mt-0.5 leading-relaxed">{dossier.summaryRationale}</p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between pt-4 border-t border-[#e4e6e2] gap-3">
          <div className="text-xs text-[#646a63] tabular-nums">
            Generated: {new Date(dossier.generatedAt).toLocaleString()}
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Button
              variant="secondary"
              size="sm"
              onClick={handlePrint}
              leftIcon={<Printer className="w-3.5 h-3.5" />}
              className="flex-1 sm:flex-none"
            >
              Print Dossier
            </Button>
            <Button
              variant="brand"
              size="sm"
              onClick={handleDownload}
              leftIcon={<Download className="w-3.5 h-3.5" />}
              className="flex-1 sm:flex-none"
            >
              Download (.txt)
            </Button>
          </div>
        </div>
      </div>

      <div className="bg-white border border-[#e4e6e2] rounded-2xl p-6 sm:p-8 shadow-card space-y-4">
        <div className="flex flex-wrap items-center justify-between pb-3 border-b border-[#e4e6e2] gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#2d3f18]" aria-hidden="true" />
            <h2 className="text-base font-medium text-[#141814]">Deterministic Evidence Matrix</h2>
          </div>
          <span className="text-xs text-[#646a63] tabular-nums">
            {dossier.evidenceBreakdown.matched.length} matched · {dossier.evidenceBreakdown.conflicting.length} conflicting ·{' '}
            {dossier.evidenceBreakdown.missing.length} data gaps
          </span>
        </div>

        <div>
          {[...dossier.evidenceBreakdown.matched, ...dossier.evidenceBreakdown.conflicting]
            .sort((a, b) => b.score - a.score)
            .map((field, idx) => (
              <EvidenceBar key={idx} field={field} />
            ))}
        </div>

        {dossier.evidenceBreakdown.missing.length > 0 && (
          <div className="mt-4 pt-4 border-t border-[#e4e6e2] space-y-2">
            <div className="text-xs font-medium text-[#646a63]">
              Unavailable Fields (Weight Redistributed):
            </div>
            <div className="flex flex-wrap gap-1.5">
              {dossier.evidenceBreakdown.missing.map((f) => (
                <span
                  key={f}
                  className="text-xs px-2.5 py-1 bg-[#f6f7f5] text-[#3f453f] rounded-md border border-[#e4e6e2]"
                >
                  {f.replace(/_/g, ' ')}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {dossier.discrepancyAlerts.length > 0 && (
        <div className="bg-white border border-[#e4e6e2] rounded-2xl p-6 sm:p-8 shadow-card space-y-4">
          <div className="flex flex-wrap items-center justify-between pb-3 border-b border-[#e4e6e2] gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#855200]" aria-hidden="true" />
              <h2 className="text-base font-medium text-[#141814]">Investigation Alerts & Safeguard Gates</h2>
            </div>
            <div className="flex items-center gap-2">
              {criticalCount > 0 && <Badge variant="critical" size="sm">{criticalCount} Critical</Badge>}
              {benignCount > 0 && <Badge variant="pending" size="sm">{benignCount} Benign</Badge>}
              {gapCount > 0 && <Badge variant="shade" size="sm">{gapCount} Gaps</Badge>}
            </div>
          </div>
          <div className="space-y-3">
            {dossier.discrepancyAlerts.map((alert, idx) => (
              <AlertCard key={idx} alert={alert} />
            ))}
          </div>
        </div>
      )}

      <div className="bg-white border border-[#e4e6e2] rounded-2xl p-6 sm:p-8 shadow-card space-y-4">
        <button
          type="button"
          onClick={() => setShowRawDossier(!showRawDossier)}
          className="flex items-center justify-between w-full text-left"
          aria-expanded={showRawDossier}
        >
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#2d3f18]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-[#141814]">
              Official Handover Certificate & Forensic Audit Log
            </h3>
          </div>
          <span className="text-xs text-[#646a63] flex items-center gap-1">
            {showRawDossier ? (
              <>
                Collapse <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              </>
            ) : (
              <>
                Expand Raw Certificate <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              </>
            )}
          </span>
        </button>

        {showRawDossier && (
          <pre className="p-4 bg-[#141814] text-[#eceeed] rounded-xl text-[11px] font-mono leading-relaxed whitespace-pre-wrap max-h-[500px] overflow-auto">
            {dossier.officialDossierText}
          </pre>
        )}
      </div>
    </div>
  );
};
