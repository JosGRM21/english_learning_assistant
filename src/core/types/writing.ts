import type { CefrLevel } from './profile';
import type { ErrorCategoryCode, ErrorSeverity } from './error-correction';

export type WritingStyleMode = 'NATURAL' | 'FORMAL';
export type WritingTopicFormat =
  | 'EXTERNAL_REACTION'
  | 'OPINION_STORY'
  | 'REAL_MESSAGE'
  | 'FREE';
export type WritingSubmissionMode = 'QUICK' | 'GUIDED';
export type WritingSubmissionStatus =
  | 'DRAFT'
  | 'PHASE_1_HINTS'
  | 'EVALUATED'
  | 'ERROR';

export interface WritingSubmission {
  id: string;
  userId: string;
  submissionMode: WritingSubmissionMode;
  styleMode: WritingStyleMode;
  topicFormat: WritingTopicFormat;
  promptTitle: string | null;
  userText: string;
  wordCount: number;
  targetCefr: CefrLevel;
  status: WritingSubmissionStatus;
  durationSeconds: number | null;
  submittedAt: string;
}

export interface WritingHintItem {
  id: string;
  categoryCode: ErrorCategoryCode;
  highlightedFragment: string;
  hintEs: string;
  suggestionType: 'REPAIR' | 'NATURALNESS';
}

export interface WritingDraftRevision {
  id: string;
  submissionId: string;
  revisionNumber: number;
  draftText: string;
  hints: WritingHintItem[];
  resolvedHintsCount: number;
  createdAt: string;
}

export interface WritingCorrectionCandidate {
  patternKey: string;
  categoryCode: ErrorCategoryCode;
  titleEs: string;
  isL1SpanishTransfer: boolean;
  severity: ErrorSeverity;
  originalSentenceEn: string;
  correctedSentenceEn: string;
  explanationEs: string;
  preselected: boolean;
}

export interface WritingNaturalContrast {
  originalPhrase: string;
  naturalAlternative: string;
  meaningEs: string;
  exampleSentenceEn: string;
}

export interface WritingProbationCheck {
  patternKey: string;
  outcome: 'CLEAN_USAGE' | 'RELAPSE' | 'NOT_OBSERVED';
  evidenceSnippet: string;
}

export interface WritingQualitativeNotes {
  clarityEs: string;
  varietyEs: string;
  flowEs: string;
  naturalnessEs: string;
}

export interface WritingEvaluation {
  id: string;
  submissionId: string;
  modelUsed: string;
  cleanStructuralVersion: string;
  nativeNaturalVersion: string;
  naturalContrasts: WritingNaturalContrast[];
  qualitativeNotes: WritingQualitativeNotes;
  nextFocusEs: string;
  overallFeedbackEs: string;
  achievementsEs: string[];
  corrections: WritingCorrectionCandidate[];
  probationChecks: WritingProbationCheck[];
  resolvedHintIds: string[];
  lexicalVarietyScore: number;
  selfRepairRate: number | null;
  errorsPer100Words: number;
  evaluatedAt: string;
}
