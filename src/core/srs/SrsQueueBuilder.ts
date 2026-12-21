import type { SrsCard } from '../types/srs';
import type { VocabWithExamples } from '../types/vocab';
import { FsrsScheduler } from './FsrsScheduler';

export interface SrsQueueOptions {
  newCardsCap: number;
  dailyReviewCap: number;
  newIntroducedToday?: number;
  now?: Date;
}

export interface BuiltSrsQueue {
  cards: SrsCard[];
  dueCount: number;
  skippedNewDueToCap: number;
}

export class SrsQueueBuilder {
  constructor(private readonly scheduler = new FsrsScheduler()) {}

  /**
   * Builds today's review queue: LEARNING/RELEARNING due -> REVIEW due (lowest retrievability first) -> NEW (capped).
   */
  public buildQueue(
    allCards: SrsCard[],
    vocabMap: Map<string, VocabWithExamples>,
    options: SrsQueueOptions,
  ): BuiltSrsQueue {
    const now = options.now ?? new Date();
    const activeCards = allCards.filter((c) => !c.isSuspended);

    const learningAndRelearning: SrsCard[] = [];
    const dueReviews: Array<{ card: SrsCard; retrievability: number }> = [];
    const newCards: SrsCard[] = [];

    for (const card of activeCards) {
      if (card.state === 'NEW') {
        newCards.push(card);
        continue;
      }

      const isDue = new Date(card.scheduledFor).getTime() <= now.getTime();
      if (!isDue) continue;

      if (card.state === 'LEARNING' || card.state === 'RELEARNING') {
        learningAndRelearning.push(card);
      } else {
        const r = this.scheduler.calculateRetrievability(card, now);
        dueReviews.push({ card, retrievability: r });
      }
    }

    const totalDueBeforeCap = learningAndRelearning.length + dueReviews.length;

    dueReviews.sort((a, b) => a.retrievability - b.retrievability);
    learningAndRelearning.sort(
      (a, b) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime(),
    );

    const orderedDue = [
      ...learningAndRelearning,
      ...dueReviews.map((entry) => entry.card),
    ].slice(0, Math.max(0, options.dailyReviewCap));

    const remainingNewAllowance = Math.max(
      0,
      options.newCardsCap - (options.newIntroducedToday ?? 0),
    );

    newCards.sort((a, b) => {
      const va = vocabMap.get(a.targetId);
      const vb = vocabMap.get(b.targetId);
      if (va && vb && va.cefrLevel !== vb.cefrLevel) {
        return va.cefrLevel.localeCompare(vb.cefrLevel);
      }
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });

    const selectedNew = newCards.slice(0, remainingNewAllowance);
    const skippedNewDueToCap = Math.max(0, newCards.length - selectedNew.length);

    return {
      cards: [...orderedDue, ...selectedNew],
      dueCount: totalDueBeforeCap,
      skippedNewDueToCap,
    };
  }
}
