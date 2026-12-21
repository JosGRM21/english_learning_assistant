import { useState } from 'react';
import { ArrowRight, Check, Sparkles } from 'lucide-react';
import type { AccentPreference, CefrLevel, LearningFocus } from '@/core/types/profile';
import { useProfile } from '@/shared/hooks/useAppContexts';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';
import { ProgressBar } from '@/shared/ui/ProgressBar';

const CEFR_EXAMPLES: Array<{ level: CefrLevel; title: string; example: string }> = [
  { level: 'A1', title: 'A1 · Inicial', example: 'Entiendo frases muy simples y presentaciones.' },
  { level: 'A2', title: 'A2 · Básico', example: 'Puedo describir mi rutina y hablar de cosas cotidianas.' },
  { level: 'B1', title: 'B1 · Intermedio', example: 'Me desenvuelvo en viajes y entiendo ideas principales.' },
  { level: 'B2', title: 'B2 · Intermedio Alto', example: 'Leo artículos y converso con fluidez aunque cometa algunos fallos.' },
  { level: 'C1', title: 'C1 · Avanzado', example: 'Me expreso con soltura y busco naturalidad y precisión.' },
  { level: 'C2', title: 'C2 · Maestría', example: 'Comprendo prácticamente todo y afino matices sutiles.' },
];

const FOCUS_OPTIONS: Array<{ id: LearningFocus; label: string; hint: string }> = [
  {
    id: 'CONVERSATION',
    label: 'Conversación diaria',
    hint: 'Comunicarme con naturalidad y soltura en situaciones reales.',
  },
  {
    id: 'GENERAL',
    label: 'Inglés general',
    hint: 'Equilibrio entre comprensión, escritura cotidiana y habla.',
  },
  {
    id: 'WORK_TECH',
    label: 'Trabajo y tecnología',
    hint: 'Expresarme bien en reuniones, proyectos y contextos profesionales.',
  },
  {
    id: 'EXAM',
    label: 'Preparación de examen',
    hint: 'Mayor atención a estructura, precisión y claridad escrita.',
  },
];

