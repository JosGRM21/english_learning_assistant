import React, { useState } from 'react';
import { Check, ChevronDown, Volume2 } from 'lucide-react';
import type { AccentPreference, CefrLevel, LearningFocus } from '@/core/types/profile';
import { getVoiceForAccent } from '@/infrastructure/audio/AudioService';
import { useAudio, useProfile } from '@/shared/hooks/useAppContexts';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';
import { ToggleSwitch } from '@/shared/ui/ToggleSwitch';

export function ProfileSettingsSection() {
  const { profile, updateProfile } = useProfile();
  const { audioService } = useAudio();

  const [currentCefr, setCurrentCefr] = useState<CefrLevel>(profile?.currentCefr ?? 'B1');
  const [targetCefr, setTargetCefr] = useState<CefrLevel>(profile?.targetCefr ?? 'C1');
  const [dailyBudget, setDailyBudget] = useState(profile?.dailyBudgetMinutes ?? 60);
  const [weekendBudget, setWeekendBudget] = useState(profile?.weekendBudgetMinutes ?? 60);
  const [minimumViable, setMinimumViable] = useState(profile?.minimumViableMinutes ?? 15);
  const [accent, setAccent] = useState<AccentPreference>(profile?.accentPreference ?? 'US');
  const [learningFocus, setLearningFocus] = useState<LearningFocus>(profile?.learningFocus ?? 'GENERAL');
  const [immersionDefs, setImmersionDefs] = useState(profile?.immersionDefinitionsEnabled ?? false);
  const [newCardsCap, setNewCardsCap] = useState(profile?.srsNewCardsCap ?? 12);
  const [reviewCap, setReviewCap] = useState(profile?.srsDailyReviewCap ?? 60);
  const [testingAccent, setTestingAccent] = useState<'US' | 'UK' | null>(null);
  const [saved, setSaved] = useState(false);

  if (!profile) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated = await updateProfile({
      currentCefr,
      targetCefr,
      dailyBudgetMinutes: dailyBudget,
      weekendBudgetMinutes: weekendBudget,
      minimumViableMinutes: minimumViable,
      accentPreference: accent,
      learningFocus,
      immersionDefinitionsEnabled: immersionDefs,
      srsNewCardsCap: newCardsCap,
      srsDailyReviewCap: reviewCap,
    });
    if (updated) {
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    }
  };

  const handleTestVoice = async (targetAccent: 'US' | 'UK') => {
    setTestingAccent(targetAccent);
    try {
      const sample =
        targetAccent === 'US'
          ? 'Welcome back! Practice a little every day and keep your momentum going.'
          : 'Welcome back! Consistency each day makes speaking feel completely natural.';
      await audioService.speak(sample, 1.0, getVoiceForAccent(targetAccent));
    } finally {
      setTestingAccent(null);
    }
  };

  const fieldClass =
    'w-full h-9 px-3 rounded-[8px] border border-[#E5E8EF] dark:border-[#242C3D] bg-[#F8F9FB] dark:bg-[#1C2230] text-[13px] text-[#111827] dark:text-[#F1F5F9]';

  return (
    <form onSubmit={handleSave} className="space-y-4">
      {/* 1. Nivel y meta */}
      <Card padding="lg" className="space-y-4">
        <div>
          <h3 className="text-[15px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
            Tu nivel y meta
          </h3>
          <p className="text-[12.5px] text-[#4B5563] dark:text-[#94A3B8]">
            Define tu punto de partida para adaptar las recomendaciones y consignas.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-[12.5px] font-medium mb-1">Nivel actual aproximado</label>
            <div className="relative">
              <select
                value={currentCefr}
                onChange={(e) => setCurrentCefr(e.target.value as CefrLevel)}
                className={`${fieldClass} appearance-none pr-8 cursor-pointer`}
              >
                {(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as CefrLevel[]).map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
                strokeWidth={1.75}
              />
            </div>
          </div>

          <div>
            <label className="block text-[12.5px] font-medium mb-1">Meta de nivel</label>
            <div className="relative">
              <select
                value={targetCefr}
                onChange={(e) => setTargetCefr(e.target.value as CefrLevel)}
                className={`${fieldClass} appearance-none pr-8 cursor-pointer`}
              >
                {(['A2', 'B1', 'B2', 'C1', 'C2'] as CefrLevel[]).map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
                strokeWidth={1.75}
              />
            </div>
          </div>

          <div>
            <label className="block text-[12.5px] font-medium mb-1">Enfoque principal</label>
            <div className="relative">
              <select
                value={learningFocus}
                onChange={(e) => setLearningFocus(e.target.value as LearningFocus)}
                className={`${fieldClass} appearance-none pr-8 cursor-pointer`}
              >
                <option value="CONVERSATION">Conversación diaria</option>
                <option value="GENERAL">Inglés general</option>
                <option value="WORK_TECH">Trabajo y tecnología</option>
                <option value="EXAM">Preparación de examen</option>
              </select>
              <ChevronDown
                className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
                strokeWidth={1.75}
              />
            </div>
          </div>
        </div>
      </Card>

      {/* 2. Tu tiempo */}
      <Card padding="lg" className="space-y-4">
        <div>
          <h3 className="text-[15px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
            Tu tiempo disponible
          </h3>
          <p className="text-[12.5px] text-[#4B5563] dark:text-[#94A3B8]">
            Al guardar, tu guía semanal se ajusta automáticamente a tu tiempo disponible.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-[12.5px] font-medium mb-1">Minutos entre semana (L–V)</label>
            <input
              type="number"
              min={10}
              max={240}
              value={dailyBudget}
              onChange={(e) => setDailyBudget(Number(e.target.value))}
              className={`${fieldClass} tabular-nums`}
            />
          </div>

          <div>
            <label className="block text-[12.5px] font-medium mb-1">Minutos fin de semana (S–D)</label>
            <input
              type="number"
              min={10}
              max={240}
              value={weekendBudget}
              onChange={(e) => setWeekendBudget(Number(e.target.value))}
              className={`${fieldClass} tabular-nums`}
            />
          </div>

          <div>
            <label className="block text-[12.5px] font-medium mb-1">Modo día ocupado (min)</label>
            <input
              type="number"
              min={10}
              max={30}
              value={minimumViable}
              onChange={(e) => setMinimumViable(Number(e.target.value))}
              className={`${fieldClass} tabular-nums`}
            />
          </div>
        </div>
      </Card>

      {/* 3. Repaso y audio */}
      <Card padding="lg" className="space-y-4">
        <div>
          <h3 className="text-[15px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
            Repaso y audio local
          </h3>
          <p className="text-[12.5px] text-[#4B5563] dark:text-[#94A3B8]">
            Controla tu carga diaria de tarjetas y el acento con el que se leen las frases sin internet.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-[12.5px] font-medium mb-1">Tarjetas nuevas por día</label>
            <input
              type="number"
              min={1}
              max={30}
              value={newCardsCap}
              onChange={(e) => setNewCardsCap(Number(e.target.value))}
              className={`${fieldClass} tabular-nums`}
            />
          </div>

          <div>
            <label className="block text-[12.5px] font-medium mb-1">Máximo de repasos diarios</label>
            <input
              type="number"
              min={10}
              max={200}
              value={reviewCap}
              onChange={(e) => setReviewCap(Number(e.target.value))}
              className={`${fieldClass} tabular-nums`}
            />
          </div>

          <div>
            <label className="block text-[12.5px] font-medium mb-1">Acento de audio</label>
            <div className="relative">
              <select
                value={accent}
                onChange={(e) => setAccent(e.target.value as AccentPreference)}
                className={`${fieldClass} appearance-none pr-8 cursor-pointer`}
              >
                <option value="US">Estados Unidos (US)</option>
                <option value="UK">Reino Unido (UK)</option>
              </select>
              <ChevronDown
                className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
                strokeWidth={1.75}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="soft"
            loading={testingAccent === 'US'}
            onClick={() => void handleTestVoice('US')}
            iconLeft={<Volume2 className="w-3.5 h-3.5" strokeWidth={1.5} />}
          >
            Probar voz US
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            loading={testingAccent === 'UK'}
            onClick={() => void handleTestVoice('UK')}
            iconLeft={<Volume2 className="w-3.5 h-3.5" strokeWidth={1.5} />}
          >
            Probar voz UK
          </Button>
        </div>

        <div className="flex items-center justify-between gap-4 p-3.5 rounded-[10px] bg-[#F8F9FB] dark:bg-[#1C2230] border border-[#E5E8EF]/80 dark:border-[#242C3D]">
          <div className="text-[13px]">
            <span className="font-medium text-[#111827] dark:text-[#F1F5F9] block">Modo inmersión</span>
            <span className="text-[12px] text-[#4B5563] dark:text-[#94A3B8]">
              Priorizar definición breve en inglés al voltear tarjetas (ideal B2+).
            </span>
          </div>
          <ToggleSwitch
            checked={immersionDefs}
            onChange={setImmersionDefs}
            ariaLabel="Modo inmersión"
          />
        </div>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" iconLeft={saved ? <Check className="w-4 h-4" /> : undefined}>
          {saved ? 'Cambios guardados' : 'Guardar perfil y actualizar plan'}
        </Button>
      </div>
    </form>
  );
}
