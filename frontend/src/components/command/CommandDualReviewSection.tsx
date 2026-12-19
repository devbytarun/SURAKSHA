import React, { useMemo, useRef, useState } from 'react';
import {
  FileText,
  ScanFace,
  ShieldCheck,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Search,
} from 'lucide-react';
import type { CandidateRow, MatchResult, Profile } from '../../types/index.ts';
import type { FullCaseData } from '../../services/caseService.ts';
import { scoreCandidate } from '../../lib/matching.ts';
import {
  compareFaceDescriptors,
  extractFaceDescriptorFromDataUrl,
  extractFaceDescriptorFromFile,
  scoreFaceMatch,
  buildDemoPortraitSvg,
  type FaceMatchResult,
} from '../../lib/faceRecognition.ts';
import { apiRequest, canUseBackendApi, getAuthToken } from '../../lib/apiClient.ts';
import { apiVerifyCaseMatchDecision } from '../../services/backendSync.ts';
import { SideBySideCompare } from '../matching/SideBySideCompare.tsx';
import { Badge } from '../ui/Badge.tsx';
import { Button } from '../ui/Button.tsx';

interface CommandDualReviewSectionProps {
  profile: Profile | null;
  cases: FullCaseData[];
  canDecide: boolean;
  onDecisionCompleted: (message: string) => void;
  onSwitchToAdmin: () => Promise<void>;
}

interface ReportPairItem {
  sourceCase: FullCaseData;
  candidateCase: FullCaseData;
  matchResult: MatchResult;
  faceMatch: FaceMatchResult;
}

interface FaceScanMatch {
  bundle: FullCaseData;
  faceScore: number;
  eyeBrow: number;
  midFace: number;
  jawContour: number;
}

