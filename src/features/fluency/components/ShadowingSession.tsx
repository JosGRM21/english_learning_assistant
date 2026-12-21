import { useEffect, useMemo, useRef, useState } from 'react';
import { Mic, Square, Volume2 } from 'lucide-react';
import { BreathGroupSplitter } from '@/core/text/TextAnalyzers';
import {
  WebAudioCaptureAdapter,
  type ActiveCaptureSession,
} from '@/infrastructure/audio/WebAudioCaptureAdapter';
import { getLocalDateString } from '@/shared/utils/date';
import { useAudio, useDatabase } from '@/shared/hooks/useAppContexts';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';

export interface ShadowingSessionProps {
  topicText: string;
  onTopicChange?: (val: string) => void;
}

export function ShadowingSession({ topicText, onTopicChange }: ShadowingSessionProps) {
  const { activityRepo } = useDatabase();
  const { speak } = useAudio();

  const [shadowRate, setShadowRate] = useState<0.85 | 1.0>(0.85);
  const [shadowRecording, setShadowRecording] = useState(false);
  const [shadowAudioUrl, setShadowAudioUrl] = useState<string | null>(null);

  const captureRef = useRef<ActiveCaptureSession | null>(null);
  const audioAdapter = useMemo(() => new WebAudioCaptureAdapter(), []);
  const phrases = useMemo(() => BreathGroupSplitter.split(topicText), [topicText]);

  useEffect(() => {
    return () => {
      if (shadowAudioUrl) URL.revokeObjectURL(shadowAudioUrl);
    };
  }, [shadowAudioUrl]);

  const handleToggleRecord = async () => {
    if (!shadowRecording) {
      captureRef.current = await audioAdapter.startCapture({ withMicrophone: true });
      setShadowRecording(true);
    } else {
      setShadowRecording(false);
      if (captureRef.current) {
        const res = await captureRef.current.stop();
        if (shadowAudioUrl) URL.revokeObjectURL(shadowAudioUrl);
        setShadowAudioUrl(res.audioUrl);
        captureRef.current = null;
      }
      if (activityRepo) {
        await activityRepo.logActivity({
          activityDate: getLocalDateString(),
          planTaskId: 'plan_oral_fluency',
          module: 'ORAL',
          durationMinutes: 4,
        });
      }
    }
  };

  return (
    <Card padding="lg" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-semibold">Imitar ritmo por frases cortas</h3>
          <p className="text-[12.5px] text-[#4B5563] dark:text-[#94A3B8]">
            Escucha cada bloque primero despacio (0.85x), luego normal (1.0x) y compara tu voz de oído.
          </p>
        </div>
        <div className="flex gap-1.5">
          {([0.85, 1.0] as const).map((r) => (
            <Button
              key={r}
              size="sm"
              variant={shadowRate === r ? 'primary' : 'secondary'}
              onClick={() => setShadowRate(r)}
            >
              {r}x
            </Button>
          ))}
        </div>
      </div>

      {onTopicChange && (
        <div>
          <label className="block text-[12px] text-[#94A3B8] mb-1">
            Texto para imitar (puedes pegar cualquier párrafo en inglés)
          </label>
          <textarea
            rows={2}
            value={topicText}
            onChange={(e) => onTopicChange(e.target.value)}
            className="w-full p-2.5 rounded-[8px] border border-[#E5E8EF] dark:border-[#242C3D] bg-[#F8F9FB] dark:bg-[#1C2230] text-[13px] text-[#111827] dark:text-[#F1F5F9]"
          />
        </div>
      )}

      <div className="space-y-2">
        {phrases.map((group, idx) => (
          <div
            key={idx}
            className="p-3 rounded-[8px] bg-[#F8F9FB] dark:bg-[#1C2230] border border-[#E5E8EF]/70 dark:border-[#242C3D] flex items-center justify-between gap-3"
          >
            <span className="text-[14px] text-[#111827] dark:text-[#F1F5F9]">{group}</span>
            <Button
              size="sm"
              variant="soft"
              onClick={() => void speak(group, shadowRate)}
              iconLeft={<Volume2 className="w-3.5 h-3.5" />}
            >
              Escuchar
            </Button>
          </div>
        ))}
      </div>

      <div className="pt-3 border-t border-[#E5E8EF] dark:border-[#242C3D] flex flex-wrap items-center gap-3">
        <Button
          variant="secondary"
          onClick={() => void speak(topicText, shadowRate)}
          iconLeft={<Volume2 className="w-4 h-4" />}
        >
          Escuchar modelo completo
        </Button>
        <Button
          variant={shadowRecording ? 'danger' : 'primary'}
          onClick={() => void handleToggleRecord()}
          iconLeft={shadowRecording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        >
          {shadowRecording ? 'Detener mi voz' : 'Grabar mi voz'}
        </Button>
        {shadowAudioUrl && <audio controls src={shadowAudioUrl} className="h-9" />}
      </div>
    </Card>
  );
}
