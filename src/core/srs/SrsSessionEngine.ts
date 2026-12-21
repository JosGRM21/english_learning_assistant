import type { ExecutedModality, FsrsGrade, ReviewLog, SrsCard } from '../types/srs';
import type { MasteryStatus, VocabContextExample, VocabWithExamples } from '../types/vocab';
import { FsrsScheduler } from './FsrsScheduler';

export interface SessionCardEntry {
  card: SrsCard;
  vocab: VocabWithExamples;
  contextExample: VocabContextExample | null;
  modality: ExecutedModality;
  isIntradayRetry: boolean;
}

export class SrsSessionEngine {
  private readonly scheduler: FsrsScheduler;
  private queue: SessionCardEntry[] = [];
  private completedCount = 0;
  private initialCount = 0;

  constructor(
    entries: Array<{ card: SrsCard; vocab: VocabWithExamples }>,
    scheduler = new FsrsScheduler(),
  ) {
    this.scheduler = scheduler;
    this.queue = entries.map(({ card, vocab }) => this.buildEntry(card, vocab, false));
    this.initialCount = this.queue.length;
  }

  private buildEntry(
    card: SrsCard,
    vocab: VocabWithExamples,
    isIntradayRetry: boolean,
  ): SessionCardEntry {
    const contextExample = vocab.examples[0] ?? null;
    const modality = this.resolveModality(card, contextExample !== null);
    return {
      card,
      vocab,
      contextExample,
      modality,
      isIntradayRetry,
    };
  }

  public resolveModality(card: SrsCard, hasContext: boolean): ExecutedModality {
    if (card.preferredModality !== 'AUTO') {
      if (card.preferredModality === 'CLOZE' && !hasContext) return 'CONTEXT';
      return card.preferredModality;
    }

    if (!card.visualOk || card.reps === 0) return 'CONTEXT';
    if (!card.audioOk) return 'AUDIO_FIRST';
    if (!card.productionOk && hasContext) return 'CLOZE';
    return card.reps % 2 === 0 ? 'AUDIO_FIRST' : hasContext ? 'CLOZE' : 'CONTEXT';
  }

  public getCurrentEntry(): SessionCardEntry | null {
    return this.queue[0] ?? null;
  }

  public getProgress(): {
    remaining: number;
    completed: number;
    totalInitial: number;
  } {
    return {
      remaining: this.queue.length,
      completed: this.completedCount,
      totalInitial: this.initialCount,
    };
  }

  public evaluateClozeAnswer(typed: string, expected: string): boolean {
    const norm = (s: string) =>
      s
        .trim()
        .toLowerCase()
        .replace(/[.,!?;:'"()]/g, '')
        .replace(/\s+/g, ' ');
    return norm(typed) === norm(expected);
  }

  private computeNextMastery(params: {
    currentMastery: MasteryStatus;
    card: SrsCard;
    grade: FsrsGrade;
    productionOk: boolean;
  }): MasteryStatus {
    const passed = params.grade >= 3;
    const rank: Record<MasteryStatus, number> = {
      LEARNING: 0,
      RECEPTIVE_MASTERY: 1,
      PRODUCTIVE_MASTERY: 2,
    };

    let candidate: MasteryStatus = params.currentMastery;
    if (params.productionOk && params.card.stability >= 7) {
      candidate = 'PRODUCTIVE_MASTERY';
    } else if (passed && params.card.reps >= 1) {
      candidate = 'RECEPTIVE_MASTERY';
    }

    // Monotonic protection: never downgrade PRODUCTIVE_MASTERY during review
    return rank[candidate] > rank[params.currentMastery] ? candidate : params.currentMastery;
  }

  public submitGrade(
    grade: FsrsGrade,
    elapsedMs: number,
    now: Date = new Date(),
  ): {
    updatedCard: SrsCard;
    nextMastery: MasteryStatus;
    log: Omit<ReviewLog, 'id' | 'cardId' | 'reviewedAt'>;
    requeuedIntraday: boolean;
  } | null {
    const current = this.queue.shift();
    if (!current) return null;

    const scheduled = this.scheduler.schedule(current.card, grade, now, {
      applyFuzz: !current.isIntradayRetry,
      isIntradayRequeue: current.isIntradayRetry,
    });

    const passed = grade >= 3;
    const visualOk = current.card.visualOk || (passed && current.modality === 'CONTEXT');
    const audioOk = current.card.audioOk || (passed && current.modality === 'AUDIO_FIRST');
    const productionOk = current.card.productionOk || (passed && current.modality === 'CLOZE');

    const updatedCard: SrsCard = {
      ...scheduled.updatedCard,
      visualOk,
      audioOk,
      productionOk,
    };

    const nextMastery = this.computeNextMastery({
      currentMastery: current.vocab.masteryStatus,
      card: updatedCard,
      grade,
      productionOk,
    });

    const log: Omit<ReviewLog, 'id' | 'cardId' | 'reviewedAt'> = {
      ...scheduled.log,
      elapsedMs: Math.max(0, Math.round(elapsedMs)),
      modalityUsed: current.modality,
      isIntradayRequeue: current.isIntradayRetry,
    };

    let requeuedIntraday = false;
    if (grade === 1) {
      const insertAt = Math.min(this.queue.length, Math.max(3, Math.min(5, this.queue.length)));
      this.queue.splice(insertAt, 0, {
        ...current,
        card: updatedCard,
        modality: 'CONTEXT',
        isIntradayRetry: true,
      });
      requeuedIntraday = true;
    } else {
      this.completedCount += 1;
    }

    return {
      updatedCard,
      nextMastery,
      log,
      requeuedIntraday,
    };
  }
}
