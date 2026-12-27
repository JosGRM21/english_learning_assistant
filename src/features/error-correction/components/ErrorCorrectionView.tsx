import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronDown, Play, Plus, RefreshCw } from 'lucide-react';
import {
  ErrorMasteryModel,
  ErrorSessionBuilder,
  type ErrorSessionExercise,
} from '@/core/error-correction/ErrorMasteryModel';
import {
  ERROR_CATEGORY_LABELS_ES,
  type ErrorCategoryCode,
  type ErrorEvidence,
  type ErrorPattern,
  type ErrorPatternPack,
} from '@/core/types/error-correction';
import { mapErrorPatternPackResponse } from '@/infrastructure/ai/mappers';
import { useAiGateway, useDatabase } from '@/shared/hooks/useAppContexts';
import { PageHeader } from '@/shared/ui/PageHeader';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';
import { Badge } from '@/shared/ui/Badge';
import { ProgressBar } from '@/shared/ui/ProgressBar';
import { Modal } from '@/shared/ui/Modal';
import { EmptyState } from '@/shared/ui/EmptyState';
import { SegmentedControl } from '@/shared/ui/SegmentedControl';
import { ErrorPracticeSession } from './ErrorPracticeSession';

type ErrorStatusFilter = 'ALL' | 'ACTIVE' | 'PROBATION' | 'MASTERED';

