export type ErrorCategoryCode =
  | 'L1_PREPOSITION_CALQUE'
  | 'L1_OMITTED_SUBJECT'
  | 'VERB_TENSE_ASPECT'
  | 'ARTICLE_USAGE'
  | 'FALSE_FRIEND'
  | 'WORD_ORDER'
  | 'COLLOCATION_MISMATCH'
  | 'AUXILIARY_DO_SUPPORT'
  | 'COUNTABILITY_PLURAL'
  | 'REGISTER_PRAGMATICS';

export type ErrorStage = 1 | 2 | 3;
export type ErrorStatus = 'ACTIVE' | 'PROBATION' | 'MASTERED' | 'PAUSED';
export type ErrorSeverity = 'LOW' | 'MEDIUM' | 'HIGH';
export type ErrorSourceType =
  | 'WRITING_CORRECTION'
  | 'WRITING_RECAST'
  | 'WRITING_PROBATION_CLEAN'
  | 'WRITING_PROBATION_RELAPSE'
  | 'SPEAKING_BLOCK'
  | 'MANUAL';

export type ErrorDrillType = 'UNDERSTAND' | 'CONTRAST' | 'CLOZE';

export interface ErrorPattern {
  id: string;
  userId: string;
  patternKey: string;
  categoryCode: ErrorCategoryCode;
  titleEs: string;
  isL1SpanishTransfer: boolean;
  severity: ErrorSeverity;
  stage: ErrorStage;
  status: ErrorStatus;
  practiceStep: number;
  relapseCount: number;
  spontaneousCleanUses: number;
  lastPracticedAt: string | null;
  scheduledFor: string;
  createdAt: string;
  updatedAt: string;
}

export interface ErrorEvidence {
  id: string;
  patternId: string;
  sourceType: ErrorSourceType;
  sourceSubmissionId: string | null;
  originalSentenceEn: string;
  correctedSentenceEn: string;
  explanationEs: string | null;
  occurredAt: string;
}

export interface ContrastDrillItem {
  naturalSentenceEn: string;
  l1TrapSentenceEn: string;
  focusSpan: string;
  whyNaturalEs: string;
}

export interface VariableClozeDrillItem {
  sentenceWithBlank: string;
  expectedAnswer: string;
  acceptedVariants: string[];
  hintEs: string;
  fullSentenceEn: string;
}

export interface ErrorPatternPack {
  patternId: string;
  contrastiveRuleEs: string;
  anchorExamples: string[];
  contrastDrills: ContrastDrillItem[];
  variableClozeDrills: VariableClozeDrillItem[];
  modelUsed: string | null;
  generatedAt: string;
}

export interface ErrorDrillLog {
  id: string;
  patternId: string;
  stageAtAttempt: ErrorStage;
  drillType: ErrorDrillType;
  isCorrect: boolean;
  wasMinorTypo: boolean;
  elapsedMs: number;
  practicedAt: string;
}

export const ERROR_CATEGORY_LABELS_ES: Record<ErrorCategoryCode, string> = {
  L1_PREPOSITION_CALQUE: 'Preposiciones',
  L1_OMITTED_SUBJECT: 'Uso del sujeto',
  VERB_TENSE_ASPECT: 'Tiempos verbales',
  ARTICLE_USAGE: 'Uso de artículos',
  FALSE_FRIEND: 'Falsos amigos',
  WORD_ORDER: 'Orden de palabras',
  COLLOCATION_MISMATCH: 'Combinaciones naturales',
  AUXILIARY_DO_SUPPORT: 'Preguntas y negaciones',
  COUNTABILITY_PLURAL: 'Contables e incontables',
  REGISTER_PRAGMATICS: 'Tono y registro',
};
