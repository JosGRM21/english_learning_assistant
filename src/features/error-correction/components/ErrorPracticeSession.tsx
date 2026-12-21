import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Volume2 } from 'lucide-react';
import {
  ErrorAnswerValidator,
  ErrorMasteryModel,
  type ErrorSessionExercise,
} from '@/core/error-correction/ErrorMasteryModel';
import type { ErrorEvidence } from '@/core/types/error-correction';
import { getLocalDateString } from '@/shared/utils/date';
import { useAudio, useDatabase } from '@/shared/hooks/useAppContexts';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';
import { ProgressBar } from '@/shared/ui/ProgressBar';

export interface ErrorPracticeSessionProps {
  exercises: ErrorSessionExercise[];
  evidencesMap: Map<string, ErrorEvidence[]>;
  onFinish: () => void;
}

export function ErrorPracticeSession({
  exercises,
  evidencesMap,
  onFinish,
}: ErrorPracticeSessionProps) {
  const { errorRepo, activityRepo } = useDatabase();
  const { speak } = useAudio();

  const [index, setIndex] = useState(0);
  const [clozeInput, setClozeInput] = useState('');
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    answered: boolean;
    isCorrect: boolean;
    wasMinorTypo: boolean;
    positiveSentenceEn: string;
    messageEs: string;
  } | null>(null);

  const model = useMemo(() => new ErrorMasteryModel(), []);
  const startTimeRef = useRef(Date.now());
  const itemShownAtRef = useRef(Date.now());

  const current = exercises[index];

  useEffect(() => {
    setClozeInput('');
    setSelectedChoice(null);
    setFeedback(null);
    itemShownAtRef.current = Date.now();
  }, [index]);

  const contrastOptions = useMemo(() => {
    if (!current || current.exerciseType !== 'STEP_2_CONTRAST') return [];
    const drill = current.pack.contrastDrills[current.drillIndex % current.pack.contrastDrills.length];
    if (!drill) return [];
    const flip = (index + current.drillIndex) % 2 === 0;
    return flip
      ? [
          { sentence: drill.naturalSentenceEn, isNatural: true, whyEs: drill.whyNaturalEs },
          { sentence: drill.l1TrapSentenceEn, isNatural: false, whyEs: drill.whyNaturalEs },
        ]
      : [
          { sentence: drill.l1TrapSentenceEn, isNatural: false, whyEs: drill.whyNaturalEs },
          { sentence: drill.naturalSentenceEn, isNatural: true, whyEs: drill.whyNaturalEs },
        ];
  }, [current, index]);

  if (!current) {
    return (
      <Card padding="lg" className="max-w-xl mx-auto text-center space-y-4">
        <CheckCircle2 className="w-8 h-8 text-[#10B981] mx-auto" strokeWidth={1.5} />
        <h3 className="text-[18px] font-semibold">¡Buena práctica de corrección!</h3>
        <p className="text-[13.5px] text-[#4B5563] dark:text-[#94A3B8]">
          Reforzaste los puntos más frecuentes de tu escritura. Se guardó tu tiempo en el plan de hoy.
        </p>
        <Button onClick={onFinish}>Volver a mis errores</Button>
      </Card>
    );
  }

  const recordOutcome = async (
    isCorrect: boolean,
    wasMinorTypo: boolean,
    positiveSentenceEn: string,
    messageEs: string,
  ) => {
    if (!errorRepo) return;
    const elapsedMs = Date.now() - itemShownAtRef.current;
    const res = model.recordDrillAttempt(current.pattern, isCorrect, wasMinorTypo);

    const drillTypeMap = {
      STEP_1_UNDERSTAND: 'UNDERSTAND',
      STEP_2_CONTRAST: 'CONTRAST',
      STEP_2_CLOZE: 'CLOZE',
    } as const;

    await errorRepo.saveDrillProgress(res.updatedPattern, {
      patternId: current.pattern.id,
      stageAtAttempt: current.pattern.stage,
      drillType: drillTypeMap[current.exerciseType],
      isCorrect,
      wasMinorTypo,
      elapsedMs,
    });

    setFeedback({
      answered: true,
      isCorrect,
      wasMinorTypo,
      positiveSentenceEn,
      messageEs,
    });
    void speak(positiveSentenceEn, 1.0);
  };

  const handleNext = async () => {
    if (index + 1 >= exercises.length && activityRepo) {
      const mins = Math.min(20, Math.max(2, Math.round((Date.now() - startTimeRef.current) / 60000)));
      await activityRepo.logActivity({
        activityDate: getLocalDateString(),
        planTaskId: 'plan_error_polish',
        module: 'ERRORS',
        durationMinutes: mins,
      });
    }
    setIndex((i) => i + 1);
  };

  const evidence = (evidencesMap.get(current.pattern.id) ?? [])[0];
  const clozeDrill =
    current.pack.variableClozeDrills[
      current.drillIndex % Math.max(1, current.pack.variableClozeDrills.length)
    ];

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div className="flex items-center justify-between text-[12.5px] text-[#4B5563] dark:text-[#CBD5E1] tabular-nums">
        <span>
          Ejercicio {index + 1} de {exercises.length}
        </span>
        <span>{current.pattern.titleEs}</span>
      </div>
      <ProgressBar value={index + 1} max={exercises.length} />

      <Card padding="lg" className="space-y-4">
        {current.exerciseType === 'STEP_1_UNDERSTAND' && (
          <div className="space-y-4">
            <p className="text-[12px] font-medium uppercase tracking-wider text-[#4F46E5] dark:text-indigo-300">
              Paso 1 · Entender la diferencia
            </p>
            <p className="text-[14.5px] text-[#111827] dark:text-[#F1F5F9]">
              {current.pack.contrastiveRuleEs}
            </p>

            {evidence && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
                <div className="p-3 rounded-[8px] bg-[#FEE2E2]/45 dark:bg-rose-500/12 border border-[#EF4444]/20 dark:border-rose-400/25">
                  <div className="text-[11.5px] font-medium text-[#B91C1C] dark:text-rose-300 mb-1">
                    Tu frase original
                  </div>
                  <p className="text-[#111827] dark:text-[#F1F5F9]">{evidence.originalSentenceEn}</p>
                </div>
                <div className="p-3 rounded-[8px] bg-[#DCFCE7]/50 dark:bg-emerald-500/12 border border-[#10B981]/25 dark:border-emerald-400/25">
                  <div className="text-[11.5px] font-medium text-[#047857] dark:text-emerald-300 mb-1">
                    Forma natural
                  </div>
                  <p className="font-medium text-[#111827] dark:text-[#F1F5F9]">
                    {evidence.correctedSentenceEn}
                  </p>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-[12.5px] font-medium text-[#4B5563] dark:text-[#CBD5E1]">
                Ejemplos correctos para tu oído:
              </p>
              {current.pack.anchorExamples.map((ex, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-[8px] bg-[#F8F9FB] dark:bg-[#1C2230] flex items-center justify-between gap-2"
                >
                  <span className="text-[13.5px] text-[#111827] dark:text-[#F1F5F9]">{ex}</span>
                  <button
                    type="button"
                    onClick={() => void speak(ex, 1.0)}
                    className="p-1.5 rounded-[8px] text-[#4F46E5] dark:text-indigo-300 hover:bg-[#EEF2FF] dark:hover:bg-indigo-500/20 cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" strokeWidth={1.5} />
                  </button>
                </div>
              ))}
            </div>

            {!feedback && (
              <div className="flex justify-end">
                <Button
                  onClick={() =>
                    void recordOutcome(
                      true,
                      false,
                      current.pack.anchorExamples[0] ?? '',
                      '¡Listo! Ahora lo practicaremos en frases nuevas.',
                    )
                  }
                >
                  Entendido, seguir
                </Button>
              </div>
            )}
          </div>
        )}

        {current.exerciseType === 'STEP_2_CONTRAST' && (
          <div className="space-y-4">
            <p className="text-[12px] font-medium uppercase tracking-wider text-[#4F46E5] dark:text-indigo-300">
              Paso 2 · ¿Cuál frase suena natural en inglés?
            </p>
            <div className="space-y-2.5">
              {contrastOptions.map((opt, i) => {
                if (feedback?.answered && !opt.isNatural) return null;
                return (
                  <button
                    key={i}
                    type="button"
                    disabled={Boolean(feedback?.answered)}
                    onClick={() => {
                      setSelectedChoice(opt.sentence);
                      const natural = contrastOptions.find((o) => o.isNatural)!;
                      void recordOutcome(
                        opt.isNatural,
                        false,
                        natural.sentence,
                        opt.isNatural
                          ? `¡Correcto! ${opt.whyEs}`
                          : `La forma natural es: "${natural.sentence}". ${opt.whyEs}`,
                      );
                    }}
                    className={`w-full text-left p-3.5 rounded-[8px] border text-[14px] transition-colors cursor-pointer ${
                      feedback?.answered && opt.isNatural
                        ? 'border-[#10B981] dark:border-emerald-400/40 bg-[#DCFCE7]/50 dark:bg-emerald-500/15 text-[#047857] dark:text-emerald-200 font-medium'
                        : selectedChoice === opt.sentence
                          ? 'border-[#4F46E5] dark:border-indigo-400 bg-[#EEF2FF] dark:bg-indigo-500/15 text-[#111827] dark:text-[#F1F5F9]'
                          : 'border-[#E5E8EF] dark:border-[#242C3D] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F8F9FB] dark:hover:bg-[#1C2230]'
                    }`}
                  >
                    {opt.sentence}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {current.exerciseType === 'STEP_2_CLOZE' && clozeDrill && (
          <div className="space-y-4">
            <p className="text-[12px] font-medium uppercase tracking-wider text-[#4F46E5] dark:text-indigo-300">
              Paso 2 · Completa la frase nueva
            </p>

            <p className="text-[17px] font-medium text-[#111827] dark:text-[#F1F5F9]">
              {clozeDrill.sentenceWithBlank}
            </p>
            <p className="text-[13px] text-[#4B5563] dark:text-[#CBD5E1]">
              Pista: {clozeDrill.hintEs}
            </p>

            <div className="flex gap-2">
              <input
                autoFocus
                type="text"
                disabled={Boolean(feedback?.answered)}
                value={clozeInput}
                onChange={(e) => setClozeInput(e.target.value)}
                placeholder="Escribe el fragmento que falta..."
                className="flex-1 h-9.5 px-3 rounded-[8px] border border-[#E5E8EF] dark:border-[#242C3D] bg-[#F8F9FB] dark:bg-[#1C2230] text-[13.5px] text-[#111827] dark:text-[#F1F5F9]"
              />
              {!feedback?.answered && (
                <Button
                  onClick={() => {
                    const check = ErrorAnswerValidator.validateCloze(
                      clozeInput,
                      clozeDrill.expectedAnswer,
                      clozeDrill.acceptedVariants,
                    );
                    void recordOutcome(
                      check.isCorrect,
                      check.wasMinorTypo,
                      clozeDrill.fullSentenceEn,
                      check.feedbackEs,
                    );
                  }}
                >
                  Comprobar
                </Button>
              )}
            </div>
          </div>
        )}

        {feedback?.answered && (
          <div className="pt-4 border-t border-[#E5E8EF] dark:border-[#242C3D] space-y-3">
            <div
              className={`p-3 rounded-[8px] text-[13px] border flex items-center justify-between gap-3 ${
                feedback.isCorrect
                  ? 'bg-[#DCFCE7] dark:bg-emerald-500/15 border-transparent dark:border-emerald-400/25 text-[#047857] dark:text-emerald-200'
                  : feedback.wasMinorTypo
                    ? 'bg-[#FEF3C7] dark:bg-amber-500/15 border-transparent dark:border-amber-400/25 text-[#B45309] dark:text-amber-200'
                    : 'bg-[#EEF2FF] dark:bg-indigo-500/15 border-transparent dark:border-indigo-400/25 text-[#4F46E5] dark:text-indigo-200'
              }`}
            >
              <div>
                <p className="font-medium">{feedback.messageEs}</p>
                <p className="text-[12.5px] opacity-90 mt-0.5">{feedback.positiveSentenceEn}</p>
              </div>
              <button
                type="button"
                onClick={() => void speak(feedback.positiveSentenceEn, 1.0)}
                className="p-1.5 rounded-[8px] bg-white/70 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 cursor-pointer shrink-0"
              >
                <Volume2 className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <div className="flex justify-end">
              <Button
                onClick={() => void handleNext()}
                iconRight={<ArrowRight className="w-4 h-4" strokeWidth={1.5} />}
              >
                {index + 1 >= exercises.length ? 'Terminar sesión' : 'Siguiente'}
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
