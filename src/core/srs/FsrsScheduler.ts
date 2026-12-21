import type { CardState, FsrsGrade, ReviewLog, SrsCard } from '../types/srs';

const MAX_INTERVAL_DAYS = 365;
const LEECH_CONSECUTIVE_THRESHOLD = 4;
const LEECH_TOTAL_LAPSES_THRESHOLD = 6;

/**
 * Official 19 default weights of FSRS-5 (w0..w18), including same-day stability parameters w17, w18.
 */
export const DEFAULT_FSRS5_WEIGHTS: readonly number[] = [
  0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54576, 0.19914, 1.0124,
  0.4466, 1.4897, 0.2189, 0.318, 0.2823, 0.2802, 0.51655, 0.6621,
];

export interface ScheduledReviewResult {
  updatedCard: SrsCard;
  log: Omit<ReviewLog, 'id' | 'cardId' | 'reviewedAt'>;
  intervalDays: number;
}

export class FsrsScheduler {
  private readonly requestedRetention: number;
  private readonly factor = 19.0 / 81.0;
  private readonly decay = -0.5;
  private readonly w: readonly number[];

  constructor(requestedRetention = 0.9) {
    this.requestedRetention = requestedRetention;
    this.w = DEFAULT_FSRS5_WEIGHTS;
  }

  public calculateRetrievability(
    card: Pick<SrsCard, 'stability' | 'lastReviewedAt'>,
    now: Date = new Date(),
  ): number {
    if (!card.lastReviewedAt || card.stability <= 0) return 0.0;
    const elapsedDays = Math.max(
      0,
      (now.getTime() - new Date(card.lastReviewedAt).getTime()) / (1000 * 60 * 60 * 24),
    );
    return Math.pow(1.0 + this.factor * (elapsedDays / card.stability), this.decay);
  }

  public applyFuzz(interval: number): number {
    if (interval < 3) return interval;
    const maxDelta = Math.max(1, Math.round(interval * 0.05));
    const delta = Math.floor(Math.random() * (2 * maxDelta + 1)) - maxDelta;
    return Math.max(1, interval + delta);
  }

  public nextInterval(stability: number, applyFuzz = false): number {
    if (stability < 1.0) return 1;
    const rawInterval =
      (stability / this.factor) * (Math.pow(this.requestedRetention, 1.0 / this.decay) - 1.0);
    let interval = Math.min(MAX_INTERVAL_DAYS, Math.max(1, Math.round(rawInterval)));
    if (applyFuzz && interval >= 3) {
      interval = this.applyFuzz(interval);
    }
    return interval;
  }

  public calculateScheduledDate(now: Date, intervalDays: number, cutoffHour = 4): Date {
    const safeInterval = Math.max(1, intervalDays);
    const target = new Date(now);
    target.setDate(target.getDate() + safeInterval);
    target.setHours(cutoffHour, 0, 0, 0);
    return target;
  }

  public previewIntervals(card: SrsCard, now: Date = new Date()): Record<FsrsGrade, number> {
    const grades: FsrsGrade[] = [1, 2, 3, 4];
    const result = {} as Record<FsrsGrade, number>;
    for (const grade of grades) {
      result[grade] = this.schedule(card, grade, now, { applyFuzz: false }).intervalDays;
    }
    return result;
  }

  private clampDifficulty(d: number): number {
    return Math.min(Math.max(d, 1.0), 10.0);
  }

  private isSameDayReview(lastReviewedAt: string | null, now: Date): boolean {
    if (!lastReviewedAt) return false;
    const prev = new Date(lastReviewedAt);
    return (
      prev.getFullYear() === now.getFullYear() &&
      prev.getMonth() === now.getMonth() &&
      prev.getDate() === now.getDate()
    );
  }

  public computeSameDayStability(stability: number, grade: FsrsGrade): number {
    const safeS = Math.max(0.1, stability);
    return Math.max(0.1, safeS * Math.exp(this.w[17] * (grade - 3 + this.w[18])));
  }

