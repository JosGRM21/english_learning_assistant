import type {
  ErrorPattern,
  ErrorPatternPack,
  ErrorStage,
  ErrorStatus,
} from '../types/error-correction';

/**
 * Simple 3-step spacing rhythm (same day -> 2d -> 7d -> 14d -> silent writing check).
 */
export const SIMPLE_PRACTICE_INTERVAL_DAYS = [0, 2, 7, 14] as const;

export interface ErrorAttemptResult {
  updatedPattern: ErrorPattern;
  advancedStage: boolean;
  enteredProbation: boolean;
}

export class ErrorMasteryModel {
  public static requiredProbationCleanUses(relapseCount: number): number {
    return relapseCount >= 1 ? 2 : 1;
  }

  public static getHumanStageLabel(pattern: Pick<ErrorPattern, 'stage' | 'status'>): string {
    if (pattern.status === 'MASTERED') return 'Superado';
    if (pattern.status === 'PROBATION' || pattern.stage === 3) return 'Comprobando al escribir';
    if (pattern.stage === 1) return 'Nuevo';
    return 'Practicando';
  }

  public static getStageProgressPercent(
    pattern: Pick<ErrorPattern, 'stage' | 'status' | 'practiceStep'>,
  ): number {
    if (pattern.status === 'MASTERED') return 100;
    if (pattern.status === 'PROBATION' || pattern.stage === 3) return 85;
    if (pattern.stage === 2) return 30 + Math.min(3, pattern.practiceStep) * 15;
    return 15;
  }

  /**
   * 0-AI relapse handling when the same pattern_key appears again in writing or speaking.
   */
  public recordSpontaneousRelapse(pattern: ErrorPattern, now: Date = new Date()): ErrorPattern {
    return {
      ...pattern,
      stage: 2,
      status: 'ACTIVE',
      practiceStep: 1,
      relapseCount: pattern.relapseCount + 1,
      spontaneousCleanUses: 0,
      scheduledFor: now.toISOString(),
      updatedAt: now.toISOString(),
    };
  }

  /**
   * Advances or regresses the simplified 3-step state (Step 1 Understand -> Step 2 Practice -> Step 3 Writing check).
   */
  public recordDrillAttempt(
    pattern: ErrorPattern,
    isCorrect: boolean,
    wasMinorTypo: boolean,
    now: Date = new Date(),
  ): ErrorAttemptResult {
    // Minor typo in an unrelated word does not punish progress
    if (!isCorrect && wasMinorTypo) {
      return {
        updatedPattern: {
          ...pattern,
          lastPracticedAt: now.toISOString(),
          updatedAt: now.toISOString(),
        },
        advancedStage: false,
        enteredProbation: false,
      };
    }

    let nextStage: ErrorStage = pattern.stage;
    let nextStatus: ErrorStatus = pattern.status === 'MASTERED' ? 'ACTIVE' : pattern.status;
    let nextStep = pattern.practiceStep;
    let nextIntervalDays = 0;
    let advancedStage = false;
    let enteredProbation = false;

    if (pattern.stage === 1 && isCorrect) {
      nextStage = 2;
      nextStep = 0;
      nextIntervalDays = 0; // Ready for first context practice immediately
      advancedStage = true;
    } else if (pattern.stage === 2) {
      if (isCorrect) {
        const candidateStep = pattern.practiceStep + 1;
        if (candidateStep >= SIMPLE_PRACTICE_INTERVAL_DAYS.length) {
          nextStage = 3;
          nextStatus = 'PROBATION';
          nextStep = 3;
          nextIntervalDays = 0;
          advancedStage = true;
          enteredProbation = true;
        } else {
          nextStep = candidateStep;
          nextIntervalDays = SIMPLE_PRACTICE_INTERVAL_DAYS[candidateStep];
        }
      } else {
        nextStep = Math.max(0, pattern.practiceStep - 1);
        nextIntervalDays = 0;
      }
    }

    const scheduledDate = new Date(now);
    scheduledDate.setDate(scheduledDate.getDate() + nextIntervalDays);
    if (nextIntervalDays > 0) scheduledDate.setHours(4, 0, 0, 0);

    return {
      updatedPattern: {
        ...pattern,
        stage: nextStage,
        status: nextStatus,
        practiceStep: nextStep,
        lastPracticedAt: now.toISOString(),
        scheduledFor: scheduledDate.toISOString(),
        updatedAt: now.toISOString(),
      },
      advancedStage,
      enteredProbation,
    };
  }

  /**
   * Step 3 silent verification from spontaneous writing evaluation.
   */
  public applyProbationOutcome(
    pattern: ErrorPattern,
    outcome: 'CLEAN_USAGE' | 'RELAPSE' | 'NOT_OBSERVED',
    now: Date = new Date(),
  ): ErrorPattern {
    if (outcome === 'NOT_OBSERVED') {
      if (pattern.status === 'PROBATION' && pattern.lastPracticedAt) {
        const daysSince =
          (now.getTime() - new Date(pattern.lastPracticedAt).getTime()) / (1000 * 60 * 60 * 24);
        if (daysSince >= 30) {
          return {
            ...pattern,
            status: 'MASTERED',
            updatedAt: now.toISOString(),
          };
        }
      }
      return pattern;
    }

    if (outcome === 'RELAPSE') {
      return this.recordSpontaneousRelapse(pattern, now);
    }

    const cleanUses = pattern.spontaneousCleanUses + 1;
    const needed = ErrorMasteryModel.requiredProbationCleanUses(pattern.relapseCount);
    const isMastered = cleanUses >= needed;

    return {
      ...pattern,
      spontaneousCleanUses: cleanUses,
      status: isMastered ? 'MASTERED' : 'PROBATION',
      updatedAt: now.toISOString(),
    };
  }
}

