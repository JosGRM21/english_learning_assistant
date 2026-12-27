import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, ChevronDown, Layers } from 'lucide-react';
import { FsrsScheduler } from '@/core/srs/FsrsScheduler';
import { SrsQueueBuilder } from '@/core/srs/SrsQueueBuilder';
import { SrsSessionEngine } from '@/core/srs/SrsSessionEngine';
import { WorkloadProjector } from '@/core/srs/WorkloadProjector';
import type { CaptureInboxItem } from '@/core/types/profile';
import type { FsrsGrade, ReviewModality, SrsCard } from '@/core/types/srs';
import type { VocabWithExamples } from '@/core/types/vocab';
import { getLocalDateString } from '@/shared/utils/date';
import { useAudio, useDatabase, useProfile } from '@/shared/hooks/useAppContexts';
import { PageHeader } from '@/shared/ui/PageHeader';
import { SegmentedControl } from '@/shared/ui/SegmentedControl';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';
import { ProgressBar } from '@/shared/ui/ProgressBar';
import { EmptyState } from '@/shared/ui/EmptyState';
import { VocabVaultView } from './VocabVaultView';
import { CaptureInboxView } from './CaptureInboxView';
import { SrsCardStage } from './SrsCardStage';
import { DifficultWordsView } from './DifficultWordsView';

type VocabSrsSubTab = 'review' | 'inbox' | 'vault' | 'difficult';

export interface VocabSrsHubViewProps {
  initialSubTab?: string;
  onOpenAiSettings: () => void;
  onBadgesChanged?: () => void;
}