  public schedule(
    card: SrsCard,
    grade: FsrsGrade,
    now: Date = new Date(),
    options?: { applyFuzz?: boolean; isIntradayRequeue?: boolean },
  ): ScheduledReviewResult {
    const isIntraday = Boolean(options?.isIntradayRequeue);
    const stateBefore = card.state;
    const stabilityBefore = card.stability;
    const difficultyBefore = card.difficulty;

    let newS: number;
    let newD: number;
    let newState: CardState = card.state;
    let newLapses = card.lapses;
    let consecutiveLapses = card.consecutiveLapses ?? 0;
    let isLeech = Boolean(card.isLeech);

    if (grade === 1 && !isIntraday) {
      consecutiveLapses += 1;
      newLapses += 1;
      if (
        consecutiveLapses >= LEECH_CONSECUTIVE_THRESHOLD ||
        newLapses >= LEECH_TOTAL_LAPSES_THRESHOLD
      ) {
        isLeech = true;
      }
    } else if (grade > 1) {
      consecutiveLapses = 0;
    }

    if (card.state === 'NEW') {
      newS = this.w[grade - 1];
      newD = this.clampDifficulty(this.w[4] - Math.exp(this.w[5] * (grade - 1)) + 1);
      newState = grade === 1 ? 'LEARNING' : 'REVIEW';
    } else if (this.isSameDayReview(card.lastReviewedAt, now) && card.stability > 0) {
      newS = this.computeSameDayStability(card.stability, grade);
      const deltaD = -this.w[6] * (grade - 3);
      const d0 = this.w[4] - Math.exp(this.w[5] * 2) + 1;
      newD = this.clampDifficulty(this.w[7] * d0 + (1 - this.w[7]) * (card.difficulty + deltaD));
      newState = grade === 1 ? 'RELEARNING' : 'REVIEW';
    } else if (card.state === 'LEARNING') {
      if (grade === 1) {
        newS = this.w[0];
        newD = this.clampDifficulty(card.difficulty + 0.2);
        newState = 'RELEARNING';
      } else if (grade === 2) {
        newS = Math.max(1.0, this.w[1]);
        newD = this.clampDifficulty(card.difficulty + 0.15);
        newState = 'LEARNING';
      } else if (grade === 3) {
        newS = this.w[2];
        newD = card.difficulty;
        newState = 'REVIEW';
      } else {
        newS = Math.max(6.0, this.w[2] * 2);
        newD = this.clampDifficulty(card.difficulty - 0.2);
        newState = 'REVIEW';
      }
    } else if (card.state === 'RELEARNING') {
      if (grade === 1) {
        newS = Math.max(0.1, card.stability * 0.75);
        newD = this.clampDifficulty(card.difficulty + 0.2);
        newState = 'RELEARNING';
      } else if (grade === 2) {
        newS = 1.0;
        newD = this.clampDifficulty(card.difficulty + 0.1);
        newState = 'RELEARNING';
      } else if (grade === 3) {
        newS = Math.max(1.0, card.stability);
        newD = card.difficulty;
        newState = 'REVIEW';
      } else {
        newS = Math.max(2.0, card.stability * 1.4);
        newD = this.clampDifficulty(card.difficulty - 0.2);
        newState = 'REVIEW';
      }
    } else {
      const r = this.calculateRetrievability(card, now);
      const deltaD = -this.w[6] * (grade - 3);
      const dRaw = card.difficulty + deltaD;
      const d0 = this.w[4] - Math.exp(this.w[5] * 2) + 1;
      newD = this.clampDifficulty(this.w[7] * d0 + (1 - this.w[7]) * dRaw);

      if (grade === 1) {
        newS = Math.max(
          0.1,
          this.w[13] *
            Math.pow(newD, -this.w[14]) *
            Math.pow(card.stability + 1, this.w[15]) *
            Math.exp(this.w[16] * (1 - r)),
        );
        newState = 'RELEARNING';
      } else {
        const gradeBonus = grade === 2 ? this.w[11] : grade === 4 ? this.w[12] : 1.0;
        const sInc =
          1.0 +
          Math.exp(this.w[8]) *
            (11 - newD) *
            Math.pow(Math.max(0.1, card.stability), -this.w[9]) *
            (Math.exp(this.w[10] * (1 - r)) - 1) *
            gradeBonus;
        newS = Math.max(0.1, card.stability * sInc);
        newState = 'REVIEW';
      }
    }

    const intervalDays = this.nextInterval(newS, options?.applyFuzz ?? false);
    const scheduledForDate = this.calculateScheduledDate(now, intervalDays);

    const updatedCard: SrsCard = {
      ...card,
      stability: Number(newS.toFixed(4)),
      difficulty: Number(newD.toFixed(4)),
      reps: card.reps + 1,
      lapses: newLapses,
      consecutiveLapses,
      isLeech,
      state: newState,
      lastReviewedAt: now.toISOString(),
      scheduledFor: scheduledForDate.toISOString(),
    };

    const log: Omit<ReviewLog, 'id' | 'cardId' | 'reviewedAt'> = {
      rating: grade,
      stateBefore,
      stabilityBefore: Number(stabilityBefore.toFixed(4)),
      difficultyBefore: Number(difficultyBefore.toFixed(4)),
      newStability: updatedCard.stability,
      newDifficulty: updatedCard.difficulty,
      elapsedMs: 0,
      modalityUsed: 'CONTEXT',
      isIntradayRequeue: isIntraday,
    };

    return { updatedCard, log, intervalDays };
  }
}