export interface ErrorSessionExercise {
  pattern: ErrorPattern;
  pack: ErrorPatternPack;
  exerciseType: 'STEP_1_UNDERSTAND' | 'STEP_2_CONTRAST' | 'STEP_2_CLOZE';
  drillIndex: number;
}

export class ErrorSessionBuilder {
  /**
   * Builds a focused 3-5 min session (5-8 exercises) sorted by due status then relapseCount.
   */
  public static buildSession(params: {
    patterns: ErrorPattern[];
    packsMap: Map<string, ErrorPatternPack>;
    maxExercises?: number;
    now?: Date;
  }): ErrorSessionExercise[] {
    const now = params.now ?? new Date();
    const maxExercises = params.maxExercises ?? 6;

    const eligible = params.patterns
      .filter((p) => p.status === 'ACTIVE' && params.packsMap.has(p.id))
      .sort((a, b) => {
        const aDue = new Date(a.scheduledFor).getTime() <= now.getTime() ? 1 : 0;
        const bDue = new Date(b.scheduledFor).getTime() <= now.getTime() ? 1 : 0;
        if (aDue !== bDue) return bDue - aDue;
        return b.relapseCount - a.relapseCount;
      });

    const exercises: ErrorSessionExercise[] = [];

    for (const pattern of eligible) {
      if (exercises.length >= maxExercises) break;
      const pack = params.packsMap.get(pattern.id)!;

      if (pattern.stage === 1) {
        exercises.push({
          pattern,
          pack,
          exerciseType: 'STEP_1_UNDERSTAND',
          drillIndex: 0,
        });
      } else if (pattern.stage === 2) {
        const useCloze = pattern.practiceStep >= 2 && pack.variableClozeDrills.length > 0;
        if (useCloze) {
          exercises.push({
            pattern,
            pack,
            exerciseType: 'STEP_2_CLOZE',
            drillIndex: pattern.practiceStep % pack.variableClozeDrills.length,
          });
        } else if (pack.contrastDrills.length > 0) {
          exercises.push({
            pattern,
            pack,
            exerciseType: 'STEP_2_CONTRAST',
            drillIndex: pattern.practiceStep % pack.contrastDrills.length,
          });
        } else if (pack.variableClozeDrills.length > 0) {
          exercises.push({
            pattern,
            pack,
            exerciseType: 'STEP_2_CLOZE',
            drillIndex: pattern.practiceStep % pack.variableClozeDrills.length,
          });
        }
      }
    }

    return exercises;
  }
}

export class ErrorAnswerValidator {
  private static normalize(s: string): string {
    return s
      .trim()
      .toLowerCase()
      .replace(/[.,!?;:'"()]/g, '')
      .replace(/\s+/g, ' ');
  }

  private static levenshtein(a: string, b: string): number {
    const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) dp[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        dp[i][j] =
          a[i - 1] === b[j - 1]
            ? dp[i - 1][j - 1]
            : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
      }
    }
    return dp[a.length][b.length];
  }

  public static validateCloze(
    userInput: string,
    expected: string,
    acceptedVariants: string[] = [],
  ): { isCorrect: boolean; wasMinorTypo: boolean; feedbackEs: string } {
    const cleanInput = ErrorAnswerValidator.normalize(userInput);
    const validAnswers = [expected, ...acceptedVariants].map(ErrorAnswerValidator.normalize);

    if (!cleanInput) {
      return {
        isCorrect: false,
        wasMinorTypo: false,
        feedbackEs: 'Escribe la expresión para comprobarla.',
      };
    }

    if (validAnswers.includes(cleanInput)) {
      return {
        isCorrect: true,
        wasMinorTypo: false,
        feedbackEs: '¡Exacto! Suena completamente natural.',
      };
    }

    for (const target of validAnswers) {
      const dist = ErrorAnswerValidator.levenshtein(cleanInput, target);
      if (target.length >= 6 && dist <= 2) {
        const inputWords = cleanInput.split(' ');
        const targetWords = target.split(' ');
        const shortTokensMatch = targetWords.every(
          (tok, idx) => tok.length > 3 || inputWords[idx] === tok,
        );
        if (shortTokensMatch && inputWords.length === targetWords.length) {
          return {
            isCorrect: false,
            wasMinorTypo: true,
            feedbackEs: `Casi perfecto: revisa solo una letra ("${expected}").`,
          };
        }
      }
    }

    return {
      isCorrect: false,
      wasMinorTypo: false,
      feedbackEs: `Forma natural: "${expected}".`,
    };
  }
}
