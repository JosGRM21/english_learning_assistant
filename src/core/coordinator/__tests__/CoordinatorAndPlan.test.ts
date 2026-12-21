import { describe, expect, it } from 'vitest';
import { DailyFlowCoordinator } from '../DailyFlowCoordinator';
import { StudyPlanGenerator } from '../../study-plan/StudyPlanGenerator';
import type { LearnerProfile } from '../../types/profile';
import type { ErrorDrillLog, ErrorPattern } from '../../types/error-correction';

const PROFILE: LearnerProfile = {
  id: 'user_local',
  currentCefr: 'B2',
  targetCefr: 'C1',
  dailyBudgetMinutes: 45,
  weekendBudgetMinutes: 60,
  minimumViableMinutes: 15,
  accentPreference: 'US',
  immersionDefinitionsEnabled: false,
  learningFocus: 'CONVERSATION',
  srsNewCardsCap: 12,
  srsDailyReviewCap: 60,
  onboardingCompleted: true,
  updatedAt: '2026-12-20T10:00:00Z',
};

describe('DailyFlowCoordinator & Simplified StudyPlanGenerator', () => {
  it('prioritizes review -> errors -> inbox -> writing -> oral transparently', () => {
    expect(
      DailyFlowCoordinator.computeNextStep({
        dueReviewCount: 8,
        dueErrorCount: 2,
        pendingInboxCount: 3,
        didWriteToday: false,
        didOralToday: false,
        isMinimumViableDay: false,
        minimumViableMinutes: 15,
      }).actionType,
    ).toBe('SMART_REVIEW');

    expect(
      DailyFlowCoordinator.computeNextStep({
        dueReviewCount: 0,
        dueErrorCount: 2,
        pendingInboxCount: 3,
        didWriteToday: false,
        didOralToday: false,
        isMinimumViableDay: false,
        minimumViableMinutes: 15,
      }).actionType,
    ).toBe('ERROR_CORRECTION');

    expect(
      DailyFlowCoordinator.computeNextStep({
        dueReviewCount: 0,
        dueErrorCount: 0,
        pendingInboxCount: 2,
        didWriteToday: false,
        didOralToday: false,
        isMinimumViableDay: false,
        minimumViableMinutes: 15,
      }).actionType,
    ).toBe('PROCESS_INBOX');

    expect(
      DailyFlowCoordinator.computeNextStep({
        dueReviewCount: 0,
        dueErrorCount: 0,
        pendingInboxCount: 0,
        didWriteToday: false,
        didOralToday: false,
        isMinimumViableDay: false,
        minimumViableMinutes: 15,
      }).actionType,
    ).toBe('WRITING_PRACTICE');

    expect(
      DailyFlowCoordinator.computeNextStep({
        dueReviewCount: 0,
        dueErrorCount: 0,
        pendingInboxCount: 0,
        didWriteToday: true,
        didOralToday: false,
        isMinimumViableDay: false,
        minimumViableMinutes: 15,
      }).actionType,
    ).toBe('ORAL_PRACTICE');
  });

  it('computes real categoryHintDepth from error patterns and drill logs', () => {
    const patterns: ErrorPattern[] = [
      {
        id: 'p1',
        userId: 'user_local',
        patternKey: 'PREP_DEPEND_ON',
        categoryCode: 'L1_PREPOSITION_CALQUE',
        titleEs: 'Usar depend on',
        isL1SpanishTransfer: true,
        severity: 'HIGH',
        stage: 2,
        status: 'ACTIVE',
        practiceStep: 1,
        relapseCount: 2,
        spontaneousCleanUses: 0,
        lastPracticedAt: null,
        scheduledFor: '2026-12-20T00:00:00Z',
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-20T00:00:00Z',
      },
      {
        id: 'p2',
        userId: 'user_local',
        patternKey: 'ART_THE_LIFE',
        categoryCode: 'ARTICLE_USAGE',
        titleEs: 'Sin artículo en conceptos generales',
        isL1SpanishTransfer: true,
        severity: 'LOW',
        stage: 3,
        status: 'PROBATION',
        practiceStep: 3,
        relapseCount: 0,
        spontaneousCleanUses: 0,
        lastPracticedAt: '2026-12-10T00:00:00Z',
        scheduledFor: '2026-12-20T00:00:00Z',
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-10T00:00:00Z',
      },
    ];
    const drillLogs: ErrorDrillLog[] = [
      {
        id: 'd1',
        patternId: 'p2',
        stageAtAttempt: 2,
        drillType: 'CLOZE',
        isCorrect: true,
        wasMinorTypo: false,
        elapsedMs: 1200,
        practicedAt: '2026-12-10T00:00:00Z',
      },
    ];

    const ctx = DailyFlowCoordinator.buildWritingContext({
      vocab: [],
      errorPatterns: patterns,
      errorExamplesMap: { p1: 'It depends on you.' },
      errorDrillLogs: drillLogs,
    });

    expect(ctx.topErrorReminders).toHaveLength(1);
    expect(ctx.topErrorReminders[0].patternKey).toBe('PREP_DEPEND_ON');
    expect(ctx.probationPatterns).toEqual([
      { patternKey: 'ART_THE_LIFE', titleEs: 'Sin artículo en conceptos generales' },
    ]);
    expect(ctx.categoryHintDepth.L1_PREPOSITION_CALQUE).toBe('DIRECT');
    expect(ctx.categoryHintDepth.ARTICLE_USAGE).toBe('SUBTLE');
  });

  it('computes realistic cap-based review times and textual guide without mixing external minutes', () => {
    // 60 reviews * 7s + 12 new * 15s = 600s = 10 min max
    expect(StudyPlanGenerator.computeMaxReviewMinutes(PROFILE)).toBe(10);
    expect(StudyPlanGenerator.estimateCurrentReviewMinutes(PROFILE, 0, 0)).toBe(0);
    expect(StudyPlanGenerator.estimateCurrentReviewMinutes(PROFILE, 10, 0)).toBe(2);

    const guide = StudyPlanGenerator.buildTextualGuide(PROFILE, {
      dueReviewCount: 0,
      newCardCount: 0,
      dueErrorCount: 0,
      activeErrorCount: 0,
      pendingInboxCount: 0,
    });
    expect(guide.maxReviewMinutes).toBe(10);
    expect(guide.estimatedReviewMinutesNow).toBe(0);
    expect(guide.maxErrorExercises).toBe(6);
    expect(guide.maxErrorMinutes).toBe(5);
    expect(guide.writingMinutes).toBeLessThanOrEqual(PROFILE.dailyBudgetMinutes);
    expect(guide.oralMinutes).toBeLessThanOrEqual(PROFILE.dailyBudgetMinutes);
    expect(guide.weekendMinutes).toBe(PROFILE.weekendBudgetMinutes);
  });
});