export function ErrorCorrectionView() {
  const { errorRepo } = useDatabase();
  const { aiGateway, hasActiveKey, defaultModel } = useAiGateway();

  const [patterns, setPatterns] = useState<ErrorPattern[]>([]);
  const [packsMap, setPacksMap] = useState<Map<string, ErrorPatternPack>>(new Map());
  const [evidencesMap, setEvidencesMap] = useState<Map<string, ErrorEvidence[]>>(new Map());
  const [activeSession, setActiveSession] = useState<ErrorSessionExercise[] | null>(null);
  const [retryingPatternId, setRetryingPatternId] = useState<string | null>(null);
  const [retryErrorMsg, setRetryErrorMsg] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<ErrorStatusFilter>('ALL');

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [titleEs, setTitleEs] = useState('');
  const [categoryCode, setCategoryCode] = useState<ErrorCategoryCode>('L1_PREPOSITION_CALQUE');
  const [originalSentence, setOriginalSentence] = useState('');
  const [correctedSentence, setCorrectedSentence] = useState('');
  const [creating, setCreating] = useState(false);

  const loadData = useCallback(async () => {
    if (!errorRepo) return;
    const [pats, packs] = await Promise.all([errorRepo.listPatterns(), errorRepo.listPacks()]);
    const evMap = new Map<string, ErrorEvidence[]>();
    for (const p of pats) {
      evMap.set(p.id, await errorRepo.listEvidencesForPattern(p.id));
    }
    setPatterns(pats);
    setPacksMap(packs);
    setEvidencesMap(evMap);
  }, [errorRepo]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const generateAndSavePack = async (
    pattern: ErrorPattern,
    original: string,
    corrected: string,
  ) => {
    if (!errorRepo) return;
    if (hasActiveKey) {
      const generated = await aiGateway.generateErrorPatternPack({
        patternKey: pattern.patternKey,
        categoryCode: pattern.categoryCode,
        titleEs: pattern.titleEs,
        isL1SpanishTransfer: pattern.isL1SpanishTransfer,
        severity: pattern.severity,
        originalSentenceEn: original,
        correctedSentenceEn: corrected,
      });
      await errorRepo.savePatternPack(
        mapErrorPatternPackResponse(pattern.id, generated, defaultModel),
      );
    } else {
      await errorRepo.savePatternPack({
        patternId: pattern.id,
        contrastiveRuleEs: `${pattern.titleEs}. Practica siempre la forma natural.`,
        anchorExamples: [corrected, corrected],
        contrastDrills: [
          {
            naturalSentenceEn: corrected,
            l1TrapSentenceEn: original,
            focusSpan: corrected,
            whyNaturalEs: pattern.titleEs,
          },
        ],
        variableClozeDrills: [
          {
            sentenceWithBlank: corrected,
            expectedAnswer: corrected,
            acceptedVariants: [],
            hintEs: pattern.titleEs,
            fullSentenceEn: corrected,
          },
        ],
        modelUsed: null,
        generatedAt: new Date().toISOString(),
      });
    }
  };

  const handleRetryPack = async (pattern: ErrorPattern) => {
    const latestEv = (evidencesMap.get(pattern.id) ?? [])[0];
    if (!latestEv) return;
    setRetryingPatternId(pattern.id);
    setRetryErrorMsg(null);
    try {
      await generateAndSavePack(pattern, latestEv.originalSentenceEn, latestEv.correctedSentenceEn);
      await loadData();
    } catch (err) {
      setRetryErrorMsg(
        err instanceof Error ? err.message : 'No se pudieron generar los ejercicios. Reintenta luego.',
      );
    } finally {
      setRetryingPatternId(null);
    }
  };

  const handleStartPractice = () => {
    const exercises = ErrorSessionBuilder.buildSession({
      patterns,
      packsMap,
      maxExercises: 6,
    });
    if (exercises.length > 0) {
      setActiveSession(exercises);
    }
  };

  const handleAddManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!errorRepo || !titleEs.trim() || !originalSentence.trim() || !correctedSentence.trim()) return;
    setCreating(true);
    setRetryErrorMsg(null);
    try {
      const patternKey = titleEs
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .slice(0, 32);

      const { pattern, isNewPattern } = await errorRepo.upsertPatternFromEvidence({
        patternKey,
        categoryCode,
        titleEs: titleEs.trim(),
        isL1SpanishTransfer: true,
        severity: 'MEDIUM',
        sourceType: 'MANUAL',
        originalSentenceEn: originalSentence.trim(),
        correctedSentenceEn: correctedSentence.trim(),
      });

      if (isNewPattern && !packsMap.has(pattern.id)) {
        try {
          await generateAndSavePack(pattern, originalSentence.trim(), correctedSentence.trim());
        } catch {
          setRetryErrorMsg(
            'El error se guardó, pero no se pudieron generar sus ejercicios aún. Usa "Generar ejercicios" en la tarjeta para reintentar.',
          );
        }
      }

      setTitleEs('');
      setOriginalSentence('');
      setCorrectedSentence('');
      setAddModalOpen(false);
      await loadData();
    } finally {
      setCreating(false);
    }
  };

  if (activeSession) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Practicar mis errores"
          subtitle="Sesión enfocada · Todo queda listo en 3–5 minutos."
          actions={
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setActiveSession(null);
                void loadData();
              }}
            >
              Salir
            </Button>
          }
        />
        <ErrorPracticeSession
          exercises={activeSession}
          evidencesMap={evidencesMap}
          onFinish={() => {
            setActiveSession(null);
            void loadData();
          }}
        />
      </div>
    );
  }

  const playableCount = patterns.filter((p) => p.status === 'ACTIVE' && packsMap.has(p.id)).length;
  const activeCount = patterns.filter((p) => p.status === 'ACTIVE').length;
  const verifyingCount = patterns.filter((p) => p.status === 'PROBATION').length;
  const masteredCount = patterns.filter((p) => p.status === 'MASTERED').length;
  const filteredPatterns =
    statusFilter === 'ALL' ? patterns : patterns.filter((p) => p.status === statusFilter);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Corrección de Errores"
        subtitle="3 pasos simples para pulir los fallos que repites: entender, practicar en frases nuevas y comprobar al escribir."
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setAddModalOpen(true)}
              iconLeft={<Plus className="w-3.5 h-3.5" strokeWidth={1.5} />}
            >
              Añadir manual
            </Button>
            <Button
              size="sm"
              disabled={playableCount === 0}
              onClick={handleStartPractice}
              iconLeft={<Play className="w-3.5 h-3.5" strokeWidth={1.5} />}
            >
              Practicar mis errores
            </Button>
          </div>
        }
      />

      {retryErrorMsg && (
        <Card className="border-[#EF4444]/40 bg-[#FEE2E2]/50 dark:bg-rose-500/12 text-[13px] text-[#B91C1C] dark:text-rose-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{retryErrorMsg}</span>
        </Card>
      )}

      {patterns.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 className="w-5 h-5" strokeWidth={1.5} />}
          title="Aún no tienes errores guardados"
          description="Cuando practiques Escritura podrás enviar tus 2 o 3 fallos principales en un clic para pulirlos aquí."
          action={
            <Button variant="secondary" onClick={() => setAddModalOpen(true)}>
              Añadir un error manualmente
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          <SegmentedControl
            size="sm"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'ALL', label: 'Todos', badge: patterns.length },
              { value: 'ACTIVE', label: 'Por practicar', badge: activeCount },
              { value: 'PROBATION', label: 'Comprobando', badge: verifyingCount },
              { value: 'MASTERED', label: 'Superados', badge: masteredCount },
            ]}
          />

          {filteredPatterns.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="w-5 h-5" strokeWidth={1.5} />}
              title="No hay errores en esta categoría"
              description="Cambia el filtro para ver tus otros puntos de práctica."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredPatterns.map((pat) => {
            const pct = ErrorMasteryModel.getStageProgressPercent(pat);
            const label = ErrorMasteryModel.getHumanStageLabel(pat);
            const latestEv = (evidencesMap.get(pat.id) ?? [])[0];
            const missingPack = !packsMap.has(pat.id);

            return (
              <Card key={pat.id} className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Badge tone="neutral">{ERROR_CATEGORY_LABELS_ES[pat.categoryCode]}</Badge>
                    <h3 className="text-[14.5px] font-semibold text-[#111827] dark:text-[#F1F5F9] mt-1.5">
                      {pat.titleEs}
                    </h3>
                  </div>
                  <Badge
                    tone={
                      missingPack
                        ? 'danger'
                        : pat.status === 'MASTERED'
                          ? 'success'
                          : pat.status === 'PROBATION'
                            ? 'review'
                            : 'warning'
                    }
                  >
                    {missingPack ? 'Sin ejercicios' : label}
                  </Badge>
                </div>

                {latestEv && (
                  <p className="text-[12.5px] text-[#4B5563] dark:text-[#CBD5E1]">
                    Forma natural:{' '}
                    <strong className="text-[#111827] dark:text-[#F1F5F9]">
                      {latestEv.correctedSentenceEn}
                    </strong>
                  </p>
                )}

                {missingPack ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={retryingPatternId === pat.id}
                    onClick={() => void handleRetryPack(pat)}
                    iconLeft={<RefreshCw className="w-3.5 h-3.5" strokeWidth={1.5} />}
                  >
                    Generar ejercicios
                  </Button>
                ) : (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11.5px] text-[#94A3B8] tabular-nums">
                      <span>Progreso para superarlo</span>
                      <span>{pct}%</span>
                    </div>
                    <ProgressBar
                      value={pct}
                      tone={pat.status === 'MASTERED' ? 'success' : 'indigo'}
                    />
                  </div>
                )}
              </Card>
            );
          })}
            </div>
          )}
        </div>
      )}

      <Modal
        isOpen={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Añadir error para pulir"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleAddManual} className="space-y-3.5">
          <div>
            <label className="block text-[12.5px] font-medium mb-1">Qué quieres corregir</label>
            <input
              type="text"
              required
              value={titleEs}
              onChange={(e) => setTitleEs(e.target.value)}
              placeholder='Ej. Decir "depend on" en vez de "depend of"'
              className="w-full h-9 px-3 rounded-[8px] border border-[#E5E8EF] dark:border-[#242C3D] bg-[#F8F9FB] dark:bg-[#1C2230] text-[13px] text-[#111827] dark:text-[#F1F5F9]"
            />
          </div>

          <div>
            <label className="block text-[12.5px] font-medium mb-1">Área</label>
            <div className="relative">
              <select
                value={categoryCode}
                onChange={(e) => setCategoryCode(e.target.value as ErrorCategoryCode)}
                className="w-full appearance-none h-9 pl-2.5 pr-8 rounded-[8px] border border-[#E5E8EF] dark:border-[#242C3D] bg-[#F8F9FB] dark:bg-[#1C2230] text-[13px] text-[#111827] dark:text-[#F1F5F9] cursor-pointer"
              >
                {(Object.keys(ERROR_CATEGORY_LABELS_ES) as ErrorCategoryCode[]).map((c) => (
                  <option key={c} value={c}>
                    {ERROR_CATEGORY_LABELS_ES[c]}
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
            <label className="block text-[12.5px] font-medium mb-1">Frase con el error</label>
            <input
              type="text"
              required
              value={originalSentence}
              onChange={(e) => setOriginalSentence(e.target.value)}
              placeholder="Ej. Everything depends of your choice."
              className="w-full h-9 px-3 rounded-[8px] border border-[#E5E8EF] dark:border-[#242C3D] bg-[#F8F9FB] dark:bg-[#1C2230] text-[13px] text-[#111827] dark:text-[#F1F5F9]"
            />
          </div>

          <div>
            <label className="block text-[12.5px] font-medium mb-1">Forma natural</label>
            <input
              type="text"
              required
              value={correctedSentence}
              onChange={(e) => setCorrectedSentence(e.target.value)}
              placeholder="Ej. Everything depends on your choice."
              className="w-full h-9 px-3 rounded-[8px] border border-[#E5E8EF] dark:border-[#242C3D] bg-[#F8F9FB] dark:bg-[#1C2230] text-[13px] text-[#111827] dark:text-[#F1F5F9]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setAddModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={creating}>
              Guardar
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
