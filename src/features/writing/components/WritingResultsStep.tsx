import { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, Mic, Volume2 } from 'lucide-react';
import type { WritingEvaluation } from '@/core/types/writing';
import { mapErrorPatternPackResponse } from '@/infrastructure/ai/mappers';
import { useAudio, useDatabase, useAiGateway } from '@/shared/hooks/useAppContexts';
import { Button } from '@/shared/ui/Button';
import { Badge } from '@/shared/ui/Badge';
import { computeSentenceDiff } from '../utils/sentenceDiff';
import { WritingResultsErrorsTab } from './WritingResultsErrorsTab';
import { WritingResultsNaturalTab } from './WritingResultsNaturalTab';
import { WritingResultsSummaryTab } from './WritingResultsSummaryTab';

export interface WritingResultsStepProps {
  evaluation: WritingEvaluation;
  submissionId: string;
  existingPatternKeys?: Set<string>;
  patternKeysWithPacks?: Set<string>;
  savedPatternKeysForSubmission?: string[];
  patternTitlesMap?: Record<string, string>;
  activatedWords?: string[];
  hintsTotal?: number | null;
  isViewingHistory?: boolean;
  onBackFromHistory?: () => void;
  onPracticeSpeaking: (naturalText: string) => void;
  onNewWriting: () => void;
  onSavedToInbox?: () => void;
  onPatternsChanged?: () => void;
}

type VersionView = 'natural' | 'minimal';
type RightTab = 'errors' | 'natural' | 'summary';