function toCandidateRow(found: FullCaseData): CandidateRow {
  return {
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
}

export const CommandDualReviewSection: React.FC<CommandDualReviewSectionProps> = ({
  profile,
  cases,
  canDecide,
  onDecisionCompleted,
  onSwitchToAdmin,
}) => {
  const [selectedPair, setSelectedPair] = useState<ReportPairItem | null>(null);
  const [scanPreviewUrl, setScanPreviewUrl] = useState<string | null>(null);
  const [scanResults, setScanResults] = useState<FaceScanMatch[] | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const { reportPairs, facePairs } = useMemo(() => {
    const missingCases = cases.filter((c) => c.case.case_type === 'MISSING');
    const foundCases = cases.filter((c) => c.case.case_type === 'FOUND');

    const rPairs: ReportPairItem[] = [];
    const fPairs: ReportPairItem[] = [];

    for (const missing of missingCases) {
      for (const found of foundCases) {
        const matchResult = scoreCandidate(
          missing.attributes,
          toCandidateRow(found),
          missing.report.found_location
        );
        const faceMatch = scoreFaceMatch(missing, found);
        const item: ReportPairItem = {
          sourceCase: missing,
          candidateCase: found,
          matchResult,
          faceMatch,
        };
        if (matchResult.score >= 25) {
          rPairs.push(item);
        }
        if (faceMatch.hasFacePair) {
          fPairs.push(item);
        }
      }
    }

    rPairs.sort((a, b) => b.matchResult.score - a.matchResult.score);
    fPairs.sort((a, b) => b.faceMatch.faceScore - a.faceMatch.faceScore);
    return { reportPairs: rPairs, facePairs: fPairs };
  }, [cases]);

  const runFaceScan = async (dataUrl: string, descriptor: number[]) => {
    setScanPreviewUrl(dataUrl);
    setScanError(null);
    setScanning(true);
    try {
      if (canUseBackendApi() && getAuthToken() && canDecide) {
        const res = await apiRequest<{
          matches: Array<{
            case: FullCaseData['case'];
            report: FullCaseData['report'];
            attributes: FullCaseData['attributes'];
            media?: FullCaseData['media'];
            face_score: number;
            regions?: { eye_brow: number; mid_face: number; jaw_contour: number };
          }>;
        }>('/api/cases/face-search', {
          method: 'POST',
          body: JSON.stringify({ face_descriptor: descriptor }),
        });

        setScanResults(
          (res.matches || []).map((m) => ({
            bundle: {
              case: m.case,
              report: m.report,
              attributes: m.attributes,
              media: m.media ?? null,
            },
            faceScore: m.face_score,
            eyeBrow: m.regions?.eye_brow ?? m.face_score,
            midFace: m.regions?.mid_face ?? m.face_score,
            jawContour: m.regions?.jaw_contour ?? m.face_score,
          }))
        );
        return;
      }

      const localMatches: FaceScanMatch[] = [];
      for (const item of cases) {
        if (!item.media?.face_descriptor?.length) continue;
        const cmp = compareFaceDescriptors(descriptor, item.media.face_descriptor);
        if (!cmp) continue;
        localMatches.push({
          bundle: item,
          faceScore: cmp.faceScore,
          eyeBrow: cmp.regions.eyeBrow,
          midFace: cmp.regions.midFace,
          jawContour: cmp.regions.jawContour,
        });
      }
      localMatches.sort((a, b) => b.faceScore - a.faceScore);
      setScanResults(localMatches);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Face database scan failed.');
    } finally {
      setScanning(false);
    }
  };

  const handleScanFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const extracted = await extractFaceDescriptorFromFile(file);
      await runFaceScan(extracted.compressedDataUrl, extracted.descriptor);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Unable to analyze portrait.');
    }
  };

  const handleScanSample = async () => {
    const sampleUrl = buildDemoPortraitSvg('QUERY-FACE', '#1d3310', '#b91c1c', '#1c1917');
    const extracted = await extractFaceDescriptorFromDataUrl(sampleUrl);
    await runFaceScan(extracted.compressedDataUrl, extracted.descriptor);
  };

  const handleConfirmDecision = async (
    action: 'VERIFIED' | 'REJECTED' | 'MORE_INFO_NEEDED',
    reason: string,
    guardianIdVerified = false
  ) => {
    if (!selectedPair) return;
    const res = await apiVerifyCaseMatchDecision(
      profile,
      selectedPair.sourceCase.case.id,
      selectedPair.candidateCase.case.id,
      action,
      reason,
      guardianIdVerified
    );
    const uidA = selectedPair.sourceCase.case.case_uid || selectedPair.sourceCase.case.id;
    const uidB = selectedPair.candidateCase.case.case_uid || selectedPair.candidateCase.case.id;
    setSelectedPair(null);
    onDecisionCompleted(`Verification decision (${res.caseStatus}) recorded for ${uidA} and ${uidB}.`);
  };

  return (
    <div className="space-y-4">
      {!canDecide && (
        <div className="p-3.5 rounded-xl bg-[#fef5e7] border border-[#efc784] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[12px] text-[#8f4f00]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              Inspecting Command Dual Review in read-only mode. Switch to <strong>ADMIN</strong> or <strong>REVIEWER</strong> to record binding match approvals.
            </span>
          </div>
          <Button variant="brand" size="sm" onClick={() => void onSwitchToAdmin()}>
            Switch to ADMIN Role
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
        {/* SECTION 1: FAMILY VS NGO REPORT REVIEW */}
        <section className="bg-white border border-[#dadcd2] rounded-xl p-4 sm:p-5 shadow-card space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-[15px] font-semibold text-[#141812]">
                <FileText className="w-4 h-4 text-[#1d3310]" aria-hidden="true" />
                <span>Review 1: Family vs NGO / Field Reports ({reportPairs.length})</span>
              </div>
              <p className="text-[12px] text-[#586056]">
                Deterministic comparison of Missing Person family filings against NGO &amp; Hospital found survivor reports.
              </p>
            </div>
            <Badge variant="brand" size="sm">Attribute Matrix</Badge>
          </div>

          {reportPairs.length === 0 ? (
            <div className="p-4 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] text-[12px] text-[#586056]">
              No attribute match candidates above threshold yet.
            </div>
          ) : (
            <div className="divide-y divide-[#e6e7df] border border-[#dadcd2] rounded-xl overflow-hidden">
              {reportPairs.map((pair) => {
                const isVerified =
                  pair.sourceCase.case.status === 'VERIFIED_MATCH' ||
                  pair.candidateCase.case.status === 'VERIFIED_MATCH';
                const isMinor =
                  (pair.sourceCase.attributes.age ?? pair.sourceCase.attributes.approximate_age ?? 99) < 18 ||
                  (pair.candidateCase.attributes.approximate_age ?? 99) < 18;

                return (
                  <div
                    key={`${pair.sourceCase.case.id}-${pair.candidateCase.case.id}`}
                    className="p-3.5 bg-white space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                        <span className="px-2 py-0.5 rounded bg-[#f6f5f0] border border-[#dadcd2] text-[#141812] font-semibold">
                          {pair.sourceCase.case.case_uid} (FAMILY / MISSING)
                        </span>
                        <span className="text-[#586056]">vs</span>
                        <span className="px-2 py-0.5 rounded bg-[#ebf1e3] border border-[#b8cca3] text-[#1d3310] font-semibold">
                          {pair.candidateCase.case.case_uid} ({pair.candidateCase.report.source_type || 'NGO'})
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {isMinor && <Badge variant="critical" size="sm">Minor Guard</Badge>}
                        <Badge variant={isVerified ? 'verified' : 'pending'} size="sm">
                          {pair.matchResult.score}% · {isVerified ? 'VERIFIED' : pair.matchResult.confidenceTier}
                        </Badge>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[12px]">
                      <div className="p-2.5 rounded-lg bg-[#f6f5f0] border border-[#e6e7df]">
                        <div className="font-semibold text-[#141812]">
                          {pair.sourceCase.attributes.full_name || 'Named Missing Filing'}
                        </div>
                        <div className="text-[11px] text-[#586056] truncate">
                          Clue: {pair.sourceCase.attributes.identifying_clue || pair.sourceCase.attributes.scars || 'Not specified'}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[#f6f5f0] border border-[#e6e7df]">
                        <div className="font-semibold text-[#141812]">
                          {pair.candidateCase.attributes.full_name || 'Unidentified Survivor'}
                        </div>
                        <div className="text-[11px] text-[#586056] truncate">
                          Location: {pair.candidateCase.report.found_location || 'Camp Intake'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-[11px] text-[#586056] truncate">
                        {pair.matchResult.explanation}
                      </span>
                      {canDecide && (
                        <Button
                          variant={isVerified ? 'secondary' : 'brand'}
                          size="sm"
                          onClick={() => setSelectedPair(pair)}
                          leftIcon={<ShieldCheck className="w-3.5 h-3.5" />}
                          className="shrink-0"
                        >
                          {isVerified ? 'Audit Record' : 'Review & Decide'}
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* SECTION 2: FACE RECOGNITION REPORT REVIEW (MILAN MEDIA DATABASE) */}
        <section className="bg-white border border-[#dadcd2] rounded-xl p-4 sm:p-5 shadow-card space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-[15px] font-semibold text-[#141812]">
                <ScanFace className="w-4 h-4 text-[#1d3310]" aria-hidden="true" />
                <span>Review 2: Face Recognition Reports ({facePairs.length})</span>
              </div>
              <p className="text-[12px] text-[#586056]">
                MILAN media biometric comparison matching family portraits against shelter &amp; hospital inpatient photos.
              </p>
            </div>
            <Badge variant="verified" size="sm">64-D Biometric</Badge>
          </div>

          {/* Instant Face Query Scanner */}
          <div className="p-3 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[12px] font-semibold text-[#141812] flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5 text-[#1d3310]" aria-hidden="true" />
                <span>Query MILAN Face Database</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  onChange={handleScanFile}
                  className="hidden"
                  aria-label="Scan photo against MILAN face database"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  isLoading={scanning}
                  onClick={() => fileRef.current?.click()}
                  leftIcon={<Upload className="w-3.5 h-3.5" />}
                >
                  Upload &amp; Match Photo
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleScanSample()}
                >
                  Scan Sample Portrait
                </Button>
              </div>
            </div>

            {scanError && (
              <div className="text-[11px] text-[#a32020]">{scanError}</div>
            )}

            {scanResults && (
              <div className="p-2.5 rounded-lg bg-white border border-[#dadcd2] space-y-2">
                <div className="flex items-center gap-2.5">
                  {scanPreviewUrl && (
                    <img
                      src={scanPreviewUrl}
                      alt="Face scan query preview"
                      width={40}
                      height={40}
                      className="w-10 h-10 rounded-lg object-cover border border-[#dadcd2]"
                    />
                  )}
                  <div className="text-[11px] text-[#363c34]">
                    Scanned <strong>{scanResults.length}</strong> consented MILAN media portraits:
                  </div>
                </div>
                <div className="space-y-1.5">
                  {scanResults.slice(0, 3).map((m) => (
                    <div
                      key={m.bundle.case.id}
                      className="flex items-center justify-between gap-2 text-[11px] px-2.5 py-1.5 rounded bg-[#f6f5f0] border border-[#e6e7df]"
                    >
                      <span className="font-mono font-semibold text-[#141812] truncate">
                        {m.bundle.case.case_uid} - {m.bundle.attributes.full_name || 'Unidentified'} ({m.bundle.report.source_type})
                      </span>
                      <Badge variant={m.faceScore >= 75 ? 'verified' : 'pending'} size="sm">
                        {m.faceScore}% Face Match
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {facePairs.length === 0 ? (
            <div className="p-4 rounded-xl bg-[#f6f5f0] border border-[#dadcd2] text-[12px] text-[#586056]">
              No paired face portraits found yet. Attach photos in Family, NGO Found, or Hospital intake forms to populate face matches.
            </div>
          ) : (
            <div className="divide-y divide-[#e6e7df] border border-[#dadcd2] rounded-xl overflow-hidden">
              {facePairs.map((pair) => {
                const isVerified =
                  pair.sourceCase.case.status === 'VERIFIED_MATCH' ||
                  pair.candidateCase.case.status === 'VERIFIED_MATCH';
                return (
                  <div
                    key={`face-${pair.sourceCase.case.id}-${pair.candidateCase.case.id}`}
                    className="p-3.5 bg-white space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[12px] font-semibold text-[#141812]">
                        {pair.sourceCase.case.case_uid} ↔ {pair.candidateCase.case.case_uid}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Badge
                          variant={pair.faceMatch.faceScore >= 75 ? 'verified' : 'pending'}
                          size="sm"
                        >
                          Face: {pair.faceMatch.faceScore}%
                        </Badge>
                        <Badge variant={isVerified ? 'verified' : 'shade'} size="sm">
                          Combined: {pair.faceMatch.combinedScore}%
                        </Badge>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="p-2 rounded-lg bg-[#f6f5f0] border border-[#e6e7df] flex items-center gap-2.5">
                        {pair.sourceCase.media?.storage_path && (
                          <img
                            src={pair.sourceCase.media.storage_path}
                            alt={`Missing portrait ${pair.sourceCase.case.case_uid}`}
                            width={48}
                            height={48}
                            className="w-12 h-12 rounded-lg object-cover border border-[#dadcd2] shrink-0"
                          />
                        )}
                        <div className="min-w-0 text-[11px]">
                          <div className="font-semibold text-[#141812] truncate">
                            {pair.sourceCase.attributes.full_name || 'Missing'}
                          </div>
                          <div className="text-[#586056]">Family / {pair.sourceCase.report.source_type}</div>
                        </div>
                      </div>

                      <div className="p-2 rounded-lg bg-[#f6f5f0] border border-[#e6e7df] flex items-center gap-2.5">
                        {pair.candidateCase.media?.storage_path && (
                          <img
                            src={pair.candidateCase.media.storage_path}
                            alt={`Found portrait ${pair.candidateCase.case.case_uid}`}
                            width={48}
                            height={48}
                            className="w-12 h-12 rounded-lg object-cover border border-[#dadcd2] shrink-0"
                          />
                        )}
                        <div className="min-w-0 text-[11px]">
                          <div className="font-semibold text-[#141812] truncate">
                            {pair.candidateCase.attributes.full_name || 'Unidentified'}
                          </div>
                          <div className="text-[#586056]">{pair.candidateCase.report.source_type} Intake</div>
                        </div>
                      </div>
                    </div>

                    {pair.faceMatch.regions && (
                      <div className="grid grid-cols-4 gap-1.5 text-[10px] text-center">
                        {[
                          { k: 'Brow', v: pair.faceMatch.regions.eyeBrow },
                          { k: 'Mid-Face', v: pair.faceMatch.regions.midFace },
                          { k: 'Jaw', v: pair.faceMatch.regions.jawContour },
                          { k: 'Tone', v: pair.faceMatch.regions.toneConsistency },
                        ].map((seg) => (
                          <div
                            key={seg.k}
                            className="py-1 px-1.5 rounded bg-[#ebf1e3]/70 border border-[#d6e2c8]"
                          >
                            <div className="text-[#586056]">{seg.k}</div>
                            <div className="font-mono font-semibold text-[#1d3310] tabular-nums">{seg.v}%</div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[#586056] truncate">
                        {isVerified ? (
                          <span className="inline-flex items-center gap-1 text-[#175424] font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Verified Match Logged
                          </span>
                        ) : (
                          'Awaiting dual-officer human face & attribute verification'
                        )}
                      </span>
                      {canDecide && (
                        <Button
                          variant={isVerified ? 'secondary' : 'brand'}
                          size="sm"
                          onClick={() => setSelectedPair(pair)}
                          leftIcon={<ScanFace className="w-3.5 h-3.5" />}
                          className="shrink-0"
                        >
                          {isVerified ? 'Inspect Face Audit' : 'Verify Face Match'}
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {selectedPair && (
        <SideBySideCompare
          matchResult={selectedPair.matchResult}
          sourceCase={selectedPair.sourceCase}
          candidateCase={selectedPair.candidateCase}
          onClose={() => setSelectedPair(null)}
          onConfirmAction={(action, reason, guardianVerified) =>
            void handleConfirmDecision(action, reason, guardianVerified)
          }
        />
      )}
    </div>
  );
};
