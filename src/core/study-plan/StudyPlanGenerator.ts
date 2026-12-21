import type { LearningFocus, LearnerProfile } from '../types/profile';

export const MAX_ERROR_EXERCISES_PER_SESSION = 6;
export const MAX_ERROR_MINUTES_PER_SESSION = 5;
const SECONDS_PER_REVIEW_CARD = 7;
const SECONDS_PER_NEW_CARD = 15;

export interface StudyPlanLiveCounts {
  dueReviewCount: number;
  newCardCount: number;
  dueErrorCount: number;
  activeErrorCount: number;
  pendingInboxCount: number;
}

export interface StudyPlanTextualGuide {
  focusLabelEs: string;
  levelSummaryEs: string;
  maxReviewMinutes: number;
  estimatedReviewMinutesNow: number | null;
  maxErrorExercises: number;
  maxErrorMinutes: number;
  writingMinutes: number;
  oralMinutes: number;
  weekendMinutes: number;
  writingScheduleLabelEs: string;
  oralScheduleLabelEs: string;
  busyDaySummaryEs: string;
}

const FOCUS_LABELS_ES: Record<LearningFocus, string> = {
  GENERAL: 'inglés general',
  WORK_TECH: 'trabajo y tecnología',
  CONVERSATION: 'conversación diaria',
  EXAM: 'preparación de examen',
};

export class StudyPlanGenerator {
  /**
   * Computes a realistic daily maximum time for card review based on the user's configured caps
   * rather than an arbitrary percentage of total daily study minutes.
   */
  public static computeMaxReviewMinutes(profile: Pick<LearnerProfile, 'srsDailyReviewCap' | 'srsNewCardsCap'>): number {
    const totalSeconds =
      profile.srsDailyReviewCap * SECONDS_PER_REVIEW_CARD +
      profile.srsNewCardsCap * SECONDS_PER_NEW_CARD;
    return Math.max(1, Math.min(20, Math.ceil(totalSeconds / 60)));
  }

  /**
   * Estimates how many minutes today's actual pending cards will take, capped by maxReviewMinutes.
   */
  public static estimateCurrentReviewMinutes(
    profile: Pick<LearnerProfile, 'srsDailyReviewCap' | 'srsNewCardsCap'>,
    dueReviewCount: number,
    newCardCount: number,
  ): number {
    const cappedDue = Math.min(Math.max(0, dueReviewCount), profile.srsDailyReviewCap);
    const cappedNew = Math.min(Math.max(0, newCardCount), profile.srsNewCardsCap);
    if (cappedDue === 0 && cappedNew === 0) return 0;

    const maxMinutes = StudyPlanGenerator.computeMaxReviewMinutes(profile);
    const totalSeconds = cappedDue * SECONDS_PER_REVIEW_CARD + cappedNew * SECONDS_PER_NEW_CARD;
    return Math.max(1, Math.min(maxMinutes, Math.ceil(totalSeconds / 60)));
  }

  /**
   * Builds the textual learning plan guide separating:
   * - Conditional in-app activities (card review & error correction)
   * - Core alternating in-app practice (writing & oral)
   * - Orientative outside-the-app guidance (never distorting the in-app budget)
   */
  public static buildTextualGuide(
    profile: LearnerProfile,
    liveCounts?: StudyPlanLiveCounts,
  ): StudyPlanTextualGuide {
    const isBeginner = profile.currentCefr === 'A1' || profile.currentCefr === 'A2';
    const maxReviewMinutes = StudyPlanGenerator.computeMaxReviewMinutes(profile);

    // Reserve a realistic average slot for conditional activities (review/errors) so core practice fits the weekday budget.
    const reservedConditional = Math.min(
      Math.max(5, Math.min(maxReviewMinutes, 10)),
      Math.round(profile.dailyBudgetMinutes * 0.35),
    );
    const coreWeekdayBudget = Math.max(10, profile.dailyBudgetMinutes - reservedConditional);

    const writingMinutes = isBeginner
      ? Math.max(8, Math.min(25, Math.round(coreWeekdayBudget * 0.85)))
      : Math.max(10, Math.min(40, coreWeekdayBudget));

    const oralMinutes = isBeginner
      ? Math.max(6, Math.min(15, Math.round(coreWeekdayBudget * 0.65)))
      : Math.max(10, Math.min(35, coreWeekdayBudget));

    const estimatedReviewMinutesNow = liveCounts
      ? StudyPlanGenerator.estimateCurrentReviewMinutes(
          profile,
          liveCounts.dueReviewCount,
          liveCounts.newCardCount,
        )
      : null;

    const levelSummaryEs = isBeginner
      ? 'Al estar construyendo base, priorizamos frases cortas, vocabulario útil de tu día a día y escritura sencilla antes de sesiones largas.'
      : 'En tu nivel priorizamos producción escrita y oral real, pulido puntual de errores repetidos y repasos rápidos sin perder tiempo en listas eternas.';

    const busyDaySummaryEs = `En un día complicado, quédate con máximo ${profile.minimumViableMinutes} min dentro de la app: repasa solo las tarjetas pendientes (si tienes) o haz una sesión corta de hasta ${MAX_ERROR_EXERCISES_PER_SESSION} ejercicios de errores si hay alguno activo. Mañana retomas el ritmo normal sin culpa.`;

    return {
      focusLabelEs: FOCUS_LABELS_ES[profile.learningFocus],
      levelSummaryEs,
      maxReviewMinutes,
      estimatedReviewMinutesNow,
      maxErrorExercises: MAX_ERROR_EXERCISES_PER_SESSION,
      maxErrorMinutes: MAX_ERROR_MINUTES_PER_SESSION,
      writingMinutes,
      oralMinutes,
      weekendMinutes: profile.weekendBudgetMinutes,
      writingScheduleLabelEs: 'lunes, miércoles y viernes',
      oralScheduleLabelEs: 'martes, jueves y sábado',
      busyDaySummaryEs,
    };
  }
}
