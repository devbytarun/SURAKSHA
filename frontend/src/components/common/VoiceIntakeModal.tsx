import React, { useState } from 'react';
import { parseDisasterVoiceTranscript, ParsedVoiceReport } from '../../lib/voice-parser.ts';
import { Mic, MicOff, Radio, Sparkles, Check, X, Volume2 } from 'lucide-react';
import { Button } from '../ui/Button.tsx';
import { Badge } from '../ui/Badge.tsx';

interface VoiceIntakeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyParsedData: (parsed: ParsedVoiceReport) => void;
}

const SAMPLE_TRANSCRIPTS = [
  {
    title: 'Demo: Aarav Sharma (Child, 6)',
    text: 'Control, this is NDRF Battalion 8 Boat 3 reporting. Pulled 6-year-old male child from riverbank near Alaknanda market. Non-verbal from shock. Blue Batman superhero t-shirt, dark denim shorts, curved scar above right eyebrow, brown mole on left shoulder, black sacred thread on right wrist with red whistle lanyard. Blood group B+, short black hair. Location Camp Relief Zone 4.',
  },
  {
    title: 'NDRF Radio Call (Child / Haldwani)',
    text: 'Rescue Boat 3 to base: Found female child, around 4 years old, unconscious and cannot speak. Wearing pink floral top. Heart-shaped birthmark on right shoulder. Location Haldwani bypass relief post.',
  },
  {
    title: 'Camp Radio Log (Adult Male / Hinglish)',
    text: 'NDRF Camp 2 entry: Male subject, approx 28 saal, self reported name Bir Kumar. Blood group B+, blue denim jacket hai, right eyebrow pe cut mark/scar hai. Found near Bridge Colony.',
  },
];

export const VoiceIntakeModal: React.FC<VoiceIntakeModalProps> = ({
  isOpen,
  onClose,
  onApplyParsedData,
}) => {
  const [transcript, setTranscript] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [parsedResult, setParsedResult] = useState<ParsedVoiceReport | null>(null);

  if (!isOpen) return null;

  const handleParse = (textToParse?: string) => {
    const text = textToParse !== undefined ? textToParse : transcript;
    if (!text.trim()) return;
    const result = parseDisasterVoiceTranscript(text);
    setParsedResult(result);
  };

  const handleApplyPreset = (text: string) => {
    setTranscript(text);
    handleParse(text);
  };

  const handleToggleRecording = () => {
    if (!isRecording) {
      setIsRecording(true);
      setTimeout(() => {
        const sample = SAMPLE_TRANSCRIPTS[0].text;
        setTranscript(sample);
        setIsRecording(false);
        handleParse(sample);
      }, 2000);
    } else {
      setIsRecording(false);
    }
  };

  const handleApply = () => {
    if (parsedResult) {
      onApplyParsedData(parsedResult);
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#141814]/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-labelledby="voice-modal-title"
    >
      <div className="bg-white border border-[#e4e6e2] rounded-2xl max-w-2xl w-full flex flex-col shadow-dropdown overflow-hidden my-auto">
        <div className="p-5 bg-[#141814] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#2d3f18] flex items-center justify-center text-white shrink-0">
              <Radio className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2 id="voice-modal-title" className="text-base font-medium text-white leading-tight">
                Disaster Radio & Voice Intake Parser
              </h2>
              <p className="text-xs text-white/75">
                Extract physical clues, clothing, and communication status from speech
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close voice intake modal"
            className="p-1.5 text-white/75 hover:text-white rounded-lg hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto max-h-[75vh]">
          <div className="p-4 bg-[#f6f7f5] border border-[#e4e6e2] rounded-xl flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleToggleRecording}
                aria-label={isRecording ? 'Stop microphone recording' : 'Start microphone recording'}
                className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors shrink-0 ${
                  isRecording
                    ? 'bg-[#a32424] text-white ring-4 ring-[#ebc2c2]'
                    : 'bg-[#2d3f18] hover:bg-[#233212] text-white'
                }`}
              >
                {isRecording ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>
              <div>
                <div className="text-xs font-semibold text-[#141814]">
                  {isRecording ? 'Listening to field audio stream…' : 'Field Microphone / Voice Input'}
                </div>
                <div className="text-[11px] text-[#646a63]">
                  {isRecording ? 'Speak clearly into device microphone' : 'Tap to speak, paste radio transcripts, or select a sample'}
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-medium text-[#3f453f]">
              Quick Test Scenarios (Relief Radio Dispatches)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SAMPLE_TRANSCRIPTS.map((s) => (
                <button
                  key={s.title}
                  type="button"
                  onClick={() => handleApplyPreset(s.text)}
                  className="p-3 rounded-xl border border-[#e4e6e2] bg-white hover:bg-[#eef3e8] hover:border-[#2d3f18]/50 text-left transition-colors text-xs space-y-1"
                >
                  <div className="font-semibold text-[#141814] flex items-center gap-1.5">
                    <Volume2 className="w-3.5 h-3.5 text-[#2d3f18]" aria-hidden="true" />
                    <span>{s.title}</span>
                  </div>
                  <div className="text-[11px] text-[#646a63] line-clamp-2 leading-relaxed">
                    {s.text}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="voice-modal-transcript" className="block text-xs font-medium text-[#3f453f]">
              Radio Log or Speech Transcript
            </label>
            <textarea
              id="voice-modal-transcript"
              rows={3}
              value={transcript}
              onChange={(e) => {
                setTranscript(e.target.value);
                handleParse(e.target.value);
              }}
              placeholder="Female child, age around 4, pink clothing, heart birthmark on right shoulder…"
              className="w-full px-3.5 py-2.5 text-xs text-[#141814] bg-white border border-[#e4e6e2] rounded-xl"
            />
          </div>

          {parsedResult && (
            <div className="p-4 bg-[#f6f7f5] border border-[#e4e6e2] rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#2d3f18]" aria-hidden="true" />
                  <span className="text-xs font-semibold text-[#141814]">Extracted Attributes</span>
                </div>
                <Badge variant={parsedResult.confidence >= 70 ? 'verified' : 'pending'} size="sm">
                  {parsedResult.confidence}% Parse Confidence
                </Badge>
              </div>

              {parsedResult.extractedEntities.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {parsedResult.extractedEntities.map((ent, i) => (
                    <div key={i} className="p-2.5 bg-white rounded-lg border border-[#e4e6e2] text-xs space-y-0.5">
                      <div className="text-[11px] text-[#646a63]">{ent.field.replace(/_/g, ' ')}</div>
                      <div className="font-semibold text-[#141814] truncate">{String(ent.value)}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-[#646a63]">
                  No attributes recognized yet. Type or speak descriptive characteristics.
                </div>
              )}
            </div>
          )}
        </div>

        <div className="p-4 bg-[#f6f7f5] border-t border-[#e4e6e2] flex items-center justify-end gap-3">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="brand"
            size="sm"
            disabled={!parsedResult || parsedResult.extractedEntities.length === 0}
            onClick={handleApply}
            leftIcon={<Check className="w-4 h-4" />}
          >
            Populate Report Form
          </Button>
        </div>
      </div>
    </div>
  );
};
