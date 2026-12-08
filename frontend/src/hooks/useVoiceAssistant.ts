import { useCallback, useEffect, useRef, useState } from 'react';

export type VoiceLang = 'en-IN' | 'hi-IN';

export type SttState =
  | 'ready'
  | 'listening'
  | 'processing'
  | 'transcript_available'
  | 'permission_denied'
  | 'unsupported'
  | 'error';

export type TtsState = 'idle' | 'speaking' | 'paused' | 'unavailable';

/**
 * Strip markdown formatting, code fences, tables, and JSON metadata so
 * browser SpeechSynthesis reads clean natural prose matching the displayed answer.
 */
export function sanitizeTextForSpeech(rawText: string): string {
  if (!rawText) return '';
  return rawText
    .replace(/```[\s\S]*?```/g, ' Code block omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^>\s*/gm, '')
    .replace(/\|/g, ', ')
    .replace(/₹/g, 'Rupees ')
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function getSpeechRecognitionCtor(): any {
  if (typeof window === 'undefined') return null;
  return (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null;
}

export function useVoiceAssistant(onTranscript: (text: string) => void) {
  const [lang, setLang] = useState<VoiceLang>('en-IN');
  const [sttState, setSttState] = useState<SttState>(() =>
    getSpeechRecognitionCtor() ? 'ready' : 'unsupported'
  );
  const [sttMessage, setSttMessage] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);

  const ttsSupported =
    typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined';
  const [ttsState, setTtsState] = useState<TtsState>(() =>
    ttsSupported ? 'idle' : 'unavailable'
  );
  const [activeMessageId, setActiveMessageId] = useState<string | null>(null);
  const [ttsNotice, setTtsNotice] = useState<string | null>(null);
  const speakSessionRef = useRef<number>(0);
  const speakTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      speakSessionRef.current += 1;
      if (speakTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(speakTimerRef.current);
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const startListening = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setSttState('unsupported');
      setSttMessage('Speech recognition is not supported in this browser. Please type your message.');
      return;
    }

    try {
      const rec = new Ctor();
      recognitionRef.current = rec;
      rec.lang = lang;
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.continuous = false;

      setSttState('listening');
      setSttMessage(`Listening (${lang === 'hi-IN' ? 'Hindi' : 'English - India'})...`);

      rec.onresult = (event: any) => {
        setSttState('processing');
        const transcript = event?.results?.[0]?.[0]?.transcript || '';
        if (transcript.trim()) {
          onTranscript(transcript.trim());
          setSttState('transcript_available');
          setSttMessage('Transcription ready — review or edit before sending.');
        } else {
          setSttState('error');
          setSttMessage('No clear speech detected. Please try again.');
        }
      };

      rec.onerror = (event: any) => {
        const errCode = event?.error || 'unknown';
        if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
          setSttState('permission_denied');
          setSttMessage('Microphone permission denied. Allow mic access in browser settings or type your message.');
        } else if (errCode === 'no-speech') {
          setSttState('error');
          setSttMessage('No speech detected. Click the microphone and speak clearly.');
        } else {
          setSttState('error');
          setSttMessage(`Speech recognition failed (${errCode}). You can still type your question.`);
        }
      };

      rec.onend = () => {
        setSttState((prev) => (prev === 'listening' ? 'ready' : prev));
      };

      rec.start();
    } catch {
      setSttState('error');
      setSttMessage('Could not start speech recognition.');
    }
  }, [lang, onTranscript]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    setSttState((prev) => (prev === 'listening' ? 'ready' : prev));
  }, []);

  const clearVoiceStatus = useCallback(() => {
    setSttMessage(null);
    setTtsNotice(null);
    if (getSpeechRecognitionCtor()) {
      setSttState('ready');
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    speakSessionRef.current += 1;
    if (speakTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(speakTimerRef.current);
      speakTimerRef.current = null;
    }
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setTtsState(ttsSupported ? 'idle' : 'unavailable');
    setActiveMessageId(null);
  }, [ttsSupported]);

  const speak = useCallback(
    (messageId: string, rawText: string) => {
      if (!ttsSupported || typeof window === 'undefined') {
        setTtsState('unavailable');
        setTtsNotice('Speech synthesis is unavailable in this browser.');
        return;
      }

      const synth = window.speechSynthesis;
      const cleanText = sanitizeTextForSpeech(rawText);
      if (!cleanText) return;

      speakSessionRef.current += 1;
      const sessionId = speakSessionRef.current;
      if (speakTimerRef.current !== null) {
        window.clearTimeout(speakTimerRef.current);
        speakTimerRef.current = null;
      }

      setTtsNotice(null);

      // Split into <=200-char chunks so macOS Chromium/Safari never aborts long utterances
      const rawSentences = cleanText.match(/[^.!?]+[.!?]*\s*/g) || [cleanText];
      const chunks: string[] = [];
      let buf = '';
      for (const part of rawSentences) {
        if ((buf + part).trim().length <= 200) {
          buf += part;
        } else {
          if (buf.trim()) chunks.push(buf.trim());
          buf = part;
        }
      }
      if (buf.trim()) chunks.push(buf.trim());
      if (chunks.length === 0) return;

      const startPlayback = () => {
        if (sessionId !== speakSessionRef.current) return;

        try {
          if (typeof synth.resume === 'function') {
            synth.resume();
          }

          const voices = synth.getVoices ? synth.getVoices() : [];
          const langPrefix = lang.split('-')[0].toLowerCase();
          const preferred =
            voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase()) ||
            voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));

          if (voices.length > 0 && !preferred && lang === 'hi-IN') {
            setTtsNotice('Hindi device voice not found; using default browser voice.');
          }

          const speakChunk = (idx: number) => {
            if (sessionId !== speakSessionRef.current) return;
            if (idx >= chunks.length) {
              setTtsState('idle');
              setActiveMessageId(null);
              return;
            }

            const utterance = new SpeechSynthesisUtterance(chunks[idx]);
            utterance.lang = lang;
            if (preferred) {
              utterance.voice = preferred;
            }

            utterance.onstart = () => {
              if (sessionId !== speakSessionRef.current) return;
              setTtsState('speaking');
              setActiveMessageId(messageId);
              setTtsNotice(null);
            };
            utterance.onpause = () => {
              if (sessionId === speakSessionRef.current) setTtsState('paused');
            };
            utterance.onresume = () => {
              if (sessionId === speakSessionRef.current) setTtsState('speaking');
            };
            utterance.onend = () => {
              if (sessionId !== speakSessionRef.current) return;
              speakChunk(idx + 1);
            };
            utterance.onerror = (event: any) => {
              if (sessionId !== speakSessionRef.current) return;
              const code = event?.error || '';
              if (code === 'interrupted' || code === 'canceled') {
                setTtsState('idle');
                setActiveMessageId(null);
                return;
              }
              setTtsState('idle');
              setActiveMessageId(null);
              setTtsNotice(
                code
                  ? `Browser speech playback failed (${code}).`
                  : 'Unable to play audio output on this device.'
              );
            };

            setActiveMessageId(messageId);
            setTtsState('speaking');
            synth.speak(utterance);
          };

          speakChunk(0);
        } catch {
          if (sessionId !== speakSessionRef.current) return;
          setTtsState('unavailable');
          setTtsNotice('Browser text-to-speech playback failed.');
        }
      };

      const needsCancel = Boolean(synth.speaking || synth.pending);
      if (needsCancel) {
        try {
          synth.cancel();
        } catch {
          // ignore
        }
        speakTimerRef.current = window.setTimeout(startPlayback, 60);
      } else {
        startPlayback();
      }
    },
    [lang, ttsSupported]
  );

  const pauseSpeaking = useCallback(() => {
    if (ttsSupported && window.speechSynthesis.speaking) {
      window.speechSynthesis.pause();
      setTtsState('paused');
    }
  }, [ttsSupported]);

  const resumeSpeaking = useCallback(() => {
    if (ttsSupported && window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
      setTtsState('speaking');
    }
  }, [ttsSupported]);

  return {
    lang,
    setLang,
    sttState,
    sttMessage,
    startListening,
    stopListening,
    clearVoiceStatus,
    ttsSupported,
    ttsState,
    activeMessageId,
    ttsNotice,
    speak,
    pauseSpeaking,
    resumeSpeaking,
    stopSpeaking,
  };
}
