import { describe, expect, it } from 'vitest';
import { FsrsScheduler } from '../FsrsScheduler';
import { SrsQueueBuilder } from '../SrsQueueBuilder';
import { SrsSessionEngine } from '../SrsSessionEngine';
import { WorkloadProjector, computeObservedRecallPercent } from '../WorkloadProjector';
import type { ReviewLog, SrsCard } from '../../types/srs';
import type { VocabWithExamples } from '../../types/vocab';

function makeCard(id: string, overrides: Partial<SrsCard> = {}): SrsCard {
  return {
    id,
    userId: 'user_local',
    targetType: 'VOCAB',
    targetId: `v_${id}`,
    state: 'NEW',
    stability: 0,
    difficulty: 5,
    reps: 0,
    lapses: 0,
    consecutiveLapses: 0,
    isLeech: false,
    lastReviewedAt: null,
    scheduledFor: '2026-12-20T00:00:00Z',
    createdAt: '2026-12-10T00:00:00Z',
    preferredModality: 'AUTO',
    visualOk: false,
    audioOk: false,
    productionOk: false,
    isSuspended: false,
    ...overrides,
  };
}

function makeVocab(id: string, word: string): VocabWithExamples {
  return {
    id: `v_${id}`,
    word,
    partOfSpeech: 'CHUNK',
    definitionEn: 'example',
    translationEs: 'ejemplo',
    ipaGeneralAmerican: '',
    ipaReceivedPronunciation: null,
    cefrLevel: 'B1',
    masteryStatus: 'LEARNING',
    isIrregularVerb: false,
    irregularForms: null,
    isSeparablePhrasal: null,
    isFalseFriend: false,
    practicalNoteEs: null,
    collocations: [],
    grammarPattern: null,
    personalMnemonic: null,
    sourceOrigin: 'MANUAL',
    createdAt: '2026-12-10T00:00:00Z',
    examples: [
      {
        id: `ex_${id}`,
        vocabId: `v_${id}`,
        sentenceEn: `I use ${word} every day.`,
        sentenceEs: 'Lo uso todos los días.',
        clozeTarget: word,
        cefrLevel: 'B1',
        createdAt: '',
      },
    ],
  };
}

describe('Simplified SRS Core', () => {
  it('enforces daily NEW cap and orders due cards by retrievability', () => {
    const scheduler = new FsrsScheduler();
    const builder = new SrsQueueBuilder(scheduler);
    const cards = [
      makeCard('n1'),
      makeCard('n2'),
      makeCard('n3'),
      makeCard('r1', {
        state: 'REVIEW',
        stability: 2,
        lastReviewedAt: '2026-12-10T00:00:00Z',
        scheduledFor: '2026-12-15T00:00:00Z',
      }),
    ];
    const map = new Map(cards.map((c) => [c.targetId, makeVocab(c.id, c.id)]));

    const res = builder.buildQueue(cards, map, {
      newCardsCap: 2,
      dailyReviewCap: 50,
      now: new Date('2026-12-20T12:00:00Z'),
    });
    expect(res.dueCount).toBe(1);
    expect(res.cards).toHaveLength(3);
    expect(res.cards[0].id).toBe('r1');
    expect(res.skippedNewDueToCap).toBe(1);
  });

  it('re-queues failed cards intraday without inflating lapses on retry', () => {
    const entries = [
      { card: makeCard('c1', { state: 'REVIEW', stability: 5, reps: 3 }), vocab: makeVocab('c1', 'look up') },
      { card: makeCard('c2'), vocab: makeVocab('c2', 'figure out') },
    ];
    const engine = new SrsSessionEngine(entries);

    const fail = engine.submitGrade(1, 2000);
    expect(fail?.requeuedIntraday).toBe(true);
    expect(fail?.updatedCard.lapses).toBe(1);
    expect(engine.getProgress().remaining).toBe(2);

    // Clear c2, then retry c1 with grade 1 (intraday retry must NOT double-count lapse)
    engine.submitGrade(3, 1500);
    const retryFail = engine.submitGrade(1, 1500);
    expect(retryFail?.updatedCard.lapses).toBe(1);
  });

  it('never downgrades PRODUCTIVE_MASTERY during review', () => {
    const vocab = { ...makeVocab('c1', 'depend on'), masteryStatus: 'PRODUCTIVE_MASTERY' as const };
    const engine = new SrsSessionEngine([
      { card: makeCard('c1', { state: 'REVIEW', stability: 5, reps: 3 }), vocab },
    ]);
    const res = engine.submitGrade(3, 1500);
    expect(res?.nextMastery).toBe('PRODUCTIVE_MASTERY');
  });

  it('projects 7-day workload and computes observed recall percentage', () => {
    const cards = Array.from({ length: 20 }, (_, i) => makeCard(`c${i}`));
    const proj = WorkloadProjector.project7Days({
      cards,
      newCardsCap: 10,
      allocatedReviewMinutes: 10,
      now: new Date('2026-12-20T10:00:00Z'),
    });
    expect(proj.days).toHaveLength(7);

    const logs: ReviewLog[] = Array.from({ length: 12 }, (_, i) => ({
      id: `l${i}`,
      cardId: 'c1',
      rating: i < 10 ? 3 : 1,
      stateBefore: 'REVIEW',
      stabilityBefore: 3,
      difficultyBefore: 5,
      newStability: 5,
      newDifficulty: 5,
      elapsedMs: 1200,
      modalityUsed: 'CONTEXT',
      isIntradayRequeue: false,
      reviewedAt: '2026-12-20T10:00:00Z',
    }));
    expect(computeObservedRecallPercent(logs)).toEqual({ sampleSize: 12, percent: 83 });
    expect(computeObservedRecallPercent(logs.slice(0, 5)).percent).toBeNull();
  });
});
