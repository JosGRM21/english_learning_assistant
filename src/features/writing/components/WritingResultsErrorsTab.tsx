import { AlertCircle, Check, CheckCircle2, Languages, Minus, Plus, Sparkles, Volume2 } from 'lucide-react';
import type { WritingCorrectionCandidate } from '@/core/types/writing';
import { Button } from '@/shared/ui/Button';
import { Badge } from '@/shared/ui/Badge';
import type { SentenceDiffResult } from '../utils/sentenceDiff';

export interface WritingResultsErrorsTabProps {
  submissionId: string;
  corrections: WritingCorrectionCandidate[];
  correctionDiffs: SentenceDiffResult[];
  existingPatternKeys: Set<string>;
  patternKeysWithPacks?: Set<string>;
  savedKeys: Set<string>;
  selectedIndices: number[];
  pendingSelectedIndices: number[];
  allCorrectionsAlreadySaved: boolean;
  savingErrors: boolean;
  failedPackIndices: number[];
  saveErrorMsg: string | null;
  saveButtonLabel: string;
  onToggleIndex: (idx: number) => void;
  onPersistIndices: (indices: number[], isRetryOnly: boolean) => void;
  onSpeak: (text: string) => void;
}

export function WritingResultsErrorsTab({
  submissionId,
  corrections,
  correctionDiffs,
  existingPatternKeys,
  patternKeysWithPacks,
  savedKeys,
  selectedIndices,
  pendingSelectedIndices,
  allCorrectionsAlreadySaved,
  savingErrors,
  failedPackIndices,
  saveErrorMsg,
  saveButtonLabel,
  onToggleIndex,
  onPersistIndices,
  onSpeak,
}: WritingResultsErrorsTabProps) {
  return (
    <div className="space-y-5">
      {saveErrorMsg && (
        <div className="p-3.5 rounded-[8px] bg-[#FEE2E2]/55 dark:bg-rose-500/12 border-l-[2px] border-l-[#DC2626] dark:border-l-rose-400 text-[13px] text-[#B91C1C] dark:text-rose-200 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {saveErrorMsg}
          </span>
          {failedPackIndices.length > 0 && (
            <Button
              size="sm"
              variant="secondary"
              loading={savingErrors}
              onClick={() => onPersistIndices(failedPackIndices, true)}
            >
              Reintentar ejercicios ({failedPackIndices.length})
            </Button>
          )}
        </div>
      )}

      {corrections.length > 0 ? (
        <>
          <div className="divide-y divide-[#E5E8EF]/90 dark:divide-[#222A3A]">
            {corrections.map((c, idx) => {
              const isSavedFromThisSubmission = savedKeys.has(c.patternKey);
              const checked = isSavedFromThisSubmission || selectedIndices.includes(idx);
              const isExisting = existingPatternKeys.has(c.patternKey);
              const missingPack =
                isExisting &&
                Boolean(patternKeysWithPacks) &&
                !patternKeysWithPacks!.has(c.patternKey);
              const diff = correctionDiffs[idx];
              const checkboxId = `writing-err-${submissionId}-${idx}`;

              return (
                <article
                  key={`${c.patternKey}_${idx}`}
                  className={`py-5 first:pt-1 space-y-3.5 ${
                    isSavedFromThisSubmission ? 'opacity-75' : ''
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-[14.5px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      {c.titleEs}
                    </h4>
                    {c.isL1SpanishTransfer && (
                      <Badge tone="neutral">
                        <Languages className="w-3 h-3 text-[#64748B] dark:text-[#94A3B8]" />
                        Frecuente desde español
                      </Badge>
                    )}
                    {isSavedFromThisSubmission ? (
                      <Badge tone="success">Guardado</Badge>
                    ) : isExisting && !missingPack ? (
                      <Badge tone="neutral">Ya registrado · 0 IA</Badge>
                    ) : missingPack ? (
                      <Badge tone="warning">Falta pack · 1 IA</Badge>
                    ) : null}
                  </div>

                  <div className="space-y-1.5 text-[14.5px] leading-[1.65]">
                    <div className="flex items-baseline gap-2.5">
                      <span
                        aria-hidden="true"
                        className="inline-flex items-center justify-center w-4 shrink-0 text-[#DC2626]/85 dark:text-rose-400"
                      >
                        <Minus className="w-3.5 h-3.5" strokeWidth={2.5} />
                      </span>
                      <p className="text-[#64748B] dark:text-[#94A3B8] flex-1 min-w-0">
                        {diff.originalParts.map((part, pIdx) =>
                          part.changed ? (
                            <span
                              key={pIdx}
                              className="px-1 py-0.5 mx-[1px] rounded-[4px] bg-rose-100/90 dark:bg-rose-500/18 text-rose-800 dark:text-rose-200 line-through decoration-rose-400/80 dark:decoration-rose-300/75"
                            >
                              {part.text}
                            </span>
                          ) : (
                            <span key={pIdx}>{part.text}</span>
                          ),
                        )}
                      </p>
                    </div>

                    <div className="flex items-baseline gap-2.5">
                      <span
                        aria-hidden="true"
                        className="inline-flex items-center justify-center w-4 shrink-0 text-[#059669] dark:text-emerald-400"
                      >
                        <Plus className="w-3.5 h-3.5" strokeWidth={2.5} />
                      </span>
                      <div className="flex items-start justify-between gap-2 flex-1 min-w-0">
                        <p className="text-[#111827] dark:text-[#F1F5F9] flex-1 min-w-0">
                          {diff.correctedParts.map((part, pIdx) =>
                            part.changed ? (
                              <span
                                key={pIdx}
                                className="px-1 py-0.5 mx-[1px] rounded-[4px] bg-emerald-100/90 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 font-semibold"
                              >
                                {part.text}
                              </span>
                            ) : (
                              <span key={pIdx}>{part.text}</span>
                            ),
                          )}
                        </p>
                        <button
                          type="button"
                          onClick={() => onSpeak(c.correctedSentenceEn)}
                          title="Escuchar frase correcta"
                          aria-label={`Escuchar frase correcta: ${c.correctedSentenceEn}`}
                          className="p-1 -mt-0.5 rounded-[6px] text-[#64748B] dark:text-[#94A3B8] hover:text-[#4F46E5] dark:hover:text-indigo-300 hover:bg-[#EEF2FF] dark:hover:bg-indigo-500/15 transition-colors cursor-pointer shrink-0"
                        >
                          <Volume2 className="w-4 h-4" strokeWidth={1.65} />
                        </button>
                      </div>
                    </div>
                  </div>

                  <p className="pl-[26px] text-[13px] leading-relaxed text-[#4B5563] dark:text-[#CBD5E1]">
                    <span className="font-semibold text-[#374151] dark:text-[#E2E8F0] mr-1.5">
                      ¿Por qué?
                    </span>
                    {c.explanationEs}
                  </p>

                  <div className="pl-[26px] pt-0.5">
                    <label
                      htmlFor={checkboxId}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-medium transition-colors border select-none ${
                        isSavedFromThisSubmission
                          ? 'bg-[#DCFCE7]/70 dark:bg-emerald-500/15 border-[#10B981]/30 dark:border-emerald-400/25 text-[#047857] dark:text-emerald-300 cursor-default'
                          : checked
                            ? 'bg-[#EEF2FF] dark:bg-indigo-500/18 border-[#4F46E5]/35 dark:border-indigo-400/40 text-[#4338CA] dark:text-indigo-200 cursor-pointer'
                            : 'bg-transparent border-[#CBD5E1] dark:border-[#34405A] text-[#4B5563] dark:text-[#94A3B8] hover:border-[#94A3B8] dark:hover:border-[#4B5A75] hover:text-[#111827] dark:hover:text-[#F1F5F9] cursor-pointer'
                      }`}
                    >
                      <input
                        id={checkboxId}
                        type="checkbox"
                        checked={checked}
                        disabled={isSavedFromThisSubmission}
                        onChange={() => onToggleIndex(idx)}
                        className="peer sr-only"
                      />
                      {checked ? (
                        <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} />
                      ) : (
                        <Plus className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
                      )}
                      <span>
                        {isSavedFromThisSubmission
                          ? 'En tu lista de práctica'
                          : checked
                            ? 'Incluido para practicar'
                            : 'Incluir en práctica'}
                      </span>
                    </label>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="pt-4 border-t border-[#E5E8EF] dark:border-[#222A3A] flex flex-wrap items-center justify-between gap-3">
            <span className="text-[12.5px] text-[#64748B] dark:text-[#94A3B8] tabular-nums">
              {pendingSelectedIndices.length === 0
                ? allCorrectionsAlreadySaved
                  ? 'Todos los errores están guardados.'
                  : 'Elige los que quieras reforzar.'
                : `${pendingSelectedIndices.length} ${pendingSelectedIndices.length === 1 ? 'seleccionado' : 'seleccionados'}`}
            </span>
            <Button
              size="sm"
              disabled={pendingSelectedIndices.length === 0}
              loading={savingErrors}
              onClick={() => onPersistIndices(pendingSelectedIndices, false)}
              iconLeft={
                pendingSelectedIndices.length === 0 && savedKeys.size > 0 ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )
              }
            >
              {saveButtonLabel}
            </Button>
          </div>
        </>
      ) : (
        <div className="py-6 pl-3.5 border-l-[2px] border-[#059669] dark:border-emerald-400 flex items-center gap-2.5 text-[14px] text-[#047857] dark:text-emerald-300">
          <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} />
          <span>¡No aparecieron errores repetitivos importantes en este texto!</span>
        </div>
      )}
    </div>
  );
}
