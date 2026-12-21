import { z } from 'zod';

const CefrSchema = z.enum(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
const PartOfSpeechSchema = z.enum([
  'NOUN',
  'VERB',
  'ADJECTIVE',
  'ADVERB',
  'PREPOSITION',
  'CONJUNCTION',
  'ARTICLE_DETERMINER',
  'PRONOUN',
  'INTERJECTION',
  'CHUNK',
]);

export const ErrorCategoryCodeSchema = z.enum([
  'L1_PREPOSITION_CALQUE',
  'L1_OMITTED_SUBJECT',
  'VERB_TENSE_ASPECT',
  'ARTICLE_USAGE',
  'FALSE_FRIEND',
  'WORD_ORDER',
  'COLLOCATION_MISMATCH',
  'AUXILIARY_DO_SUPPORT',
  'COUNTABILITY_PLURAL',
  'REGISTER_PRAGMATICS',
]);

// 1. Vocab enrichment: STRICTLY 1 sense matching the source context (ADR-001)
export const VocabEnrichmentSchema = z.object({
  word: z.string().min(1),
  part_of_speech: PartOfSpeechSchema,
  cefr_level: CefrSchema,
  translation_es: z.string().min(1),
  definition_en: z.string().min(1),
  ipa_general_american: z.string().default(''),
  ipa_received_pronunciation: z.string().nullable().default(null),
  is_irregular_verb: z.boolean().default(false),
  irregular_forms: z
    .object({
      base: z.string(),
      past: z.string(),
      participle: z.string(),
    })
    .nullable()
    .default(null),
  is_separable_phrasal: z.boolean().nullable().default(null),
  is_false_friend: z.boolean().default(false),
  practical_note_es: z.string().nullable().default(null),
  grammar_pattern: z.string().nullable().default(null),
  collocations: z.array(z.string()).max(2).default([]),
  primary_example: z.object({
    sentence_en: z.string().min(1),
    sentence_es: z.string().min(1),
    cloze_target: z.string().min(1),
  }),
  extra_example: z
    .object({
      sentence_en: z.string().min(1),
      sentence_es: z.string().min(1),
      cloze_target: z.string().min(1),
    })
    .nullable()
    .default(null),
});
export type VocabEnrichmentResponse = z.infer<typeof VocabEnrichmentSchema>;

export const InboxBatchEnrichmentSchema = z.object({
  items: z.array(
    z.object({
      inbox_id: z.string(),
      vocab: VocabEnrichmentSchema,
    }),
  ),
});
export type InboxBatchEnrichmentResponse = z.infer<typeof InboxBatchEnrichmentSchema>;

// 2. Writing Phase 1 (Adaptive Hints — human copy, communicative focus)
export const WritingPhase1HintsSchema = z.object({
  encouragement_es: z.string(),
  hints: z.array(
    z.object({
      id: z.string(),
      category_code: ErrorCategoryCodeSchema,
      highlighted_fragment: z.string(),
      hint_es: z.string(),
      suggestion_type: z.enum(['REPAIR', 'NATURALNESS']),
    }),
  ),
});
export type WritingPhase1HintsResponse = z.infer<typeof WritingPhase1HintsSchema>;

// 3. Writing Final & Quick Mode (qualitative feedback, NO CEFR, NO arbitrary 0-5 scores)
export const WritingEvaluationSchema = z.object({
  clean_structural_version: z.string(),
  native_natural_version: z.string(),
  natural_contrasts: z
    .array(
      z.object({
        original_phrase: z.string(),
        natural_alternative: z.string(),
        meaning_es: z.string(),
        example_sentence_en: z.string(),
      }),
    )
    .max(3),
  qualitative_notes: z.object({
    clarity_es: z.string(),
    variety_es: z.string(),
    flow_es: z.string(),
    naturalness_es: z.string(),
  }),
  next_focus_es: z.string(),
  overall_feedback_es: z.string(),
  achievements_es: z.array(z.string()).max(4),
  corrections: z.array(
    z.object({
      pattern_key: z.string(),
      category_code: ErrorCategoryCodeSchema,
      title_es: z.string(),
      is_l1_spanish_transfer: z.boolean(),
      severity: z.enum(['LOW', 'MEDIUM', 'HIGH']),
      original_sentence_en: z.string(),
      corrected_sentence_en: z.string(),
      explanation_es: z.string(),
    }),
  ),
  probation_checks: z
    .array(
      z.object({
        pattern_key: z.string(),
        outcome: z.enum(['CLEAN_USAGE', 'RELAPSE', 'NOT_OBSERVED']),
        evidence_snippet: z.string().default(''),
      }),
    )
    .default([]),
  resolved_hint_ids: z.array(z.string()).default([]),
});
export type WritingEvaluationResponse = z.infer<typeof WritingEvaluationSchema>;

// 4. Compact offline Error Pattern Pack (generated ONCE per new pattern_key)
export const ErrorPatternPackSchema = z.object({
  contrastive_rule_es: z.string().min(5),
  anchor_examples: z.array(z.string()).min(2).max(2),
  contrast_drills: z
    .array(
      z.object({
        natural_sentence_en: z.string(),
        l1_trap_sentence_en: z.string(),
        focus_span: z.string(),
        why_natural_es: z.string(),
      }),
    )
    .min(2)
    .max(3),
  variable_cloze_drills: z
    .array(
      z.object({
        sentence_with_blank: z.string(),
        expected_answer: z.string(),
        accepted_variants: z.array(z.string()).default([]),
        hint_es: z.string(),
        full_sentence_en: z.string(),
      }),
    )
    .min(2)
    .max(4),
});
export type ErrorPatternPackResponse = z.infer<typeof ErrorPatternPackSchema>;

// 5. Speaking block resolver
export const SpeakingBlockResolutionSchema = z.object({
  natural_expression: z.string(),
  translation_es: z.string(),
  example_sentence_en: z.string(),
  example_sentence_es: z.string(),
  usage_tip_es: z.string(),
});
export type SpeakingBlockResolutionResponse = z.infer<typeof SpeakingBlockResolutionSchema>;
