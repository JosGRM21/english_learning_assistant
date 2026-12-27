import { useCallback, useEffect, useMemo, useState } from 'react';
import { WorkloadProjector, computeObservedRecallPercent } from '@/core/srs/WorkloadProjector';
import type { ErrorPattern } from '@/core/types/error-correction';
import type { UserStreak } from '@/core/types/habits';
import type { ReviewLog, SrsCard } from '@/core/types/srs';
import type { StudyActivityLog } from '@/core/types/study-plan';
import type { VocabWithExamples } from '@/core/types/vocab';
import type { WritingEvaluation } from '@/core/types/writing';
import { useDatabase, useProfile } from '@/shared/hooks/useAppContexts';
import { PageHeader } from '@/shared/ui/PageHeader';
import { SegmentedControl } from '@/shared/ui/SegmentedControl';
import { Card } from '@/shared/ui/Card';
import { AreaChart } from '@/shared/ui/AreaChart';
import { Button } from '@/shared/ui/Button';
import { Badge } from '@/shared/ui/Badge';
import { LoadingSpinner } from '@/shared/ui/LoadingSpinner';

type RangeFilter = '7d' | '30d' | 'all';

export function AnalyticsView() {
  const { activityRepo, vocabRepo, inboxRepo, cardRepo, errorRepo, writingRepo, streakRepo } =
    useDatabase();
  const { profile, updateProfile } = useProfile();

  const [range, setRange] = useState<RangeFilter>('7d');
  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState<StudyActivityLog[]>([]);
  const [vocab, setVocab] = useState<VocabWithExamples[]>([]);
  const [inboxCount, setInboxCount] = useState(0);
  const [cards, setCards] = useState<SrsCard[]>([]);
  const [reviewLogs, setReviewLogs] = useState<ReviewLog[]>([]);
  const [patterns, setPatterns] = useState<ErrorPattern[]>([]);
  const [writingEvals, setWritingEvals] = useState<WritingEvaluation[]>([]);
  const [streak, setStreak] = useState<UserStreak | null>(null);

  const loadAll = useCallback(async () => {
    if (!activityRepo || !vocabRepo || !inboxRepo || !cardRepo || !errorRepo || !writingRepo || !streakRepo) {
      return;
    }
    setLoading(true);
    try {
      const [l, v, inb, c, rl, ep, wh, st] = await Promise.all([
        activityRepo.listLogs(500),
        vocabRepo.listAllWithExamples(),
        inboxRepo.countPending(),
        cardRepo.listAllCards(),
        cardRepo.listRecentReviewLogs(300),
        errorRepo.listPatterns(),
        writingRepo.listHistory(30),
        streakRepo.getStreak(),
      ]);
      setLogs(l);
      setVocab(v);
      setInboxCount(inb);
      setCards(c);
      setReviewLogs(rl);
      setPatterns(ep);
      setWritingEvals(wh.map((w) => w.evaluation).filter((e): e is WritingEvaluation => e !== null));
      setStreak(st);
    } finally {
      setLoading(false);
    }
  }, [activityRepo, vocabRepo, inboxRepo, cardRepo, errorRepo, writingRepo, streakRepo]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredLogs = useMemo(() => {
    if (range === 'all') return logs;
    const days = range === '7d' ? 7 : 30;
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    return logs.filter((l) => new Date(l.createdAt || l.activityDate).getTime() >= cutoff);
  }, [logs, range]);

  const timeStats = useMemo(() => {
    let totalMin = 0;
    const dailyMap = new Map<string, number>();
    const activeDates = new Set<string>();

    for (const l of filteredLogs) {
      totalMin += l.durationMinutes;
      activeDates.add(l.activityDate);
      dailyMap.set(l.activityDate, (dailyMap.get(l.activityDate) ?? 0) + l.durationMinutes);
    }

    const dailySeries = Array.from(dailyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([date, val]) => ({ label: date.slice(5), value: val }));

    return { totalMin, activeDays: activeDates.size, dailySeries };
  }, [filteredLogs]);

  const recall = useMemo(() => computeObservedRecallPercent(reviewLogs), [reviewLogs]);

  const projection = useMemo(
    () =>
      WorkloadProjector.project7Days({
        cards,
        newCardsCap: profile?.srsNewCardsCap ?? 12,
        allocatedReviewMinutes: Math.max(10, Math.round((profile?.dailyBudgetMinutes ?? 60) * 0.25)),
      }),
    [cards, profile?.srsNewCardsCap, profile?.dailyBudgetMinutes],
  );

  if (loading || !profile) {
    return <LoadingSpinner label="Calculando tu progreso..." />;
  }

  const vocabCounts = {
    inbox: inboxCount,
    learning: vocab.filter((v) => v.masteryStatus === 'LEARNING').length,
    receptive: vocab.filter((v) => v.masteryStatus === 'RECEPTIVE_MASTERY').length,
    productive: vocab.filter((v) => v.masteryStatus === 'PRODUCTIVE_MASTERY').length,
  };

  const errCounts = {
    active: patterns.filter((p) => p.status === 'ACTIVE').length,
    verifying: patterns.filter((p) => p.status === 'PROBATION').length,
    mastered: patterns.filter((p) => p.status === 'MASTERED').length,
  };

  const latestWriting = writingEvals[0];
  const guidedRepairs = writingEvals
    .map((e) => e.selfRepairRate)
    .filter((v): v is number => v !== null);
  const avgSelfRepair =
    guidedRepairs.length > 0
      ? Math.round(guidedRepairs.reduce((s, v) => s + v, 0) / guidedRepairs.length)
      : null;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Progreso"
        subtitle="4 señales simples y honestas de tu avance dentro de la app."
      />

      {/* 1. Constancia */}
      <Card padding="lg" className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#111827] dark:text-[#F1F5F9]">
            1. Constancia
          </h3>
          <SegmentedControl
            size="sm"
            value={range}
            onChange={setRange}
            options={[
              { value: '7d', label: '7 d' },
              { value: '30d', label: '30 d' },
              { value: 'all', label: 'Total' },
            ]}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          <div className="lg:col-span-4 flex flex-col justify-between gap-5 lg:pr-8 lg:border-r border-[#E5E8EF] dark:border-[#242C3D]">
            <div className="space-y-1.5">
              <p className="text-[30px] leading-[1.1] font-semibold tracking-[-0.025em] tabular-nums text-[#111827] dark:text-[#F1F5F9]">
                {timeStats.activeDays}{' '}
                <span className="text-[17px] font-medium tracking-[-0.01em] text-[#4B5563] dark:text-[#94A3B8]">
                  día{timeStats.activeDays === 1 ? '' : 's'} activo{timeStats.activeDays === 1 ? '' : 's'}
                </span>
              </p>
              <p className="text-[13px] text-[#64748B] dark:text-[#94A3B8] tabular-nums leading-relaxed">
                {timeStats.totalMin} min practicados en la app en este periodo
              </p>
            </div>

            {streak && (
              <div className="pt-4 border-t border-[#E5E8EF] dark:border-[#242C3D] flex items-center justify-between gap-3 text-[12.5px] tabular-nums">
                <span className="text-[#4B5563] dark:text-[#CBD5E1]">
                  Racha actual:{' '}
                  <strong className="font-semibold text-[#111827] dark:text-[#F1F5F9]">
                    {streak.currentStreak} días
                  </strong>
                </span>
                <Badge tone="info">
                  {streak.availableFreezes} comodín{streak.availableFreezes === 1 ? '' : 'es'}
                </Badge>
              </div>
            )}
          </div>

          <div className="lg:col-span-8 flex flex-col justify-between gap-3">
            <h4 className="text-[12.5px] font-medium text-[#64748B] dark:text-[#94A3B8]">
              Minutos diarios dentro de la app
            </h4>
            <AreaChart data={timeStats.dailySeries} unitSuffix=" min" height={175} />
          </div>
        </div>
      </Card>

      {/* 2. Vocabulario y recuerdo */}
      <Card padding="lg" className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#111827] dark:text-[#F1F5F9]">
              2. Vocabulario y recuerdo
            </h3>
            <p className="text-[13px] text-[#64748B] dark:text-[#94A3B8]">
              {recall.percent !== null
                ? `Recuerdas el ${recall.percent}% de lo que repasas (${recall.sampleSize} repasos recientes).`
                : 'Reuniendo al menos 10 repasos para calcular tu porcentaje de recuerdo.'}
            </p>
          </div>
          {recall.percent !== null && (
            <Badge tone={recall.percent >= 85 ? 'success' : 'warning'}>
              {recall.percent}% recuerdo
            </Badge>
          )}
        </div>

        <div className="pt-1 grid grid-cols-2 sm:grid-cols-4 gap-y-5 sm:gap-y-0 sm:divide-x sm:divide-[#E5E8EF] sm:dark:divide-[#242C3D]">
          {[
            { label: 'En bandeja', val: vocabCounts.inbox, dot: 'bg-[#94A3B8]', num: 'text-[#111827] dark:text-[#F1F5F9]' },
            { label: 'Aprendiendo', val: vocabCounts.learning, dot: 'bg-amber-500', num: 'text-[#111827] dark:text-[#F1F5F9]' },
            { label: 'La reconozco', val: vocabCounts.receptive, dot: 'bg-sky-500', num: 'text-[#111827] dark:text-[#F1F5F9]' },
            { label: 'Ya la uso', val: vocabCounts.productive, dot: 'bg-emerald-500', num: 'text-[#047857] dark:text-emerald-300' },
          ].map((step, idx) => (
            <div
              key={step.label}
              className={`flex flex-col justify-between gap-2 ${
                idx === 0 ? 'sm:pr-5' : idx === 3 ? 'sm:pl-5' : 'sm:px-5'
              }`}
            >
              <span className="inline-flex items-center gap-2 text-[12.5px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                <span className={`w-2 h-2 rounded-full shrink-0 ${step.dot}`} aria-hidden="true" />
                {step.label}
              </span>
              <p className={`text-[28px] leading-none font-semibold tracking-[-0.025em] tabular-nums ${step.num}`}>
                {step.val}
              </p>
            </div>
          ))}
        </div>

        {projection.exceedsBudget && projection.suggestedNewCardsCap !== null && (
          <div className="border-l-[3px] border-l-amber-500 rounded-r-[8px] rounded-l-none bg-amber-50/70 dark:bg-amber-500/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13px] text-[#78350F] dark:text-amber-200">
            <span>
              Próxima semana con carga alta (~{projection.averageDailyMinutes} min/día). Conviene bajar a{' '}
              <strong className="font-semibold">{projection.suggestedNewCardsCap} tarjetas nuevas/día</strong>.
            </span>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void updateProfile({ srsNewCardsCap: projection.suggestedNewCardsCap! })}
            >
              Ajustar límite
            </Button>
          </div>
        )}
      </Card>

      {/* 3. Errores frecuentes & 4. Evolución al escribir */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
        <Card padding="lg" className="flex flex-col justify-between gap-5">
          <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#111827] dark:text-[#F1F5F9]">
            3. Errores frecuentes
          </h3>
          <div className="grid grid-cols-3 divide-x divide-[#E5E8EF] dark:divide-[#242C3D]">
            <div className="pr-4 flex flex-col justify-between gap-2">
              <p className="text-[28px] leading-none font-semibold tracking-[-0.025em] tabular-nums text-[#111827] dark:text-[#F1F5F9]">
                {errCounts.active}
              </p>
              <p className="inline-flex items-center gap-1.5 text-[12px] text-[#64748B] dark:text-[#94A3B8] leading-snug">
                <span className="w-1.5 h-1.5 rounded-full bg-[#94A3B8] shrink-0" aria-hidden="true" />
                Activos
              </p>
            </div>
            <div className="px-4 flex flex-col justify-between gap-2">
              <p className="text-[28px] leading-none font-semibold tracking-[-0.025em] tabular-nums text-[#4F46E5] dark:text-indigo-300">
                {errCounts.verifying}
              </p>
              <p className="inline-flex items-start gap-1.5 text-[12px] text-[#64748B] dark:text-[#94A3B8] leading-snug">
                <span className="w-1.5 h-1.5 rounded-full bg-[#4F46E5] shrink-0 mt-[5px]" aria-hidden="true" />
                <span>Comprobando al escribir</span>
              </p>
            </div>
            <div className="pl-4 flex flex-col justify-between gap-2">
              <p className="text-[28px] leading-none font-semibold tracking-[-0.025em] tabular-nums text-[#047857] dark:text-emerald-300">
                {errCounts.mastered}
              </p>
              <p className="inline-flex items-center gap-1.5 text-[12px] text-[#047857] dark:text-emerald-300 leading-snug">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
                Superados
              </p>
            </div>
          </div>
        </Card>

        <Card padding="lg" className="flex flex-col justify-between gap-5">
          <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#111827] dark:text-[#F1F5F9]">
            4. Evolución al escribir
          </h3>
          {latestWriting ? (
            <div className="grid grid-cols-3 divide-x divide-[#E5E8EF] dark:divide-[#242C3D]">
              <div className="pr-4 flex flex-col justify-between gap-2">
                <p className="text-[28px] leading-none font-semibold tracking-[-0.025em] tabular-nums text-[#111827] dark:text-[#F1F5F9]">
                  {latestWriting.errorsPer100Words}
                </p>
                <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8] leading-snug">
                  Errores c/100 palabras
                </p>
              </div>
              <div className="px-4 flex flex-col justify-between gap-2">
                <p className="text-[28px] leading-none font-semibold tracking-[-0.025em] tabular-nums text-[#111827] dark:text-[#F1F5F9]">
                  {avgSelfRepair !== null ? `${avgSelfRepair}%` : '—'}
                </p>
                <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8] leading-snug">
                  Autocorrección (guiada)
                </p>
              </div>
              <div className="pl-4 flex flex-col justify-between gap-2">
                <p className="text-[28px] leading-none font-semibold tracking-[-0.025em] tabular-nums text-[#111827] dark:text-[#F1F5F9]">
                  {latestWriting.lexicalVarietyScore}
                </p>
                <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8] leading-snug">
                  Variedad léxica
                </p>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex items-center py-2">
              <p className="text-[13px] text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                Completa tu primera práctica de escritura para empezar a ver tu evolución aquí.
              </p>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