export function WritingResultsStep({
  evaluation,
  submissionId,
  existingPatternKeys = new Set(),
  patternKeysWithPacks,
  savedPatternKeysForSubmission = [],
  patternTitlesMap = {},
  activatedWords = [],
  hintsTotal = null,
  isViewingHistory = false,
  onBackFromHistory,
  onPracticeSpeaking,
  onNewWriting,
  onSavedToInbox,
  onPatternsChanged,
}: WritingResultsStepProps) {
  const { speak } = useAudio();
  const { errorRepo, inboxRepo } = useDatabase();
  const { aiGateway, defaultModel } = useAiGateway();

  const [versionView, setVersionView] = useState<VersionView>('natural');
  const [activeTab, setActiveTab] = useState<RightTab>(() => {
    if (evaluation.corrections.length > 0) return 'errors';
    if (evaluation.naturalContrasts.length > 0) return 'natural';
    return 'summary';
  });
  const [savedKeys, setSavedKeys] = useState<Set<string>>(
    () => new Set(savedPatternKeysForSubmission),
  );
  const [selectedIndices, setSelectedIndices] = useState<number[]>(() =>
    evaluation.corrections
      .map((c, idx) =>
        c.preselected && !savedPatternKeysForSubmission.includes(c.patternKey) ? idx : -1,
      )
      .filter((idx) => idx >= 0),
  );
  const [savingErrors, setSavingErrors] = useState(false);
  const [failedPackIndices, setFailedPackIndices] = useState<number[]>([]);
  const [saveErrorMsg, setSaveErrorMsg] = useState<string | null>(null);
  const [savedContrasts, setSavedContrasts] = useState<Set<number>>(new Set());

  const activeText =
    versionView === 'minimal'
      ? evaluation.cleanStructuralVersion
      : evaluation.nativeNaturalVersion;

  const correctionDiffs = useMemo(
    () =>
      evaluation.corrections.map((c) =>
        computeSentenceDiff(c.originalSentenceEn, c.correctedSentenceEn),
      ),
    [evaluation.corrections],
  );

  const needsPackCall = (patternKey: string): boolean => {
    if (!existingPatternKeys.has(patternKey)) return true;
    if (patternKeysWithPacks && !patternKeysWithPacks.has(patternKey)) return true;
    return false;
  };

  const unsavedIndices = evaluation.corrections
    .map((c, idx) => (!savedKeys.has(c.patternKey) ? idx : -1))
    .filter((idx) => idx >= 0);

  const pendingSelectedIndices = selectedIndices.filter((idx) => {
    const c = evaluation.corrections[idx];
    return c && !savedKeys.has(c.patternKey);
  });

  const allUnsavedSelected =
    unsavedIndices.length > 0 && pendingSelectedIndices.length === unsavedIndices.length;

  const aiCallsNeededCount = pendingSelectedIndices.filter((idx) => {
    const c = evaluation.corrections[idx];
    return c && needsPackCall(c.patternKey);
  }).length;

  const allCorrectionsAlreadySaved =
    evaluation.corrections.length > 0 &&
    evaluation.corrections.every((c) => savedKeys.has(c.patternKey));

  const toggleIndex = (idx: number) => {
    const c = evaluation.corrections[idx];
    if (!c || savedKeys.has(c.patternKey)) return;
    setSelectedIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx],
    );
  };

  const toggleSelectAll = () => {
    setSelectedIndices(allUnsavedSelected ? [] : unsavedIndices);
  };

  const persistIndices = async (indicesToProcess: number[], isRetryOnly = false) => {
    if (!errorRepo || indicesToProcess.length === 0) return;
    setSavingErrors(true);
    setSaveErrorMsg(null);
    const newlySavedKeys = new Set(savedKeys);
    const failed: number[] = [];

    try {
      const existingPacks = await errorRepo.listPacks();
      for (const idx of indicesToProcess) {
        const c = evaluation.corrections[idx];
        if (!c) continue;

        let pattern = await errorRepo.findByPatternKey?.(c.patternKey);
        if (!pattern || (!isRetryOnly && !newlySavedKeys.has(c.patternKey))) {
          const result = await errorRepo.upsertPatternFromEvidence({
            patternKey: c.patternKey,
            categoryCode: c.categoryCode,
            titleEs: c.titleEs,
            isL1SpanishTransfer: c.isL1SpanishTransfer,
            severity: c.severity,
            sourceType: 'WRITING_CORRECTION',
            sourceSubmissionId: submissionId,
            originalSentenceEn: c.originalSentenceEn,
            correctedSentenceEn: c.correctedSentenceEn,
            explanationEs: c.explanationEs,
          });
          pattern = result.pattern;
          newlySavedKeys.add(c.patternKey);
        }

        if (pattern && !existingPacks.has(pattern.id)) {
          try {
            const generated = await aiGateway.generateErrorPatternPack({
              patternKey: pattern.patternKey,
              categoryCode: pattern.categoryCode,
              titleEs: pattern.titleEs,
              isL1SpanishTransfer: pattern.isL1SpanishTransfer,
              severity: pattern.severity,
              originalSentenceEn: c.originalSentenceEn,
              correctedSentenceEn: c.correctedSentenceEn,
            });
            const mappedPack = mapErrorPatternPackResponse(pattern.id, generated, defaultModel);
            await errorRepo.savePatternPack(mappedPack);
            existingPacks.set(pattern.id, mappedPack);
          } catch {
            failed.push(idx);
          }
        }
      }

      setSavedKeys(newlySavedKeys);
      setFailedPackIndices(failed);
      setSelectedIndices((prev) =>
        prev.filter((idx) => {
          const c = evaluation.corrections[idx];
          return c && !newlySavedKeys.has(c.patternKey);
        }),
      );
      if (failed.length > 0) {
        setSaveErrorMsg(
          `Los errores se guardaron, pero faltan los ejercicios de ${failed.length} punto${failed.length === 1 ? '' : 's'} (revisa tu cuota o conexión).`,
        );
      }
      onPatternsChanged?.();
    } catch (err) {
      setSaveErrorMsg(
        err instanceof Error ? err.message : 'No se pudieron guardar los errores seleccionados.',
      );
    } finally {
      setSavingErrors(false);
    }
  };

  const handleSaveContrastToInbox = async (idx: number) => {
    const contrast = evaluation.naturalContrasts[idx];
    if (!contrast || !inboxRepo) return;
    await inboxRepo.addCapture({
      rawExpression: contrast.naturalAlternative,
      sourceSentence: contrast.exampleSentenceEn,
      sourceOrigin: 'WRITING',
    });
    setSavedContrasts((prev) => new Set(prev).add(idx));
    onSavedToInbox?.();
  };

  const cleanChecks = evaluation.probationChecks.filter((p) => p.outcome === 'CLEAN_USAGE');
  const relapseChecks = evaluation.probationChecks.filter((p) => p.outcome === 'RELAPSE');
  const resolvedCount = evaluation.resolvedHintIds.length;
  const showSelfRepairSummary =
    evaluation.selfRepairRate !== null && hintsTotal !== null && hintsTotal > 0;

  const saveButtonLabel =
    pendingSelectedIndices.length === 0
      ? allCorrectionsAlreadySaved || savedKeys.size > 0
        ? 'Guardados para practicar'
        : 'Selecciona errores para guardar'
      : aiCallsNeededCount > 0
        ? `Guardar y practicar (${aiCallsNeededCount} nuevo${aiCallsNeededCount === 1 ? '' : 's'} · ${aiCallsNeededCount} consulta${aiCallsNeededCount === 1 ? '' : 's'} IA)`
        : 'Guardar (0 consultas IA)';

  const metaParts: string[] = [];
  if (evaluation.corrections.length > 0) {
    metaParts.push(
      `${evaluation.corrections.length} ${evaluation.corrections.length === 1 ? 'error clave' : 'errores clave'}`,
    );
  } else {
    metaParts.push('Sin errores clave');
  }
  if (evaluation.naturalContrasts.length > 0) {
    metaParts.push(
      `${evaluation.naturalContrasts.length} ${evaluation.naturalContrasts.length === 1 ? 'alternativa natural' : 'alternativas naturales'}`,
    );
  }
  if (showSelfRepairSummary) {
    metaParts.push(`${resolvedCount}/${hintsTotal} pistas resueltas`);
  }

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-[#E5E8EF] dark:border-[#222A3A]">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {isViewingHistory && onBackFromHistory && (
              <button
                type="button"
                onClick={onBackFromHistory}
                className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#4F46E5] dark:text-indigo-300 hover:underline cursor-pointer mr-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.85} />
                Volver a mi borrador
              </button>
            )}
            {isViewingHistory && <Badge tone="neutral">Texto del historial</Badge>}
          </div>
          <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-[#111827] dark:text-[#F1F5F9] leading-tight">
            Tu revisión
          </h2>
          <p className="text-[13.5px] text-[#64748B] dark:text-[#94A3B8] tabular-nums">
            {metaParts.join(' · ')}
          </p>
        </div>

        <Button size="sm" variant="secondary" onClick={onNewWriting}>
          Escribir otro texto
        </Button>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        <section className="lg:col-span-6 lg:sticky lg:top-6 space-y-6 min-w-0">
          <div className="space-y-5">
            <div
              role="tablist"
              aria-label="Versión del texto mejorado"
              className="flex items-center gap-6 border-b border-[#E5E8EF] dark:border-[#222A3A]"
            >
              {(
                [
                  { id: 'natural', label: 'Versión natural' },
                  { id: 'minimal', label: 'Corrección mínima' },
                ] as const
              ).map((tab) => {
                const active = versionView === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setVersionView(tab.id)}
                    className={`relative pb-2.5 text-[13.5px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'text-[#111827] dark:text-[#F1F5F9]'
                        : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9]'
                    }`}
                  >
                    {tab.label}
                    {active && (
                      <span className="absolute inset-x-0 bottom-[-1px] h-[2px] rounded-full bg-[#4F46E5] dark:bg-indigo-400" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="space-y-3">
              <p className="font-editorial text-[19px] sm:text-[20px] leading-[1.78] text-[#111827] dark:text-[#F1F5F9] tracking-[-0.005em]">
                {activeText}
              </p>
              <p className="text-[12.5px] text-[#64748B] dark:text-[#94A3B8]">
                {versionView === 'minimal'
                  ? 'Conserva tus propias palabras y corrige solo lo necesario.'
                  : 'Así suena de forma más fluida y cotidiana al hablar.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Button
                size="sm"
                variant="soft"
                onClick={() => void speak(activeText, 1.0)}
                iconLeft={<Volume2 className="w-3.5 h-3.5" strokeWidth={1.7} />}
              >
                Escuchar
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => onPracticeSpeaking(evaluation.nativeNaturalVersion)}
                iconLeft={
                  <Mic
                    className="w-3.5 h-3.5 text-[#4F46E5] dark:text-indigo-400"
                    strokeWidth={1.7}
                  />
                }
              >
                Practicar esto hablando
              </Button>
            </div>
          </div>

          {(evaluation.nextFocusEs ||
            cleanChecks.length > 0 ||
            relapseChecks.length > 0 ||
            showSelfRepairSummary ||
            activatedWords.length > 0) && (
            <div className="pt-6 border-t border-[#E5E8EF] dark:border-[#222A3A] space-y-4">
              {evaluation.nextFocusEs && (
                <div className="pl-3.5 border-l-[2px] border-[#4F46E5] dark:border-indigo-400 space-y-0.5">
                  <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[#4F46E5] dark:text-indigo-300">
                    Siguiente foco:
                  </div>
                  <p className="text-[13.5px] leading-relaxed text-[#374151] dark:text-[#CBD5E1]">
                    {evaluation.nextFocusEs}
                  </p>
                </div>
              )}

              {cleanChecks.length > 0 && (
                <div className="pl-3.5 border-l-[2px] border-[#059669] dark:border-emerald-400 text-[13px] leading-relaxed text-[#065F46] dark:text-emerald-200 font-medium">
                  ¡Comprobado al escribir! Usaste correctamente{' '}
                  {cleanChecks
                    .map((g) => patternTitlesMap[g.patternKey] ?? 'esta estructura')
                    .join(', ')}{' '}
                  sin errores.
                </div>
              )}

              {relapseChecks.length > 0 && (
                <div className="pl-3.5 border-l-[2px] border-[#D97706] dark:border-amber-400 text-[13px] leading-relaxed text-[#92400E] dark:text-amber-200">
                  Detectamos de nuevo{' '}
                  <strong>
                    {relapseChecks
                      .map((r) => patternTitlesMap[r.patternKey] ?? 'un patrón anterior')
                      .join(', ')}
                  </strong>
                  : volvió a tu lista de práctica para afianzarlo.
                </div>
              )}

              {showSelfRepairSummary && (
                <div className="flex items-center gap-2 text-[13px] text-[#4B5563] dark:text-[#CBD5E1]">
                  <CheckCircle2
                    className="w-4 h-4 text-[#4F46E5] dark:text-indigo-400 shrink-0"
                    strokeWidth={1.75}
                  />
                  <span>
                    Resolviste por tu cuenta <strong>{resolvedCount}</strong> de{' '}
                    <strong>{hintsTotal}</strong> {hintsTotal === 1 ? 'pista' : 'pistas'} en tu
                    Borrador 2.
                  </span>
                </div>
              )}

              {activatedWords.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
                  <span className="text-[#64748B] dark:text-[#94A3B8]">
                    Expresiones que activaste:
                  </span>
                  {activatedWords.map((w) => (
                    <Badge key={w} tone="indigo">
                      {w}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        <section className="lg:col-span-6 space-y-5 min-w-0">
          <div className="flex items-center justify-between gap-4 border-b border-[#E5E8EF] dark:border-[#222A3A]">
            <div role="tablist" aria-label="Detalle de la revisión" className="flex items-center gap-6">
              {(
                [
                  { id: 'errors', label: 'Errores', count: evaluation.corrections.length },
                  {
                    id: 'natural',
                    label: 'Más natural',
                    count: evaluation.naturalContrasts.length,
                  },
                  { id: 'summary', label: 'Logros' },
                ] as const
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative pb-2.5 inline-flex items-center gap-1.5 text-[13.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'text-[#111827] dark:text-[#F1F5F9]'
                        : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {'count' in tab && tab.count > 0 && (
                      <span
                        className={`text-[11px] font-semibold tabular-nums px-1.5 py-0.2 rounded-full ${
                          active
                            ? 'bg-[#EEF2FF] text-[#4F46E5] dark:bg-indigo-500/20 dark:text-indigo-300'
                            : 'bg-[#EEF1F6] text-[#64748B] dark:bg-[#1E2534] dark:text-[#94A3B8]'
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                    {active && (
                      <span className="absolute inset-x-0 bottom-[-1px] h-[2px] rounded-full bg-[#4F46E5] dark:bg-indigo-400" />
                    )}
                  </button>
                );
              })}
            </div>

            {activeTab === 'errors' && unsavedIndices.length >= 2 && (
              <button
                type="button"
                onClick={toggleSelectAll}
                className="pb-2.5 text-[12px] font-medium text-[#4F46E5] dark:text-indigo-300 hover:underline cursor-pointer whitespace-nowrap"
              >
                {allUnsavedSelected ? 'Ninguno' : 'Todos'}
              </button>
            )}
          </div>

          {activeTab === 'errors' && (
            <WritingResultsErrorsTab
              submissionId={submissionId}
              corrections={evaluation.corrections}
              correctionDiffs={correctionDiffs}
              existingPatternKeys={existingPatternKeys}
              patternKeysWithPacks={patternKeysWithPacks}
              savedKeys={savedKeys}
              selectedIndices={selectedIndices}
              pendingSelectedIndices={pendingSelectedIndices}
              allCorrectionsAlreadySaved={allCorrectionsAlreadySaved}
              savingErrors={savingErrors}
              failedPackIndices={failedPackIndices}
              saveErrorMsg={saveErrorMsg}
              saveButtonLabel={saveButtonLabel}
              onToggleIndex={toggleIndex}
              onPersistIndices={(indices, isRetry) => void persistIndices(indices, isRetry)}
              onSpeak={(text) => void speak(text, 1.0)}
            />
          )}

          {activeTab === 'natural' && (
            <WritingResultsNaturalTab
              naturalContrasts={evaluation.naturalContrasts}
              savedContrasts={savedContrasts}
              onSaveToInbox={(idx) => void handleSaveContrastToInbox(idx)}
              onSpeak={(text) => void speak(text, 1.0)}
            />
          )}

          {activeTab === 'summary' && (
            <WritingResultsSummaryTab
              overallFeedbackEs={evaluation.overallFeedbackEs}
              achievementsEs={evaluation.achievementsEs}
              qualitativeNotes={evaluation.qualitativeNotes}
            />
          )}
        </section>
      </div>
    </div>
  );
}
