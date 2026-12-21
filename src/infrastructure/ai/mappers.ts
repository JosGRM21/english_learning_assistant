import type { ErrorPatternPack } from '@/core/types/error-correction';
import type { ErrorPatternPackResponse } from './schemas';

/**
 * Maps an AI-generated error pattern pack payload into the domain model.
 */
export function mapErrorPatternPackResponse(
  patternId: string,
  response: ErrorPatternPackResponse,
  modelUsed: string | null,
): ErrorPatternPack {
  return {
    patternId,
    contrastiveRuleEs: response.contrastive_rule_es,
    anchorExamples: response.anchor_examples,
    contrastDrills: response.contrast_drills.map((d) => ({
      naturalSentenceEn: d.natural_sentence_en,
      l1TrapSentenceEn: d.l1_trap_sentence_en,
      focusSpan: d.focus_span,
      whyNaturalEs: d.why_natural_es,
    })),
    variableClozeDrills: response.variable_cloze_drills.map((d) => ({
      sentenceWithBlank: d.sentence_with_blank,
      expectedAnswer: d.expected_answer,
      acceptedVariants: d.accepted_variants,
      hintEs: d.hint_es,
      fullSentenceEn: d.full_sentence_en,
    })),
    modelUsed,
    generatedAt: new Date().toISOString(),
  };
}
