import React, { useMemo, useRef, useState } from 'react';
import { Mic, MicOff, Sparkles, Wand2, Volume2 } from 'lucide-react';
import {
  NGO_VOICE_SAMPLES,
  parseNgoVoiceCommand,
  type ParsedNgoVoiceCommand,
} from '../../lib/ngo-voice-parser.ts';
import { Badge } from '../ui/Badge.tsx';
import { Button } from '../ui/Button.tsx';

interface SpeechRecognitionCtor {
  new (): {
    continuous: boolean;
    interimResults: boolean;
    lang: string;
    onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
    onerror: ((e: { error: string }) => void) | null;
    onend: (() => void) | null;
    start: () => void;
    stop: () => void;
  };
}

function getSpeechCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export interface NgoVoiceCommandBarProps {
  onApplyCommand: (parsed: ParsedNgoVoiceCommand) => void;
  onClose?: () => void;
}

export const NgoVoiceCommandBar: React.FC<NgoVoiceCommandBarProps> = ({
  onApplyCommand,
  onClose,
}) => {
  const [speechLang, setSpeechLang] = useState<'en-IN' | 'hi-IN'>('en-IN');
  const [transcript, setTranscript] = useState('');
  const [listening, setListening] = useState(false);
  const [micNote, setMicNote] = useState<string | null>(null);
  const [supported] = useState<boolean>(() => Boolean(getSpeechCtor()));
  const recRef = useRef<InstanceType<SpeechRecognitionCtor> | null>(null);

  const preview = useMemo(() => {
    if (!transcript.trim()) return null;
    return parseNgoVoiceCommand(transcript);
  }, [transcript]);

  const toggleMic = () => {
    if (listening) {
      try {
        recRef.current?.stop();
      } catch {
        // Ignore stop race
      }
      recRef.current = null;
      setListening(false);
      return;
    }

    const Ctor = getSpeechCtor();
    if (!Ctor) {
      setMicNote('Speech recognition unsupported in this browser - type your command or select a sample dispatch.');
      return;
    }

    setMicNote(null);
    try {
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = speechLang;

      rec.onresult = (event) => {
        let finalSeg = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i]?.isFinal) {
            finalSeg += ` ${event.results[i][0]?.transcript || ''}`;
          }
        }
        const cleaned = finalSeg.replace(/\s+/g, ' ').trim();
        if (cleaned) {
          setTranscript((prev) => `${prev} ${cleaned}`.replace(/\s+/g, ' ').trim());
        }
      };

      rec.onerror = (event) => {
        setListening(false);
        recRef.current = null;
        if (event.error !== 'aborted') {
          setMicNote(`Microphone unavailable (${event.error}) - type command directly or choose a quick sample below.`);
        }
      };

      rec.onend = () => {
        setListening(false);
        recRef.current = null;
      };

      recRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
      setMicNote('Could not access microphone - type or select a quick voice command sample below.');
    }
  };

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!transcript.trim()) return;
    const parsed = parseNgoVoiceCommand(transcript);
    onApplyCommand(parsed);
  };

  return (
    <form
      onSubmit={handleApply}
      className="bg-white border border-[#b8cca3] rounded-2xl p-5 sm:p-6 space-y-4 shadow-card suraksha-enter"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#dadcd2]">
        <div className="flex items-start gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-lg bg-[#ebf1e3] text-[#1d3310] flex items-center justify-center shrink-0">
            <Volume2 className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="type-card text-[#141812]">NGO Voice Command &amp; Auto-Fill</h2>
            <p className="text-[13px] text-[#586056]">
              Speak in English or Hinglish to pre-fill shifts, relief requirements, deliveries, or NGO onboarding.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-lg border border-[#dadcd2] bg-[#f6f5f0] p-0.5 text-[12px] font-semibold">
            <button
              type="button"
              onClick={() => setSpeechLang('en-IN')}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                speechLang === 'en-IN' ? 'bg-white text-[#141812] shadow-sm' : 'text-[#586056]'
              }`}
            >
              EN-IN
            </button>
            <button
              type="button"
              onClick={() => setSpeechLang('hi-IN')}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                speechLang === 'hi-IN' ? 'bg-white text-[#141812] shadow-sm' : 'text-[#586056]'
              }`}
            >
              HI-IN
            </button>
          </div>

          <Button
            type="button"
            variant={listening ? 'coral' : 'brand'}
            size="sm"
            disabled={!supported}
            onClick={toggleMic}
            leftIcon={listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          >
            {listening ? 'Stop Mic' : 'Start Mic'}
          </Button>
        </div>
      </div>

      {micNote && (
        <div role="status" aria-live="polite" className="px-3.5 py-2.5 rounded-xl bg-[#fef5e7] border border-[#efc784] text-[13px] text-[#8f4f00]">
          {micNote}
        </div>
      )}

      <div className="space-y-2">
        <label htmlFor="ngo-voice-command-input" className="block type-label text-[#363c34]">
          Voice Transcript or Quick Command
        </label>
        <textarea
          id="ngo-voice-command-input"
          rows={2}
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
          placeholder="Example: Open urgent medical trauma shift in Mandi for 3 volunteers 50 km radius requiring first aid…"
          className="w-full px-3.5 py-2.5 text-[14px] text-[#141812] bg-[#f6f5f0] border border-[#dadcd2] rounded-xl focus-visible:outline-none focus-visible:border-[#1d3310] focus-visible:ring-2 focus-visible:ring-[#1d3310]/20"
        />
      </div>

      {/* Sample dispatches for fast hands-free demo or mic fallback */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[12px] font-semibold text-[#586056]">Samples:</span>
        {NGO_VOICE_SAMPLES.map((sample) => (
          <button
            key={sample.label}
            type="button"
            onClick={() => setTranscript(sample.text)}
            className="px-2.5 py-1 rounded-full border border-[#dadcd2] bg-[#f6f5f0] hover:bg-[#ebf1e3] hover:border-[#b8cca3] text-[12px] font-medium text-[#141812] transition-colors"
          >
            {sample.label}
          </button>
        ))}
      </div>

      {preview && (
        <div className="p-3.5 rounded-xl bg-[#ebf1e3] border border-[#b8cca3] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <Badge variant="brand" size="sm">
              <Sparkles className="w-3 h-3" aria-hidden="true" />
              {preview.intent}
            </Badge>
            <span className="text-[13px] font-medium text-[#1d3310] break-words">
              {preview.summary}
            </span>
          </div>
          <span className="text-[12px] font-mono text-[#1d3310] tabular-nums shrink-0">
            {preview.confidence}% match
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
        {onClose && (
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
        )}
        <Button
          type="submit"
          variant="brand"
          size="sm"
          disabled={!transcript.trim()}
          leftIcon={<Wand2 className="w-3.5 h-3.5" />}
        >
          Apply to NGO Form
        </Button>
      </div>
    </form>
  );
};