export function VocabSrsHubView({
  initialSubTab,
  onOpenAiSettings,
  onBadgesChanged,
}: VocabSrsHubViewProps) {
  const { vocabRepo, cardRepo, inboxRepo, activityRepo } = useDatabase();
  const { profile, updateProfile } = useProfile();
  const { prefetch } = useAudio();

  const resolveSubTab = (val?: string): VocabSrsSubTab =>
    val === 'inbox' || val === 'vault' || val === 'difficult' ? val : 'review';

  const [subTab, setSubTab] = useState<VocabSrsSubTab>(() => resolveSubTab(initialSubTab));

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(resolveSubTab(initialSubTab));
    }
  }, [initialSubTab]);
  const [cards, setCards] = useState<SrsCard[]>([]);
  const [vocabList, setVocabList] = useState<VocabWithExamples[]>([]);
  const [pendingInbox, setPendingInbox] = useState<CaptureInboxItem[]>([]);
  const [newIntroducedToday, setNewIntroducedToday] = useState(0);
  const [modalityOverride, setModalityOverride] = useState<ReviewModality>('AUTO');
  const [sessionDoneCount, setSessionDoneCount] = useState(0);

  const cardShownAtRef = useRef<number>(Date.now());
  const sessionStartRef = useRef<number>(Date.now());

  const scheduler = useMemo(() => new FsrsScheduler(0.9), []);

  const loadAll = useCallback(async () => {
    if (!vocabRepo || !cardRepo || !inboxRepo) return;
    const [vItems, cItems, pItems, introCount] = await Promise.all([
      vocabRepo.listAllWithExamples(),
      cardRepo.listAllCards(),
      inboxRepo.listPending(),
      cardRepo.countNewIntroducedToday(getLocalDateString()),
    ]);
    setVocabList(vItems);
    setCards(cItems);
    setPendingInbox(pItems);
    setNewIntroducedToday(introCount);
  }, [vocabRepo, cardRepo, inboxRepo]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const vocabMap = useMemo(() => new Map(vocabList.map((v) => [v.id, v])), [vocabList]);

  const queueResult = useMemo(() => {
    const builder = new SrsQueueBuilder(scheduler);
    return builder.buildQueue(cards, vocabMap, {
      newCardsCap: profile?.srsNewCardsCap ?? 12,
      dailyReviewCap: profile?.srsDailyReviewCap ?? 60,
      newIntroducedToday,
    });
  }, [cards, vocabMap, profile?.srsNewCardsCap, profile?.srsDailyReviewCap, newIntroducedToday, scheduler]);

  const projection = useMemo(
    () =>
      WorkloadProjector.project7Days({
        cards,
        newCardsCap: profile?.srsNewCardsCap ?? 12,
        allocatedReviewMinutes: Math.max(10, Math.round((profile?.dailyBudgetMinutes ?? 60) * 0.25)),
      }),
    [cards, profile?.srsNewCardsCap, profile?.dailyBudgetMinutes],
  );

  const sessionEngine = useMemo(() => {
    const entries = queueResult.cards
      .map((card) => {
        const vocab = vocabMap.get(card.targetId);
        return vocab
          ? {
              card:
                modalityOverride === 'AUTO'
                  ? card
                  : { ...card, preferredModality: modalityOverride },
              vocab,
            }
          : null;
      })
      .filter((x): x is { card: SrsCard; vocab: VocabWithExamples } => x !== null);
    sessionStartRef.current = Date.now();
    return new SrsSessionEngine(entries, scheduler);
  }, [queueResult.cards, vocabMap, scheduler, modalityOverride]);

  const [, forceTick] = useState(0);
  const currentEntry = sessionEngine.getCurrentEntry();
  const progress = sessionEngine.getProgress();

  useEffect(() => {
    cardShownAtRef.current = Date.now();
  }, [currentEntry?.card.id]);

  useEffect(() => {
    if (currentEntry?.contextExample) {
      void prefetch(currentEntry.contextExample.sentenceEn, 1.0);
    }
  }, [currentEntry, prefetch]);

  const handleGrade = async (grade: FsrsGrade) => {
    if (!currentEntry || !cardRepo || !vocabRepo) return;
    const elapsedMs = Date.now() - cardShownAtRef.current;
    const res = sessionEngine.submitGrade(grade, elapsedMs);
    if (!res) return;

    await cardRepo.saveReviewResult(res.updatedCard, res.log);
    if (res.nextMastery !== currentEntry.vocab.masteryStatus) {
      await vocabRepo.updateMasteryStatus(currentEntry.vocab.id, res.nextMastery);
    }

    if (!res.requeuedIntraday) {
      setSessionDoneCount((c) => c + 1);
    }

    if (sessionEngine.getProgress().remaining === 0 && activityRepo) {
      const mins = Math.min(45, Math.max(1, Math.round((Date.now() - sessionStartRef.current) / 60000)));
      await activityRepo.logActivity({
        activityDate: getLocalDateString(),
        planTaskId: 'plan_srs_daily',
        module: 'REVIEW',
        durationMinutes: mins,
      });
      await loadAll();
      onBadgesChanged?.();
    } else {
      forceTick((t) => t + 1);
    }
  };

  const leechCount = cards.filter((c) => c.isLeech && !c.isSuspended).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Vocabulario y Repaso"
        subtitle="Tu vocabulario personal, frases capturadas y tarjetas de repaso inteligente."
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          value={subTab}
          onChange={setSubTab}
          options={[
            { value: 'review', label: 'Repasar', badge: queueResult.dueCount },
            { value: 'inbox', label: 'Bandeja', badge: pendingInbox.length },
            { value: 'vault', label: 'Mi Vocabulario', badge: vocabList.length },
            { value: 'difficult', label: 'Difíciles', badge: leechCount },
          ]}
        />

        {subTab === 'review' && (
          <div className="relative">
            <select
              aria-label="Modo de repaso"
              value={modalityOverride}
              onChange={(e) => setModalityOverride(e.target.value as ReviewModality)}
              className="appearance-none h-9 pl-3 pr-8 rounded-[8px] border border-[#E5E8EF] dark:border-[#242C3D] bg-white dark:bg-[#151A25] text-[12.5px] text-[#4B5563] dark:text-[#CBD5E1] cursor-pointer"
            >
              <option value="AUTO">Modo: Automático</option>
              <option value="CONTEXT">Modo: En contexto</option>
              <option value="AUDIO_FIRST">Modo: Solo audio</option>
              <option value="CLOZE">Modo: Completar</option>
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
              strokeWidth={1.75}
            />
          </div>
        )}
      </div>

      {subTab === 'review' && (
        <div className="space-y-4">
          {projection.exceedsBudget && projection.suggestedNewCardsCap !== null && (
            <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-[13px] text-[#4B5563] dark:text-[#CBD5E1]">
                La próxima semana se proyectan unos{' '}
                <strong className="text-[#111827] dark:text-[#F1F5F9] tabular-nums">
                  {projection.averageDailyMinutes} min/día
                </strong>{' '}
                de repaso. Conviene bajar el límite de tarjetas nuevas a{' '}
                <strong className="text-[#111827] dark:text-[#F1F5F9] tabular-nums">
                  {projection.suggestedNewCardsCap}
                </strong>{' '}
                por día.
              </p>
              <Button
                size="sm"
                variant="soft"
                onClick={() =>
                  void updateProfile({ srsNewCardsCap: projection.suggestedNewCardsCap! })
                }
              >
                Ajustar límite a {projection.suggestedNewCardsCap}
              </Button>
            </Card>
          )}

          {currentEntry ? (
            <div className="space-y-3">
              <div className="max-w-2xl mx-auto flex items-center justify-between text-[12.5px] text-[#4B5563] dark:text-[#CBD5E1] tabular-nums">
                <span>
                  Progreso de hoy: {progress.completed} / {progress.totalInitial}
                </span>
                <span>Quedan {progress.remaining}</span>
              </div>
              <div className="max-w-2xl mx-auto">
                <ProgressBar value={progress.completed} max={Math.max(1, progress.totalInitial)} />
              </div>

              <SrsCardStage
                entry={currentEntry}
                previewDays={scheduler.previewIntervals(currentEntry.card)}
                onCheckCloze={(typed, exp) => sessionEngine.evaluateClozeAnswer(typed, exp)}
                onSubmitGrade={(g) => void handleGrade(g)}
              />
            </div>
          ) : (
            <EmptyState
              icon={
                sessionDoneCount > 0 ? (
                  <CheckCircle2 className="w-5 h-5" strokeWidth={1.5} />
                ) : (
                  <Layers className="w-5 h-5" strokeWidth={1.5} />
                )
              }
              title={
                sessionDoneCount > 0
                  ? '¡Sesión de repaso completada!'
                  : vocabList.length === 0
                    ? 'Aún no tienes tarjetas para repasar'
                    : 'Todo al día por hoy'
              }
              description={
                sessionDoneCount > 0
                  ? `Completaste ${sessionDoneCount} tarjetas hoy. Tus minutos ya quedaron registrados en tu plan.`
                  : vocabList.length === 0
                    ? 'Guarda expresiones reales con Captura rápida (Ctrl+Shift+K) mientras ves series o lees para empezar tu repaso.'
                    : 'No quedan tarjetas pendientes para hoy. Puedes añadir nuevas frases o practicar escritura y habla.'
              }
              action={
                pendingInbox.length > 0 ? (
                  <Button onClick={() => setSubTab('inbox')}>
                    Ir a Bandeja ({pendingInbox.length})
                  </Button>
                ) : vocabList.length === 0 ? (
                  <Button onClick={() => setSubTab('vault')}>Ir a Mi Vocabulario</Button>
                ) : undefined
              }
            />
          )}
        </div>
      )}

      {subTab === 'inbox' && (
        <CaptureInboxView
          pendingItems={pendingInbox}
          existingVault={vocabList}
          onRefresh={() => {
            void loadAll();
            onBadgesChanged?.();
          }}
          onOpenAiSettings={onOpenAiSettings}
        />
      )}

      {subTab === 'vault' && (
        <VocabVaultView
          items={vocabList}
          onDelete={async (id) => {
            await vocabRepo?.deleteVocab(id);
            await loadAll();
          }}
          onRefresh={() => void loadAll()}
          onOpenAiSettings={onOpenAiSettings}
        />
      )}

      {subTab === 'difficult' && (
        <DifficultWordsView
          cards={cards}
          vocabList={vocabList}
          onChanged={() => void loadAll()}
        />
      )}
    </div>
  );
}
