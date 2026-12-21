export type CardState = 'NEW' | 'LEARNING' | 'REVIEW' | 'RELEARNING';
export type FsrsGrade = 1 | 2 | 3 | 4;
export type ReviewModality = 'AUTO' | 'CONTEXT' | 'CLOZE' | 'AUDIO_FIRST';
export type ExecutedModality = 'CONTEXT' | 'CLOZE' | 'AUDIO_FIRST';

export interface SrsCard {
  id: string;
  userId: string;
  targetType: 'VOCAB';
  targetId: string;
  state: CardState;
  stability: number;
  difficulty: number;
  reps: number;
  lapses: number;
  consecutiveLapses: number;
  isLeech: boolean;
  lastReviewedAt: string | null;
  scheduledFor: string;
  createdAt: string;
  preferredModality: ReviewModality;
  visualOk: boolean;
  audioOk: boolean;
  productionOk: boolean;
  isSuspended: boolean;
}

export interface ReviewLog {
  id: string;
  cardId: string;
  rating: FsrsGrade;
  stateBefore: CardState;
  stabilityBefore: number;
  difficultyBefore: number;
  newStability: number;
  newDifficulty: number;
  elapsedMs: number;
  modalityUsed: ExecutedModality;
  isIntradayRequeue: boolean;
  reviewedAt: string;
}

export interface DailyWorkloadDay {
  date: string;
  dueReviews: number;
  plannedNew: number;
  estimatedMinutes: number;
}

export interface WorkloadProjection {
  days: DailyWorkloadDay[];
  averageDailyMinutes: number;
  exceedsBudget: boolean;
  suggestedNewCardsCap: number | null;
}
