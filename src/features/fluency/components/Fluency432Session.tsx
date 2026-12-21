import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Mic, MicOff, Pencil, Play, RotateCcw, Square } from 'lucide-react';
import {
  WebAudioCaptureAdapter,
  type ActiveCaptureSession,
} from '@/infrastructure/audio/WebAudioCaptureAdapter';
import { getLocalDateString } from '@/shared/utils/date';
import { useDatabase } from '@/shared/hooks/useAppContexts';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';

interface RoundRecording {
  round: 1 | 2 | 3;
  audioUrl: string | null;
  durationSec: number;
}

export interface Fluency432SessionProps {
  mode: '432' | '321';
  topicText: string;
  onTopicChange: (val: string) => void;
}

export function Fluency432Session({
  mode,
  topicText,
  onTopicChange,
}: Fluency432SessionProps) {
  const { activityRepo } = useDatabase();
  const [useMic, setUseMic] = useState(true);
  const [round, setRound] = useState<1 | 2 | 3>(1);
  const [secondsLeft, setSecondsLeft] = useState(mode === '321' ? 180 : 240);
  const [running, setRunning] = useState(false);
  const [recordings, setRecordings] = useState<RoundRecording[]>([]);

  const captureRef = useRef<ActiveCaptureSession | null>(null);
  const promptRef = useRef<HTMLTextAreaElement | null>(null);
  const audioAdapter = useMemo(() => new WebAudioCaptureAdapter(), []);

  useLayoutEffect(() => {
    const el = promptRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [topicText]);

  const roundSeconds = (r: 1 | 2 | 3) =>
    mode === '321' ? (r === 1 ? 180 : r === 2 ? 120 : 60) : r === 1 ? 240 : r === 2 ? 180 : 120;

  useEffect(() => {
    setSecondsLeft(roundSeconds(round));
  }, [mode, round]);

  useEffect(() => {
    return () => {
      recordings.forEach((r) => {
        if (r.audioUrl) URL.revokeObjectURL(r.audioUrl);
      });
    };
  }, [recordings]);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          void handleStopRound();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [running]);

  const handleStartRound = async () => {
    captureRef.current = await audioAdapter.startCapture({ withMicrophone: useMic });
    setRunning(true);
  };

  const handleStopRound = async () => {
    setRunning(false);
    const res = captureRef.current
      ? await captureRef.current.stop()
      : {
          audioBlob: null,
          audioUrl: null,
          durationSec: Math.max(0, roundSeconds(round) - secondsLeft),
        };
    captureRef.current = null;

    const updated = [
      ...recordings.filter((r) => r.round !== round),
      { round, audioUrl: res.audioUrl, durationSec: res.durationSec },
    ];
    setRecordings(updated);

    if (round < 3) {
      setRound((r) => (r + 1) as 1 | 2 | 3);
    } else if (activityRepo) {
      const totalSec = updated.reduce((s, x) => s + x.durationSec, 0) || 120;
      await activityRepo.logActivity({
        activityDate: getLocalDateString(),
        planTaskId: 'plan_oral_fluency',
        module: 'ORAL',
        durationMinutes: Math.max(2, Math.round(totalSec / 60)),
      });
    }
  };

  const minsStr = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secsStr = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <Card padding="lg" className="lg:col-span-2 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[12.5px] font-semibold text-[#4F46E5] dark:text-indigo-300">
            Ronda {round} de 3 · Repite la misma idea más ágil cada ronda
          </span>
          <button
            type="button"
            onClick={() => setUseMic((m) => !m)}
            className="inline-flex items-center gap-1.5 text-[12px] text-[#4B5563] dark:text-[#CBD5E1] cursor-pointer"
          >
            {useMic ? (
              <Mic className="w-3.5 h-3.5 text-[#10B981]" />
            ) : (
              <MicOff className="w-3.5 h-3.5" />
            )}
            <span>{useMic ? 'Grabar para escucharme' : 'Solo temporizador (sin micrófono)'}</span>
          </button>
        </div>

        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#64748B] dark:text-[#94A3B8] uppercase tracking-wider">
            Idea para hoy
            <Pencil className="w-3 h-3 opacity-60" strokeWidth={1.75} />
          </span>
          <textarea
            ref={promptRef}
            rows={1}
            aria-label="Tema editable"
            value={topicText}
            onChange={(e) => onTopicChange(e.target.value)}
            className="block w-full px-3.5 py-2.5 rounded-r-[8px] rounded-l-none bg-[#F8F9FB] dark:bg-[#101520] border-l-[3px] border-l-[#4F46E5]/70 dark:border-l-indigo-400/70 border-y border-r border-y-transparent border-r-transparent hover:bg-[#F3F5F9] dark:hover:bg-[#131926] focus:border-y-[#E5E8EF] dark:focus:border-y-[#2A3347] focus:border-r-[#E5E8EF] dark:focus:border-r-[#2A3347] text-[13.5px] leading-[1.55] text-[#111827] dark:text-[#F1F5F9] placeholder-[#94A3B8] resize-none overflow-hidden transition-colors"
          />
        </div>

        <div className="py-8 sm:py-10 flex flex-col items-center justify-center gap-6">
          <div className="text-[56px] sm:text-[64px] leading-none font-semibold tracking-[-0.03em] tabular-nums text-[#111827] dark:text-[#F1F5F9]">
            {minsStr}:{secsStr}
          </div>

          <div className="flex flex-col items-center gap-2.5">
            {!running ? (
              <Button
                size="lg"
                onClick={() => void handleStartRound()}
                iconLeft={<Play className="w-4 h-4" />}
              >
                Empezar ronda {round}
              </Button>
            ) : (
              <Button
                size="lg"
                variant="danger"
                onClick={() => void handleStopRound()}
                iconLeft={<Square className="w-4 h-4" />}
              >
                Terminar ronda
              </Button>
            )}

            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setRound(1);
                setRecordings([]);
                setSecondsLeft(roundSeconds(1));
              }}
              iconLeft={<RotateCcw className="w-3.5 h-3.5" />}
            >
              Reiniciar
            </Button>
          </div>
        </div>
      </Card>

      <Card className="space-y-3">
        <h4 className="text-[14px] font-semibold">Escúchate y compara</h4>
        {recordings.length === 0 ? (
          <p className="text-[13px] text-[#94A3B8]">
            Aquí aparecerán tus grabaciones temporales para comparar de oído tu Ronda 1 frente a la Ronda 3. Se borran al salir.
          </p>
        ) : (
          <div className="space-y-2.5">
            {recordings
              .slice()
              .sort((a, b) => a.round - b.round)
              .map((rr) => (
                <div
                  key={rr.round}
                  className="p-2.5 rounded-[8px] bg-[#F8F9FB] dark:bg-[#1C2230] space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[12px] text-[#4B5563] dark:text-[#CBD5E1] tabular-nums">
                    <span className="font-medium">Ronda {rr.round}</span>
                    <span>{rr.durationSec}s</span>
                  </div>
                  {rr.audioUrl ? (
                    <audio controls src={rr.audioUrl} className="w-full h-8" />
                  ) : (
                    <p className="text-[11.5px] text-[#94A3B8]">Ronda completada sin audio.</p>
                  )}
                </div>
              ))}
          </div>
        )}
      </Card>
    </div>
  );
}
