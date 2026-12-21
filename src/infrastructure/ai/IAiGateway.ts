import type { CefrLevel } from '../../core/types/profile';
import type { ErrorCategoryCode, ErrorSeverity } from '../../core/types/error-correction';
import type { WritingStyleMode } from '../../core/types/writing';
import type {
  ErrorPatternPackResponse,
  InboxBatchEnrichmentResponse,
  SpeakingBlockResolutionResponse,
  VocabEnrichmentResponse,
  WritingEvaluationResponse,
  WritingPhase1HintsResponse,
} from './schemas';

export interface WritingHintsContext {
  promptTitle?: string;
  styleMode?: WritingStyleMode;
  targetWords?: string[];
  topErrorReminders?: Array<{ patternKey: string; titleEs: string; tipEs: string }>;
  categoryHintDepth?: Partial<Record<ErrorCategoryCode, 'SUBTLE' | 'DIRECT'>>;
}

export interface WritingEvalContext {
  styleMode?: WritingStyleMode;
  targetWords?: string[];
  topErrorReminders?: Array<{ patternKey: string; titleEs: string; tipEs: string }>;
  previousHints?: Array<{
    id: string;
    categoryCode: ErrorCategoryCode;
    highlightedFragment: string;
    hintEs: string;
  }>;
  probationPatterns?: Array<{ patternKey: string; titleEs: string }>;
  promptTitle?: string;
}

export interface ErrorPatternSeed {
  patternKey: string;
  categoryCode: ErrorCategoryCode;
  titleEs: string;
  isL1SpanishTransfer: boolean;
  severity: ErrorSeverity;
  originalSentenceEn: string;
  correctedSentenceEn: string;
}

export interface IAiGateway {
  lookupVocabWord(word: string, sourceSentence?: string): Promise<VocabEnrichmentResponse>;
  enrichInboxBatch(
    items: Array<{ inboxId: string; rawExpression: string; sourceSentence?: string | null }>,
  ): Promise<InboxBatchEnrichmentResponse>;
  evaluateWritingPhase1(
    text: string,
    targetCefr: CefrLevel,
    context?: WritingHintsContext,
  ): Promise<WritingPhase1HintsResponse>;
  evaluateWritingFinal(
    draft1: string,
    draft2: string,
    targetCefr: CefrLevel,
    context?: WritingEvalContext,
  ): Promise<WritingEvaluationResponse>;
  evaluateMicroOutput(
    text: string,
    targetCefr: CefrLevel,
    context?: WritingEvalContext,
  ): Promise<WritingEvaluationResponse>;
  generateErrorPatternPack(seed: ErrorPatternSeed): Promise<ErrorPatternPackResponse>;
  resolveSpeakingBlock(
    spanishIdea: string,
    context?: string,
  ): Promise<SpeakingBlockResolutionResponse>;
}
