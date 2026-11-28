import { useRef, useState } from 'react';
import { Mic, Square, Volume2, VolumeX, Loader2, AlertCircle } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { LanguageMode } from '../types';

export function VoiceInputButton({
  language,
  onTranscript,
  compact = false,
}: {
  language: LanguageMode;
  onTranscript: (text: string) => void;
  compact?: boolean;
}) {
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mediaRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const startRecording = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Microphone recording is not supported in this browser. You can type your message instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 200) {
          setError('Recording was too short. Please try speaking again.');
          return;
        }
        setTranscribing(true);
        try {
          const fd = new FormData();
          fd.append('audio', blob, 'voice.webm');
          fd.append(
            'languageHint',
            language === 'ur' ? 'Urdu' : language === 'roman' ? 'Urdu and English code-switching' : 'English and Urdu'
          );
          const data = await apiFetch<{ transcript: string }>('/api/voice/transcribe', {
            method: 'POST',
            body: fd,
          });
          if (data.transcript) {
            onTranscript(data.transcript);
          } else {
            setError('Could not hear clear speech. Please repeat or type your message.');
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Voice transcription failed.');
        } finally {
          setTranscribing(false);
        }
      };

      mediaRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError('Microphone permission was denied. Please allow microphone access or type your message.');
    }
  };

  const stopRecording = () => {
    if (mediaRef.current && recording) {
      mediaRef.current.stop();
      setRecording(false);
    }
  };

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={recording ? stopRecording : startRecording}
        disabled={transcribing}
        aria-label={recording ? 'Stop voice recording' : 'Start speaking'}
        className={`inline-flex items-center gap-2 rounded-lg font-medium transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-2 text-xs min-h-[40px]' : 'px-4 py-2.5 text-sm min-h-[44px]'
        } ${
          recording
            ? 'bg-red-600 text-white hover:bg-red-700'
            : 'border border-[#D4DDD8] bg-white text-[#17231F] hover:bg-[#EAF5EF] hover:border-[#0B7A55]'
        } disabled:opacity-60`}
      >
        {transcribing ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin text-[#0B7A55]" />
            <span>Transcribing...</span>
          </>
        ) : recording ? (
          <>
            <Square className="h-4 w-4 fill-current" />
            <span>Stop Speaking</span>
          </>
        ) : (
          <>
            <Mic className="h-4 w-4 text-[#0B7A55]" />
            <span>{compact ? 'Speak' : 'Speak in Urdu / English'}</span>
          </>
        )}
      </button>
      {error && (
        <span className="inline-flex items-center gap-1.5 text-xs text-red-700">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          {error}
        </span>
      )}
    </div>
  );
}

export function SpeakAloudButton({
  text,
  language,
  label = 'Listen',
}: {
  text: string;
  language: LanguageMode;
  label?: string;
}) {
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const togglePlay = async () => {
    setErr(null);
    if (playing && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setPlaying(false);
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch<{ base64Audio: string; mimeType: string }>('/api/voice/tts', {
        method: 'POST',
        body: JSON.stringify({ text, language }),
      });
      const audio = new Audio(`data:${res.mimeType};base64,${res.base64Audio}`);
      audioRef.current = audio;
      audio.onended = () => setPlaying(false);
      audio.onerror = () => {
        setPlaying(false);
        setErr('Audio playback failed.');
      };
      await audio.play();
      setPlaying(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to generate voice audio.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={togglePlay}
        disabled={loading}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DDD8] bg-white px-3 py-1.5 text-xs font-medium text-[#075B43] hover:bg-[#EAF5EF] transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
      >
        {loading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : playing ? (
          <VolumeX className="h-3.5 w-3.5 text-red-600" />
        ) : (
          <Volume2 className="h-3.5 w-3.5" />
        )}
        <span>{playing ? 'Stop Audio' : label}</span>
      </button>
      {err && <span className="text-xs text-red-700">{err}</span>}
    </div>
  );
}
