import { describe, expect, it } from 'vitest';
import {
  ErrorAnswerValidator,
  ErrorMasteryModel,
  ErrorSessionBuilder,
} from '../ErrorMasteryModel';
import type { ErrorPattern, ErrorPatternPack } from '../../types/error-correction';

function makePattern(overrides: Partial<ErrorPattern> = {}): ErrorPattern {
  return {
    id: 'pat_1',
    userId: 'user_local',
    patternKey: 'PREP_DEPEND_ON',
    categoryCode: 'L1_PREPOSITION_CALQUE',
    titleEs: 'Usar depend on',
    isL1SpanishTransfer: true,
    severity: 'HIGH',
    stage: 1,
    status: 'ACTIVE',
    practiceStep: 0,
    relapseCount: 0,
    spontaneousCleanUses: 0,
    lastPracticedAt: null,
    scheduledFor: '2026-12-20T00:00:00Z',
    createdAt: '2026-12-20T00:00:00Z',
    updatedAt: '2026-12-20T00:00:00Z',
    ...overrides,
  };
}

const PACK: ErrorPatternPack = {
  patternId: 'pat_1',
  contrastiveRuleEs: 'En inglés se dice depend on.',
  anchorExamples: ['It depends on you.', 'We depend on good data.'],
  contrastDrills: [
    {
      naturalSentenceEn: 'It depends on the weather.',
      l1TrapSentenceEn: 'It depends of the weather.',
      focusSpan: 'depends on',
      whyNaturalEs: 'Siempre con on.',
    },
    {
      naturalSentenceEn: 'You can depend on me.',
      l1TrapSentenceEn: 'You can depend of me.',
      focusSpan: 'depend on',
      whyNaturalEs: 'Siempre con on.',
    },
  ],
  variableClozeDrills: [
    {
      sentenceWithBlank: 'Everything [ ____ ] your choice.',
      expectedAnswer: 'depends on',
      acceptedVariants: [],
      hintEs: 'depende de',
      fullSentenceEn: 'Everything depends on your choice.',
    },
    {
      sentenceWithBlank: 'We [ ____ ] teamwork.',
      expectedAnswer: 'depend on',
      acceptedVariants: [],
      hintEs: 'dependemos de',
      fullSentenceEn: 'We depend on teamwork.',
    },
  ],
  modelUsed: 'gemini-3.8-flash',
  generatedAt: '2026-12-20T00:00:00Z',
};

describe('ErrorMasteryModel (3-step simplified flow)', () => {
  it('advances Step 1 -> Step 2 (0, 2, 7, 14d) -> Step 3 Probation', () => {
    const model = new ErrorMasteryModel();
    const base = new Date('2026-12-20T10:00:00Z');

    // Step 1 -> Step 2
    let res = model.recordDrillAttempt(makePattern(), true, false, base);
    expect(res.updatedPattern.stage).toBe(2);
    expect(res.updatedPattern.practiceStep).toBe(0);
    expect(res.advancedStage).toBe(true);

    // Step 2: step 0 -> 1 (+2d) -> 2 (+7d) -> 3 (+14d) -> Step 3 Probation
    res = model.recordDrillAttempt(res.updatedPattern, true, false, base);
    expect(res.updatedPattern.practiceStep).toBe(1);

    res = model.recordDrillAttempt(res.updatedPattern, true, false, base);
    expect(res.updatedPattern.practiceStep).toBe(2);

    res = model.recordDrillAttempt(res.updatedPattern, true, false, base);
    expect(res.updatedPattern.practiceStep).toBe(3);

    res = model.recordDrillAttempt(res.updatedPattern, true, false, base);
    expect(res.updatedPattern.stage).toBe(3);
    expect(res.updatedPattern.status).toBe('PROBATION');
    expect(res.enteredProbation).toBe(true);
  });

  it('tolerates minor typos without regressing step progress', () => {
    const model = new ErrorMasteryModel();
    const pat = makePattern({ stage: 2, practiceStep: 2 });
    const res = model.recordDrillAttempt(pat, false, true);
    expect(res.updatedPattern.practiceStep).toBe(2);
    expect(res.updatedPattern.stage).toBe(2);
  });

  it('requires 1 clean use without relapse, 2 clean uses after relapse', () => {
    const model = new ErrorMasteryModel();
    const cleanPat = makePattern({ stage: 3, status: 'PROBATION', relapseCount: 0 });
    expect(model.applyProbationOutcome(cleanPat, 'CLEAN_USAGE').status).toBe('MASTERED');

    const relapsed = model.applyProbationOutcome(cleanPat, 'RELAPSE');
    expect(relapsed.status).toBe('ACTIVE');
    expect(relapsed.stage).toBe(2);
    expect(relapsed.relapseCount).toBe(1);

    const probAgain = { ...relapsed, stage: 3 as const, status: 'PROBATION' as const };
    const afterOne = model.applyProbationOutcome(probAgain, 'CLEAN_USAGE');
    expect(afterOne.status).toBe('PROBATION');
    expect(model.applyProbationOutcome(afterOne, 'CLEAN_USAGE').status).toBe('MASTERED');
  });

  it('builds focused 3-step exercises without Phase 4 interleaving', () => {
    const packs = new Map([['pat_1', PACK]]);
    const s1 = ErrorSessionBuilder.buildSession({
      patterns: [makePattern({ stage: 1 })],
      packsMap: packs,
    });
    expect(s1[0].exerciseType).toBe('STEP_1_UNDERSTAND');

    const s2Contrast = ErrorSessionBuilder.buildSession({
      patterns: [makePattern({ stage: 2, practiceStep: 0 })],
      packsMap: packs,
    });
    expect(s2Contrast[0].exerciseType).toBe('STEP_2_CONTRAST');

    const s2Cloze = ErrorSessionBuilder.buildSession({
      patterns: [makePattern({ stage: 2, practiceStep: 2 })],
      packsMap: packs,
    });
    expect(s2Cloze[0].exerciseType).toBe('STEP_2_CLOZE');
  });

  it('validates cloze answers distinguishing minor typo vs real error', () => {
    expect(ErrorAnswerValidator.validateCloze('depends on', 'depends on').isCorrect).toBe(true);
    const typo = ErrorAnswerValidator.validateCloze('depnds on', 'depends on');
    expect(typo.isCorrect).toBe(false);
    expect(typo.wasMinorTypo).toBe(true);
    const wrong = ErrorAnswerValidator.validateCloze('depends of', 'depends on');
    expect(wrong.isCorrect).toBe(false);
    expect(wrong.wasMinorTypo).toBe(false);
  });
});
