import type { AppTab } from './navigation';
import type { ErrorCategoryCode } from './error-correction';
import type { IrregularVerbForms } from './vocab';

export interface NextStepSuggestion {
  id: string;
  actionType:
    | 'SMART_REVIEW'
    | 'ERROR_CORRECTION'
    | 'PROCESS_INBOX'
    | 'WRITING_PRACTICE'
    | 'ORAL_PRACTICE';
  titleEs: string;
  rationaleEs: string;
  estimatedMinutes: number;
  targetTab: AppTab;
  targetSubTab?: string;
}

export interface WritingTargetWord {
  word: string;
  irregularForms: IrregularVerbForms | null;
}

export interface WritingContextPayload {
  targetWords: WritingTargetWord[];
  topErrorReminders: Array<{ patternKey: string; titleEs: string; tipEs: string }>;
  probationPatterns: Array<{ patternKey: string; titleEs: string }>;
  categoryHintDepth: Partial<Record<ErrorCategoryCode, 'SUBTLE' | 'DIRECT'>>;
}
