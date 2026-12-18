import React, { useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';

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

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export interface VoiceFieldMicProps {
  label: string;
  lang?: 'en-IN' | 'hi-IN';
  onTranscript: (text: string) => void;
  onError?: (message: string) => void;
  size?: 'sm' | 'md';
}

/**
 * Accessible inline microphone button for dictating directly into any Suraksha input field.
 * Gracefully degrades with a clear notification when SpeechRecognition or mic access is unavailable.
 */
export const VoiceFieldMic: React.FC<VoiceFieldMicProps> = ({
  label,
  lang = 'en-IN',
  onTranscript,
  onError,
  size = 'sm',
}) => {
  const [supported] = useState<boolean>(() => Boolean(getSpeechRecognitionCtor()));
  const [listening, setListening] = useState(false);
  const recRef = useRef<InstanceType<SpeechRecognitionCtor> | null>(null);

  const stopListening = () => {
    try {
      recRef.current?.stop();
    } catch {
      // Ignore already-stopped instance
    }
    recRef.current = null;
    setListening(false);
  };

  const handleToggle = () => {
    if (listening) {
      stopListening();
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      onError?.(`Browser speech recognition unavailable for "${label}" - type directly or use Voice Command presets.`);
      return;
    }

    try {
      const rec = new Ctor();
      rec.continuous = false;
      rec.interimResults = true;
      rec.lang = lang;

      rec.onresult = (event) => {
        let finalText = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i]?.[0]?.transcript || '';
          if (event.results[i]?.isFinal) {
            finalText += ` ${piece}`;
          }
        }
        const cleaned = finalText.replace(/\s+/g, ' ').trim();
        if (cleaned) {
          onTranscript(cleaned);
        }
      };

      rec.onerror = (event) => {
        setListening(false);
        recRef.current = null;
        if (event.error !== 'aborted') {
          onError?.(`Microphone access denied or interrupted (${event.error}) - type directly or pick a Voice Dispatch sample.`);
        }
      };

      rec.onend = () => {
        setListening(false);
        recRef.current = null;
      };

      recRef.current = rec as never;
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
      onError?.(`Could not start microphone for "${label}" - type directly instead.`);
    }
  };

  const btnDims = size === 'md' ? 'w-8 h-8' : 'w-7 h-7';

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={!supported}
      aria-label={listening ? `Stop voice dictation for ${label}` : `Dictate ${label} by voice`}
      aria-pressed={listening}
      title={
        !supported
          ? 'Speech recognition not supported in this browser'
          : listening
          ? `Listening (${lang})... click to stop`
          : `Dictate ${label} (${lang})`
      }
      className={`${btnDims} rounded-lg inline-flex items-center justify-center transition-[background-color,color,transform] duration-150 ease-[var(--ease-out)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d3310]/40 disabled:opacity-40 disabled:cursor-not-allowed ${
        listening
          ? 'bg-[#c25e00] text-white'
          : 'bg-[#f0efe8] text-[#1d3310] hover:bg-[#ebf1e3]'
      }`}
    >
      {listening ? (
        <MicOff className="w-3.5 h-3.5" aria-hidden="true" />
      ) : (
        <Mic className="w-3.5 h-3.5" aria-hidden="true" />
      )}
    </button>
  );
};
