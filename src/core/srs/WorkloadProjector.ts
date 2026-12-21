import { getLocalDateString } from '@/shared/utils/date';
import type { DailyWorkloadDay, ReviewLog, SrsCard, WorkloadProjection } from '../types/srs';

export class WorkloadProjector {
  /**
   * Simple 7-day workload forecast based on scheduled cards + daily new cards cap.
   */
  public static project7Days(params: {
    cards: SrsCard[];
    newCardsCap: number;
    allocatedReviewMinutes: number;
    secondsPerReview?: number;
    now?: Date;
  }): WorkloadProjection {
    const now = params.now ?? new Date();
    const secPerCard = params.secondsPerReview ?? 10;
    const activeCards = params.cards.filter((c) => !c.isSuspended);
    const availableNewPool = activeCards.filter((c) => c.state === 'NEW').length;
    let remainingNewPool = availableNewPool;

    const days: DailyWorkloadDay[] = [];

    for (let offset = 0; offset < 7; offset++) {
      const dayStart = new Date(now);
      dayStart.setHours(0, 0, 0, 0);
      dayStart.setDate(dayStart.getDate() + offset);

      const dayEnd = new Date(dayStart);
      dayEnd.setHours(23, 59, 59, 999);

      const dueReviews = activeCards.filter((c) => {
        if (c.state === 'NEW') return false;
        const ts = new Date(c.scheduledFor).getTime();
        return offset === 0
          ? ts <= dayEnd.getTime()
          : ts >= dayStart.getTime() && ts <= dayEnd.getTime();
      }).length;

      const plannedNew = Math.min(params.newCardsCap, remainingNewPool);
      remainingNewPool = Math.max(0, remainingNewPool - plannedNew);

      const estimatedMinutes = Math.round(((dueReviews + plannedNew) * secPerCard) / 60);

      days.push({
        date: getLocalDateString(dayStart),
        dueReviews,
        plannedNew,
        estimatedMinutes,
      });
    }

    const totalMinutes = days.reduce((sum, d) => sum + d.estimatedMinutes, 0);
    const averageDailyMinutes = Number((totalMinutes / 7).toFixed(1));
    const budgetThreshold = Math.max(2, params.allocatedReviewMinutes);
    const exceedsBudget = averageDailyMinutes > budgetThreshold;

    let suggestedNewCardsCap: number | null = null;
    if (exceedsBudget && params.newCardsCap > 3) {
      const avgReviewsOnly = days.reduce((sum, d) => sum + d.dueReviews, 0) / 7;
      const maxCardsInBudget = Math.floor((budgetThreshold * 60) / secPerCard);
      suggestedNewCardsCap = Math.max(
        3,
        Math.min(params.newCardsCap - 2, maxCardsInBudget - Math.round(avgReviewsOnly)),
      );
    }

    return {
      days,
      averageDailyMinutes,
      exceedsBudget,
      suggestedNewCardsCap,
    };
  }
}

/**
 * Computes observed recall percentage over non-intraday REVIEW logs (minimum 10 reviews).
 */
export function computeObservedRecallPercent(logs: ReviewLog[]): {
  sampleSize: number;
  percent: number | null;
} {
  const reviewLogs = logs.filter((l) => l.stateBefore === 'REVIEW' && !l.isIntradayRequeue);
  const sampleSize = reviewLogs.length;
  if (sampleSize < 10) {
    return { sampleSize, percent: null };
  }
  const recalled = reviewLogs.filter((l) => l.rating >= 2).length;
  return {
    sampleSize,
    percent: Math.round((recalled / sampleSize) * 100),
  };
}
