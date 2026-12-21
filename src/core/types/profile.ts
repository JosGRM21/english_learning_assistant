export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
export type AccentPreference = 'US' | 'UK';
export type LearningFocus = 'GENERAL' | 'WORK_TECH' | 'CONVERSATION' | 'EXAM';

export interface LearnerProfile {
  id: string;
  currentCefr: CefrLevel;
  targetCefr: CefrLevel;
  dailyBudgetMinutes: number;
  weekendBudgetMinutes: number;
  minimumViableMinutes: number;
  accentPreference: AccentPreference;
  immersionDefinitionsEnabled: boolean;
  learningFocus: LearningFocus;
  srsNewCardsCap: number;
  srsDailyReviewCap: number;
  onboardingCompleted: boolean;
  updatedAt: string;
}

export type SourceOrigin = 'EXTERNAL' | 'WRITING' | 'SPEAKING' | 'MANUAL';
export type CaptureStatus = 'PENDING' | 'PROCESSED' | 'DISCARDED';

export interface CaptureInboxItem {
  id: string;
  userId: string;
  rawExpression: string;
  sourceSentence: string | null;
  sourceOrigin: SourceOrigin;
  sourceLabel: string | null;
  userNote: string | null;
  status: CaptureStatus;
  linkedVocabId: string | null;
  createdAt: string;
  processedAt: string | null;
}
