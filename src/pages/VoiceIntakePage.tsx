import React, { useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../context/I18nContext.tsx';
import { VoiceInputPanel } from '../components/voice/VoiceInputPanel.tsx';
import { submitCaseReport } from '../services/caseService.ts';
import { parseDisasterVoiceTranscript, type ParsedVoiceReport } from '../lib/voice-parser.ts';
import { DemoAutoFillBar } from '../components/forms/DemoAutoFillBar.tsx';
import { DEMO_PRESETS, DemoPresetKey } from '../data/demoPresets.ts';
import type { CreateCaseWithReportInput } from '../types/index.ts';
import { Button } from '../components/ui/Button.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { hasPermission } from '../lib/permissions.ts';
import { AccessDenied } from './AccessDenied.tsx';
import {
  Radio,
  Sparkles,
  CheckCircle2,
  Shield,
  Edit3,
  ArrowRight,
  Mic,
  User,
  MapPin,
  HeartPulse,
  Tag,
  ChevronLeft,
  Copy,
  Check,
} from 'lucide-react';

type PageMode = 'input' | 'review' | 'submitted';

/**
 * Converts backend ParsedVoiceReport.attributes (Partial<CreateCaseWithReportInput>)
 * into a full CreateCaseWithReportInput with sensible defaults.
 */
function toFullInput(attrs: Partial<CreateCaseWithReportInput>, rawTranscript: string): CreateCaseWithReportInput {
  return {
    p_case_type: attrs.p_case_type || 'FOUND',
    p_source_type: attrs.p_source_type || 'NGO',
    p_comm_status: attrs.p_comm_status,
    p_full_name: attrs.p_full_name,
    p_age: attrs.p_age,
    p_approximate_age: attrs.p_approximate_age,
    p_gender: attrs.p_gender,
    p_blood_group: attrs.p_blood_group,
    p_height_cm: attrs.p_height_cm,
    p_weight_kg: attrs.p_weight_kg,
    p_build: attrs.p_build,
    p_hair_description: attrs.p_hair_description,
    p_hair_colour: attrs.p_hair_colour,
    p_eye_colour: attrs.p_eye_colour,
    p_skin_description: attrs.p_skin_description,
    p_birthmarks: attrs.p_birthmarks,
    p_scars: attrs.p_scars,
    p_tattoos: attrs.p_tattoos,
    p_anatomical_features: attrs.p_anatomical_features,
    p_clothing: attrs.p_clothing,
    p_footwear: attrs.p_footwear,
    p_accessories: attrs.p_accessories,
    p_belongings: attrs.p_belongings,
    p_identifying_clue: attrs.p_identifying_clue,
    p_condition_status: attrs.p_condition_status,
    p_found_location: attrs.p_found_location,
    p_report_notes: rawTranscript,
  };
}

export const VoiceIntakePage: React.FC = () => {
  const { profile } = useAuth();
  const { t } = useI18n();
  const [mode, setMode] = useState<PageMode>('input');
  const [parseResult, setParseResult] = useState<ParsedVoiceReport | null>(null);
  const [editableData, setEditableData] = useState<CreateCaseWithReportInput | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedUid, setSubmittedUid] = useState<string | null>(null);
  const [copiedTranscript, setCopiedTranscript] = useState(false);

  const handleParseComplete = useCallback((result: ParsedVoiceReport) => {
    setParseResult(result);
    setEditableData(toFullInput(result.attributes, result.rawTranscript));
    setMode('review');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleAutoFillDemo = useCallback((key: DemoPresetKey, _fastForward = false) => {
    const preset = DEMO_PRESETS[key];
    if (!preset) return;
    const result = parseDisasterVoiceTranscript(preset.voiceTranscript);
    setParseResult(result);
    setEditableData(toFullInput(result.attributes, result.rawTranscript));
    setMode('review');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  if (!hasPermission(profile?.role, 'USE_VOICE_AI')) {
    return (
      <AccessDenied
        moduleName="Voice AI / Radio Parser"
        reason="Voice radio parsing and tactical intake tools are restricted to operational field rescue personnel."
      />
    );
  }

  const handleFieldChange = (field: keyof CreateCaseWithReportInput, value: string | number | undefined) => {
    if (!editableData) return;
    setEditableData({ ...editableData, [field]: value || undefined });
  };

  const handleSubmit = async () => {
    if (!editableData) return;
    setSubmitting(true);
    const res = await submitCaseReport(editableData);
    setSubmitting(false);
    if (res.success && res.caseUid) {
      setSubmittedUid(res.caseUid);
      setMode('submitted');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleStartOver = () => {
    setMode('input');
    setParseResult(null);
    setEditableData(null);
    setSubmittedUid(null);
  };

  const handleCopyTranscript = () => {
    if (editableData?.p_report_notes) {
      navigator.clipboard.writeText(editableData.p_report_notes);
      setCopiedTranscript(true);
      setTimeout(() => setCopiedTranscript(false), 2000);
    }
  };

  const isAiExtracted = (field: keyof CreateCaseWithReportInput): boolean => {
    if (!parseResult) return false;
    return Boolean(parseResult.attributes[field]);
  };

  // ============================================================
  // SUBMITTED VIEW
  // ============================================================
  if (mode === 'submitted' && submittedUid) {
    return (
      <div className="max-w-xl mx-auto my-12 px-4 font-body">
        <div className="bg-white border border-[#e4e6e2] rounded-2xl p-8 sm:p-10 shadow-card text-center space-y-6">
          <div className="w-14 h-14 bg-[#eef6f0] text-[#1d5e2c] border border-[#c3dfc9] rounded-2xl flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-7 h-7" aria-hidden="true" />
          </div>

          <div className="space-y-1.5">
            <span className="inline-flex text-xs font-medium text-[#1d5e2c] bg-[#eef6f0] border border-[#c3dfc9] px-3 py-1 rounded-full">
              Case Registered
            </span>
            <h2 className="text-2xl font-medium text-[#141814] tracking-[-0.02em] pt-1">
              Field Audio Intake Registered
            </h2>
            <p className="text-xs text-[#646a63] max-w-sm mx-auto leading-relaxed">
              The speech parser extracted {parseResult?.extractedEntities.length || 0} forensic entities with{' '}
              {parseResult?.confidence || 0}% transcription confidence.
            </p>
          </div>

          <div className="p-5 bg-[#141814] text-white rounded-xl space-y-1 max-w-sm mx-auto">
            <div className="text-xs text-white/70">
              Suraksha Master Case UID
            </div>
            <div className="text-2xl font-mono font-semibold text-[#c9d7ba] tabular-nums">
              {submittedUid}
            </div>
            <div className="text-xs text-white/70 pt-0.5">
              Deterministic verification ready for review
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link to="/review" className="w-full sm:w-auto">
              <Button
                variant="brand"
                size="md"
                leftIcon={<Shield className="w-4 h-4" />}
                className="w-full"
              >
                Check Candidate Matches
              </Button>
            </Link>
            <Button
              variant="secondary"
              size="md"
              onClick={handleStartOver}
              className="w-full sm:w-auto"
            >
              Transcribe Another Dispatch
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="text-[#3f453f] pb-12 font-body">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="border-b border-[#e4e6e2] pb-6 space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-[#2d3f18]">
            <Radio className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Suraksha · Automated Field Audio Intake</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-medium text-[#141814] tracking-[-0.02em]">
            Voice & Radio Dispatch Intake
          </h1>
          <p className="text-sm text-[#646a63] max-w-2xl leading-relaxed">
            Dictate naturally in the field or paste emergency radio transcripts. Suraksha extracts standardized attributes without external cloud dependencies.
          </p>
        </div>

        {/* Presentation Demo Autofill Bar */}
        <DemoAutoFillBar
          formType="voice"
          onFill={(key) => handleAutoFillDemo(key, false)}
          onFillAndFastForward={(key) => handleAutoFillDemo(key, true)}
          currentStep={mode === 'input' ? 0 : 1}
          totalSteps={2}
        />

        <div className="flex items-center justify-between flex-wrap gap-4">
          <div className="inline-flex items-center p-1 bg-[#f6f7f5] border border-[#e4e6e2] rounded-xl">
            <button
              type="button"
              onClick={() => mode !== 'submitted' && setMode('input')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-colors ${
                mode === 'input'
                  ? 'bg-white text-[#141814] shadow-card font-semibold'
                  : 'text-[#646a63] hover:text-[#141814]'
              }`}
            >
              <Mic className="w-3.5 h-3.5 text-[#2d3f18]" aria-hidden="true" />
              <span>1. Voice & Text Intake</span>
            </button>
            <button
              type="button"
              onClick={() => editableData && mode !== 'submitted' && setMode('review')}
              disabled={!editableData}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-colors ${
                mode === 'review'
                  ? 'bg-white text-[#141814] shadow-card font-semibold'
                  : editableData
                  ? 'text-[#646a63] hover:text-[#141814]'
                  : 'text-[#8d938b] opacity-50 cursor-not-allowed'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>2. Extraction & Review</span>
              {editableData && (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#eef3e8] text-[#2d3f18] border border-[#c9d7ba]">
                  Ready
                </span>
              )}
            </button>
          </div>

          <div className="text-xs text-[#646a63]">
            Deterministic Zero-Dependency NLP
          </div>
        </div>

        {mode === 'input' && (
          <div className="bg-white border border-[#e4e6e2] rounded-2xl p-6 sm:p-8 shadow-card">
            <VoiceInputPanel onParseComplete={handleParseComplete} />
          </div>
        )}

        {mode === 'review' && editableData && (
          <div className="space-y-6">
            {parseResult && (
              <div className="bg-[#eef3e8] border border-[#c9d7ba] rounded-2xl p-5 flex items-center justify-between flex-wrap gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-[#2d3f18] text-white flex items-center justify-center shrink-0">
                    <Sparkles className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-[#141814]">
                        Extracted {parseResult.extractedEntities.length} Attributes
                      </span>
                      <span
                        className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full border ${
                          parseResult.confidence >= 80
                            ? 'bg-[#eef6f0] text-[#1d5e2c] border-[#c3dfc9]'
                            : parseResult.confidence >= 40
                            ? 'bg-[#fdf6e7] text-[#855200] border-[#ebd4a4]'
                            : 'bg-[#fdf0f0] text-[#a32424] border-[#ebc2c2]'
                        }`}
                      >
                        {parseResult.confidence}% Confidence
                      </span>
                    </div>
                    <p className="text-xs text-[#3f453f] mt-0.5">
                      Highlighted fields were auto-populated from voice analysis. Review before submission.
                    </p>
                  </div>
                </div>

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setMode('input')}
                  leftIcon={<ChevronLeft className="w-3.5 h-3.5" />}
                >
                  Re-Dictate
                </Button>
              </div>
            )}

            {/* Form Section Cards */}
            <div className="space-y-6">
              <div className="bg-white border border-[#e4e6e2] rounded-2xl p-6 sm:p-7 shadow-card space-y-4">
                <div className="flex items-center gap-2 pb-3 border-b border-[#e4e6e2]">
                  <Shield className="w-4 h-4 text-[#2d3f18]" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-[#141814]">
                    1. Case Classification & Protocol
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="voice-case-type" className="block text-xs font-medium text-[#3f453f] mb-1.5">
                      Case Type
                    </label>
                    <select
                      id="voice-case-type"
                      value={editableData.p_case_type}
                      onChange={(e) => handleFieldChange('p_case_type', e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#e4e6e2] bg-[#f6f7f5] focus:bg-white text-[#141814] rounded-xl"
                    >
                      <option value="MISSING">MISSING (Inquiry)</option>
                      <option value="FOUND">FOUND (Rescued/Sighted)</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="voice-source-type" className="block text-xs font-medium text-[#3f453f] mb-1.5 flex items-center justify-between">
                      <span>Intake Channel</span>
                      {isAiExtracted('p_source_type') && (
                        <span className="text-[11px] font-medium text-[#2d3f18] bg-[#eef3e8] border border-[#c9d7ba] px-2 py-0.5 rounded-full">
                          Parsed
                        </span>
                      )}
                    </label>
                    <select
                      id="voice-source-type"
                      value={editableData.p_source_type}
                      onChange={(e) => handleFieldChange('p_source_type', e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#e4e6e2] bg-[#f6f7f5] focus:bg-white text-[#141814] rounded-xl"
                    >
                      <option value="NGO">NGO Field Worker</option>
                      <option value="ARMY_RESCUE">Army / NDRF Rescue</option>
                      <option value="HOSPITAL">Hospital Triage</option>
                      <option value="FAMILY">Family Member</option>
                      <option value="VOLUNTEER">Community Volunteer</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="voice-comm-status" className="block text-xs font-medium text-[#3f453f] mb-1.5 flex items-center justify-between">
                      <span>Communication Status</span>
                      {isAiExtracted('p_comm_status') && (
                        <span className="text-[11px] font-medium text-[#2d3f18] bg-[#eef3e8] border border-[#c9d7ba] px-2 py-0.5 rounded-full">
                          Parsed
                        </span>
                      )}
                    </label>
                    <select
                      id="voice-comm-status"
                      value={editableData.p_comm_status || 'UNKNOWN'}
                      onChange={(e) => handleFieldChange('p_comm_status', e.target.value)}
                      className={`w-full px-3.5 py-2.5 text-sm border rounded-xl text-[#141814] ${
                        isAiExtracted('p_comm_status')
                          ? 'border-[#2d3f18] bg-[#eef3e8]'
                          : 'border-[#e4e6e2] bg-[#f6f7f5]'
                      } focus:bg-white`}
                    >
                      <option value="CAN_COMMUNICATE">Can Communicate</option>
                      <option value="CANNOT_COMMUNICATE">Cannot Communicate / Shock</option>
                      <option value="UNKNOWN">Unknown</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="bg-white border border-[#e4e6e2] rounded-2xl p-6 sm:p-7 shadow-card space-y-4">
                <div className="flex items-center gap-2 pb-3 border-b border-[#e4e6e2]">
                  <User className="w-4 h-4 text-[#2d3f18]" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-[#141814]">
                    2. Person Identity & Physical Attributes
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="voice-full-name" className="block text-xs font-medium text-[#3f453f] mb-1.5 flex items-center justify-between">
                      <span>Full Name</span>
                      {isAiExtracted('p_full_name') && (
                        <span className="text-[11px] font-medium text-[#2d3f18] bg-[#eef3e8] border border-[#c9d7ba] px-2 py-0.5 rounded-full">
                          Parsed
                        </span>
                      )}
                    </label>
                    <input
                      id="voice-full-name"
                      type="text"
                      value={editableData.p_full_name || ''}
                      onChange={(e) => handleFieldChange('p_full_name', e.target.value)}
                      placeholder="Unknown / Unidentified"
                      className={`w-full px-3.5 py-2.5 text-sm border rounded-xl font-medium text-[#141814] ${
                        isAiExtracted('p_full_name') ? 'border-[#2d3f18] bg-[#eef3e8]' : 'border-[#e4e6e2] bg-[#f6f7f5]'
                      } focus:bg-white`}
                    />
                  </div>

                  <div>
                    <label htmlFor="voice-age" className="block text-xs font-medium text-[#3f453f] mb-1.5 flex items-center justify-between">
                      <span>Age / Approximate Age</span>
                      {(isAiExtracted('p_age') || isAiExtracted('p_approximate_age')) && (
                        <span className="text-[11px] font-medium text-[#2d3f18] bg-[#eef3e8] border border-[#c9d7ba] px-2 py-0.5 rounded-full">
                          Parsed
                        </span>
                      )}
                    </label>
                    <input
                      id="voice-age"
                      type="number"
                      value={editableData.p_age ?? editableData.p_approximate_age ?? ''}
                      onChange={(e) => {
                        const val = e.target.value ? parseInt(e.target.value) : undefined;
                        handleFieldChange('p_approximate_age', val);
                        handleFieldChange('p_age', val);
                      }}
                      placeholder="21…"
                      className={`w-full px-3.5 py-2.5 text-sm border rounded-xl font-medium text-[#141814] ${
                        isAiExtracted('p_age') || isAiExtracted('p_approximate_age')
                          ? 'border-[#2d3f18] bg-[#eef3e8]'
                          : 'border-[#e4e6e2] bg-[#f6f7f5]'
                      } focus:bg-white`}
                    />
                  </div>

                  <div>
                    <label htmlFor="voice-gender" className="block text-xs font-medium text-[#3f453f] mb-1.5 flex items-center justify-between">
                      <span>Gender</span>
                      {isAiExtracted('p_gender') && (
                        <span className="text-[11px] font-medium text-[#2d3f18] bg-[#eef3e8] border border-[#c9d7ba] px-2 py-0.5 rounded-full">
                          Parsed
                        </span>
                      )}
                    </label>
                    <select
                      id="voice-gender"
                      value={editableData.p_gender || ''}
                      onChange={(e) => handleFieldChange('p_gender', e.target.value)}
                      className={`w-full px-3.5 py-2.5 text-sm border rounded-xl font-medium text-[#141814] ${
                        isAiExtracted('p_gender') ? 'border-[#2d3f18] bg-[#eef3e8]' : 'border-[#e4e6e2] bg-[#f6f7f5]'
                      } focus:bg-white`}
                    >
                      <option value="">Unknown</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-1">
                  <div>
                    <label htmlFor="voice-blood" className="block text-xs font-medium text-[#3f453f] mb-1.5 flex items-center justify-between">
                      <span>Blood Group</span>
                      {isAiExtracted('p_blood_group') && (
                        <span className="text-[11px] font-medium text-[#2d3f18] bg-[#eef3e8] border border-[#c9d7ba] px-2 py-0.5 rounded-full">
                          Parsed
                        </span>
                      )}
                    </label>
                    <input
                      id="voice-blood"
                      type="text"
                      value={editableData.p_blood_group || ''}
                      onChange={(e) => handleFieldChange('p_blood_group', e.target.value)}
                      placeholder="O+…"
                      className={`w-full px-3.5 py-2.5 text-sm border rounded-xl font-medium text-[#141814] ${
                        isAiExtracted('p_blood_group') ? 'border-[#2d3f18] bg-[#eef3e8]' : 'border-[#e4e6e2] bg-[#f6f7f5]'
                      } focus:bg-white`}
                    />
                  </div>

                  <div>
                    <label htmlFor="voice-height" className="block text-xs font-medium text-[#3f453f] mb-1.5 flex items-center justify-between">
                      <span>Height (cm)</span>
                      {isAiExtracted('p_height_cm') && (
                        <span className="text-[11px] font-medium text-[#2d3f18] bg-[#eef3e8] border border-[#c9d7ba] px-2 py-0.5 rounded-full">
                          Parsed
                        </span>
                      )}
                    </label>
                    <input
                      id="voice-height"
                      type="number"
                      value={editableData.p_height_cm ?? ''}
                      onChange={(e) => handleFieldChange('p_height_cm', e.target.value ? parseInt(e.target.value) : undefined)}
                      placeholder="175…"
                      className={`w-full px-3.5 py-2.5 text-sm border rounded-xl font-medium text-[#141814] ${
                        isAiExtracted('p_height_cm') ? 'border-[#2d3f18] bg-[#eef3e8]' : 'border-[#e4e6e2] bg-[#f6f7f5]'
                      } focus:bg-white`}
                    />
                  </div>

                  <div>
                    <label htmlFor="voice-build" className="block text-xs font-medium text-[#3f453f] mb-1.5 flex items-center justify-between">
                      <span>Build</span>
                      {isAiExtracted('p_build') && (
                        <span className="text-[11px] font-medium text-[#2d3f18] bg-[#eef3e8] border border-[#c9d7ba] px-2 py-0.5 rounded-full">
                          Parsed
                        </span>
                      )}
                    </label>
                    <input
                      id="voice-build"
                      type="text"
                      value={editableData.p_build || ''}
                      onChange={(e) => handleFieldChange('p_build', e.target.value)}
                      placeholder="Athletic, Slim…"
                      className={`w-full px-3.5 py-2.5 text-sm border rounded-xl font-medium text-[#141814] ${
                        isAiExtracted('p_build') ? 'border-[#2d3f18] bg-[#eef3e8]' : 'border-[#e4e6e2] bg-[#f6f7f5]'
                      } focus:bg-white`}
                    />
                  </div>

                  <div>
                    <label htmlFor="voice-hair" className="block text-xs font-medium text-[#3f453f] mb-1.5 flex items-center justify-between">
                      <span>Hair Description</span>
                      {isAiExtracted('p_hair_description') && (
                        <span className="text-[11px] font-medium text-[#2d3f18] bg-[#eef3e8] border border-[#c9d7ba] px-2 py-0.5 rounded-full">
                          Parsed
                        </span>
                      )}
                    </label>
                    <input
                      id="voice-hair"
                      type="text"
                      value={editableData.p_hair_description || ''}
                      onChange={(e) => handleFieldChange('p_hair_description', e.target.value)}
                      placeholder="Short black hair…"
                      className={`w-full px-3.5 py-2.5 text-sm border rounded-xl font-medium text-[#141814] ${
                        isAiExtracted('p_hair_description') ? 'border-[#2d3f18] bg-[#eef3e8]' : 'border-[#e4e6e2] bg-[#f6f7f5]'
                      } focus:bg-white`}
                    />
                  </div>
                </div>
              </div>

              <div className="bg-white border border-[#e4e6e2] rounded-2xl p-6 sm:p-7 shadow-card space-y-4">
                <div className="flex items-center gap-2 pb-3 border-b border-[#e4e6e2]">
                  <Tag className="w-4 h-4 text-[#2d3f18]" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-[#141814]">
                    3. Clothing & Distinguishing Clues
                  </h3>
                </div>

                <div>
                  <label htmlFor="voice-clothing" className="block text-xs font-medium text-[#3f453f] mb-1.5 flex items-center justify-between">
                    <span>Clothing Attire</span>
                    {isAiExtracted('p_clothing') && (
                      <span className="text-[11px] font-medium text-[#2d3f18] bg-[#eef3e8] border border-[#c9d7ba] px-2 py-0.5 rounded-full">
                        Parsed
                      </span>
                    )}
                  </label>
                  <textarea
                    id="voice-clothing"
                    rows={2}
                    value={editableData.p_clothing || ''}
                    onChange={(e) => handleFieldChange('p_clothing', e.target.value)}
                    placeholder="Blue denim jacket, dark jeans…"
                    className={`w-full px-3.5 py-2.5 text-sm border rounded-xl text-[#141814] ${
                      isAiExtracted('p_clothing') ? 'border-[#2d3f18] bg-[#eef3e8]' : 'border-[#e4e6e2] bg-[#f6f7f5]'
                    } focus:bg-white`}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="voice-scars" className="block text-xs font-medium text-[#3f453f] mb-1.5 flex items-center justify-between">
                      <span>Scars / Surgical Marks</span>
                      {isAiExtracted('p_scars') && (
                        <span className="text-[11px] font-medium text-[#2d3f18] bg-[#eef3e8] border border-[#c9d7ba] px-2 py-0.5 rounded-full">
                          Parsed
                        </span>
                      )}
                    </label>
                    <input
                      id="voice-scars"
                      type="text"
                      value={editableData.p_scars || ''}
                      onChange={(e) => handleFieldChange('p_scars', e.target.value)}
                      placeholder="Right eyebrow scar…"
                      className={`w-full px-3.5 py-2.5 text-sm border rounded-xl text-[#141814] ${
                        isAiExtracted('p_scars') ? 'border-[#2d3f18] bg-[#eef3e8]' : 'border-[#e4e6e2] bg-[#f6f7f5]'
                      } focus:bg-white`}
                    />
                  </div>

                  <div>
                    <label htmlFor="voice-accessories" className="block text-xs font-medium text-[#3f453f] mb-1.5 flex items-center justify-between">
                      <span>Accessories & Distinguishing Clues</span>
                      {isAiExtracted('p_accessories') && (
                        <span className="text-[11px] font-medium text-[#2d3f18] bg-[#eef3e8] border border-[#c9d7ba] px-2 py-0.5 rounded-full">
                          Parsed
                        </span>
                      )}
                    </label>
                    <input
                      id="voice-accessories"
                      type="text"
                      value={editableData.p_accessories || editableData.p_identifying_clue || ''}
                      onChange={(e) => {
                        handleFieldChange('p_accessories', e.target.value);
                        handleFieldChange('p_identifying_clue', e.target.value);
                      }}
                      placeholder="Black thread on wrist, silver ring…"
                      className="w-full px-3.5 py-2.5 text-sm border border-[#e4e6e2] bg-[#f6f7f5] focus:bg-white text-[#141814] rounded-xl"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="voice-birthmarks" className="block text-xs font-medium text-[#3f453f] mb-1.5 flex items-center justify-between">
                      <span>Birthmarks</span>
                      {isAiExtracted('p_birthmarks') && (
                        <span className="text-[11px] font-medium text-[#2d3f18] bg-[#eef3e8] border border-[#c9d7ba] px-2 py-0.5 rounded-full">
                          Parsed
                        </span>
                      )}
                    </label>
                    <input
                      id="voice-birthmarks"
                      type="text"
                      value={editableData.p_birthmarks || ''}
                      onChange={(e) => handleFieldChange('p_birthmarks', e.target.value)}
                      placeholder="None recorded"
                      className="w-full px-3.5 py-2.5 text-sm border border-[#e4e6e2] bg-[#f6f7f5] focus:bg-white text-[#141814] rounded-xl"
                    />
                  </div>

                  <div>
                    <label htmlFor="voice-tattoos" className="block text-xs font-medium text-[#3f453f] mb-1.5 flex items-center justify-between">
                      <span>Tattoos</span>
                      {isAiExtracted('p_tattoos') && (
                        <span className="text-[11px] font-medium text-[#2d3f18] bg-[#eef3e8] border border-[#c9d7ba] px-2 py-0.5 rounded-full">
                          Parsed
                        </span>
                      )}
                    </label>
                    <input
                      id="voice-tattoos"
                      type="text"
                      value={editableData.p_tattoos || ''}
                      onChange={(e) => handleFieldChange('p_tattoos', e.target.value)}
                      placeholder="None recorded"
                      className="w-full px-3.5 py-2.5 text-sm border border-[#e4e6e2] bg-[#f6f7f5] focus:bg-white text-[#141814] rounded-xl"
                    />
                  </div>
                </div>
              </div>

              <div className="bg-white border border-[#e4e6e2] rounded-2xl p-6 sm:p-7 shadow-card space-y-4">
                <div className="flex items-center gap-2 pb-3 border-b border-[#e4e6e2]">
                  <MapPin className="w-4 h-4 text-[#2d3f18]" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-[#141814]">
                    4. Location & Clinical Condition
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="voice-location" className="block text-xs font-medium text-[#3f453f] mb-1.5 flex items-center justify-between">
                      <span>Found Location</span>
                      {isAiExtracted('p_found_location') && (
                        <span className="text-[11px] font-medium text-[#2d3f18] bg-[#eef3e8] border border-[#c9d7ba] px-2 py-0.5 rounded-full">
                          Parsed
                        </span>
                      )}
                    </label>
                    <input
                      id="voice-location"
                      type="text"
                      value={editableData.p_found_location || ''}
                      onChange={(e) => handleFieldChange('p_found_location', e.target.value)}
                      placeholder="NGO field, Bhimtal bypass…"
                      className={`w-full px-3.5 py-2.5 text-sm border rounded-xl text-[#141814] ${
                        isAiExtracted('p_found_location') ? 'border-[#2d3f18] bg-[#eef3e8]' : 'border-[#e4e6e2] bg-[#f6f7f5]'
                      } focus:bg-white`}
                    />
                  </div>

                  <div>
                    <label htmlFor="voice-condition" className="block text-xs font-medium text-[#3f453f] mb-1.5 flex items-center justify-between">
                      <span>Clinical Condition</span>
                      {isAiExtracted('p_condition_status') && (
                        <span className="text-[11px] font-medium text-[#2d3f18] bg-[#eef3e8] border border-[#c9d7ba] px-2 py-0.5 rounded-full">
                          Parsed
                        </span>
                      )}
                    </label>
                    <input
                      id="voice-condition"
                      type="text"
                      value={editableData.p_condition_status || ''}
                      onChange={(e) => handleFieldChange('p_condition_status', e.target.value)}
                      placeholder="Stable, Critical…"
                      className="w-full px-3.5 py-2.5 text-sm border border-[#e4e6e2] bg-[#f6f7f5] focus:bg-white text-[#141814] rounded-xl"
                    />
                  </div>
                </div>

                <div className="pt-2">
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="voice-report-notes" className="text-xs font-medium text-[#3f453f] flex items-center gap-1.5">
                      <HeartPulse className="w-3.5 h-3.5 text-[#2d3f18]" aria-hidden="true" />
                      Original Audio Dispatch Log (Report Notes)
                    </label>
                    <button
                      type="button"
                      onClick={handleCopyTranscript}
                      className="text-xs text-[#646a63] hover:text-[#2d3f18] flex items-center gap-1"
                    >
                      {copiedTranscript ? <Check className="w-3 h-3 text-[#1d5e2c]" /> : <Copy className="w-3 h-3" />}
                      {copiedTranscript ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <textarea
                    id="voice-report-notes"
                    rows={3}
                    value={editableData.p_report_notes || ''}
                    onChange={(e) => handleFieldChange('p_report_notes', e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs font-mono rounded-xl border border-[#e4e6e2] bg-[#f6f7f5] focus:bg-white text-[#141814] leading-relaxed resize-none"
                  />
                </div>
              </div>
            </div>

            <div className="sticky bottom-6 z-30 p-4 rounded-2xl shadow-dropdown bg-white/95 backdrop-blur-md border border-[#e4e6e2] flex items-center justify-between flex-wrap gap-4">
              <Button
                variant="secondary"
                size="md"
                onClick={() => setMode('input')}
                leftIcon={<ChevronLeft className="w-4 h-4" />}
              >
                Discard & Re-Dictate
              </Button>

              <div className="flex items-center gap-3">
                <span className="text-xs text-slate-400 hidden sm:inline font-mono">
                  Verified attributes will enter matching pipeline
                </span>
                <Button
                  variant="brand"
                  size="md"
                  onClick={handleSubmit}
                  isLoading={submitting}
                  leftIcon={<CheckCircle2 className="w-4 h-4" />}
                  rightIcon={<ArrowRight className="w-4 h-4" />}
                >
                  {submitting ? t('btn_submitting') : t('btn_submit')}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