export function OnboardingWizard() {
  const { profile, updateProfile } = useProfile();
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [currentCefr, setCurrentCefr] = useState<CefrLevel>(profile?.currentCefr ?? 'B1');
  const [targetCefr, setTargetCefr] = useState<CefrLevel>(profile?.targetCefr ?? 'C1');
  const [learningFocus, setLearningFocus] = useState<LearningFocus>(profile?.learningFocus ?? 'CONVERSATION');
  const [sameEveryDay, setSameEveryDay] = useState(true);
  const [weekdayMin, setWeekdayMin] = useState(45);
  const [weekendMin, setWeekendMin] = useState(45);
  const [minimumViableMin, setMinimumViableMin] = useState(15);
  const [accent, setAccent] = useState<AccentPreference>('US');
  const [saving, setSaving] = useState(false);

  const handleFinish = async () => {
    setSaving(true);
    try {
      await updateProfile({
        currentCefr,
        targetCefr,
        learningFocus,
        dailyBudgetMinutes: weekdayMin,
        weekendBudgetMinutes: sameEveryDay ? weekdayMin : weekendMin,
        minimumViableMinutes: minimumViableMin,
        accentPreference: accent,
        onboardingCompleted: true,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FB] dark:bg-[#0F1117] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-2xl space-y-5">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EEF2FF] dark:bg-indigo-500/18 text-[#4F46E5] dark:text-indigo-300 border border-transparent dark:border-indigo-400/25 text-[12px] font-medium">
            <Sparkles className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Configuración rápida · 100% sin conexión</span>
          </div>
          <h1 className="text-[22px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
            Adaptemos tu ruta de inglés
          </h1>
          <p className="text-[13.5px] text-[#4B5563] dark:text-[#94A3B8]">
            Paso {step} de 3 · Podrás ajustar cualquiera de estas preferencias cuando quieras.
          </p>
        </div>

        <ProgressBar value={step} max={3} />

        <Card padding="lg">
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <p className="text-[13px] font-medium text-[#111827] dark:text-[#F1F5F9] mb-2">
                  Tu nivel aproximado hoy
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {CEFR_EXAMPLES.map((item) => {
                    const active = currentCefr === item.level;
                    return (
                      <button
                        key={item.level}
                        type="button"
                        onClick={() => setCurrentCefr(item.level)}
                        className={`text-left p-3 rounded-[8px] border transition-colors cursor-pointer ${
                          active
                            ? 'border-[#4F46E5] bg-[#EEF2FF] dark:bg-[#4F46E5]/20'
                            : 'border-[#E5E8EF] dark:border-[#252B3B] hover:bg-[#F8F9FB] dark:hover:bg-[#1F2433]'
                        }`}
                      >
                        <div className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                          {item.title}
                        </div>
                        <div className="text-[12px] text-[#4B5563] dark:text-[#94A3B8] mt-0.5">
                          {item.example}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[13px] font-medium text-[#111827] dark:text-[#F1F5F9] mb-1.5">
                  Meta que quieres alcanzar
                </label>
                <div className="flex flex-wrap gap-2">
                  {(['A2', 'B1', 'B2', 'C1', 'C2'] as CefrLevel[]).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setTargetCefr(lvl)}
                      className={`px-3.5 py-1.5 rounded-[8px] text-[13px] font-medium border cursor-pointer ${
                        targetCefr === lvl
                          ? 'bg-[#4F46E5] text-white border-transparent'
                          : 'bg-white dark:bg-[#131620] border-[#E5E8EF] dark:border-[#252B3B] text-[#4B5563]'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-[15px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                  Elige tu enfoque principal
                </h2>
                <p className="text-[13px] text-[#4B5563] dark:text-[#94A3B8] mt-0.5">
                  Esto ayuda a adaptar mejor tus recomendaciones y consignas de práctica.
                </p>
              </div>

              <div className="space-y-2.5">
                {FOCUS_OPTIONS.map((opt) => {
                  const selected = learningFocus === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setLearningFocus(opt.id)}
                      className={`w-full text-left p-3.5 rounded-[8px] border transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                        selected
                          ? 'border-[#4F46E5] bg-[#EEF2FF] dark:bg-[#4F46E5]/20'
                          : 'border-[#E5E8EF] dark:border-[#252B3B] hover:bg-[#F8F9FB] dark:hover:bg-[#1F2433]'
                      }`}
                    >
                      <div>
                        <div className="text-[13.5px] font-medium text-[#111827] dark:text-[#F1F5F9]">
                          {opt.label}
                        </div>
                        <div className="text-[12.5px] text-[#4B5563] dark:text-[#94A3B8] mt-0.5">
                          {opt.hint}
                        </div>
                      </div>
                      {selected && <Check className="w-4 h-4 text-[#4F46E5] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-[15px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                  Tu tiempo real y preferencia de voz
                </h2>
                <p className="text-[13px] text-[#4B5563] dark:text-[#94A3B8] mt-0.5">
                  Crearemos una guía semanal simple que podrás editar cuando quieras.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <input
                  id="sameEveryDay"
                  type="checkbox"
                  checked={sameEveryDay}
                  onChange={(e) => setSameEveryDay(e.target.checked)}
                  className="rounded-[4px]"
                />
                <label htmlFor="sameEveryDay" className="text-[13px] text-[#4B5563] dark:text-[#CBD5E1]">
                  Dedicar el mismo tiempo todos los días
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12.5px] font-medium mb-1">
                    {sameEveryDay ? 'Minutos por día' : 'Minutos entre semana (L–V)'}
                  </label>
                  <input
                    type="number"
                    min={15}
                    max={240}
                    value={weekdayMin}
                    onChange={(e) => setWeekdayMin(Number(e.target.value))}
                    className="w-full h-9.5 px-3 rounded-[8px] border border-[#E5E8EF] dark:border-[#252B3B] bg-[#F8F9FB] dark:bg-[#131620] text-[13.5px] tabular-nums"
                  />
                </div>

                {!sameEveryDay && (
                  <div>
                    <label className="block text-[12.5px] font-medium mb-1">
                      Minutos fin de semana (S–D)
                    </label>
                    <input
                      type="number"
                      min={15}
                      max={240}
                      value={weekendMin}
                      onChange={(e) => setWeekendMin(Number(e.target.value))}
                      className="w-full h-9.5 px-3 rounded-[8px] border border-[#E5E8EF] dark:border-[#252B3B] bg-[#F8F9FB] dark:bg-[#131620] text-[13.5px] tabular-nums"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[12.5px] font-medium mb-1">
                    Modo día ocupado (min)
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={30}
                    value={minimumViableMin}
                    onChange={(e) => setMinimumViableMin(Number(e.target.value))}
                    className="w-full h-9.5 px-3 rounded-[8px] border border-[#E5E8EF] dark:border-[#252B3B] bg-[#F8F9FB] dark:bg-[#131620] text-[13.5px] tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-[12.5px] font-medium mb-1">Acento de audio local</label>
                  <div className="flex gap-2">
                    {(['US', 'UK'] as AccentPreference[]).map((acc) => (
                      <button
                        key={acc}
                        type="button"
                        onClick={() => setAccent(acc)}
                        className={`flex-1 h-9.5 rounded-[8px] border text-[13px] font-medium cursor-pointer ${
                          accent === acc
                            ? 'bg-[#4F46E5] text-white border-transparent'
                            : 'border-[#E5E8EF] dark:border-[#252B3B] bg-[#F8F9FB] dark:bg-[#131620] text-[#4B5563]'
                        }`}
                      >
                        {acc === 'US' ? 'Estados Unidos' : 'Reino Unido'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-6 mt-6 border-t border-[#E5E8EF] dark:border-[#252B3B]">
            <Button
              variant="ghost"
              disabled={step === 1}
              onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3) : 1))}
            >
              Atrás
            </Button>

            {step < 3 ? (
              <Button
                onClick={() => setStep((s) => ((s + 1) as 1 | 2 | 3))}
                iconRight={<ArrowRight className="w-4 h-4" />}
              >
                Continuar
              </Button>
            ) : (
              <Button
                loading={saving}
                onClick={() => void handleFinish()}
                iconLeft={<Check className="w-4 h-4" />}
              >
                Empezar a aprender
              </Button>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
