import type { CefrLevel } from '../../core/types/profile';
import type {
  ErrorPatternSeed,
  IAiGateway,
  WritingEvalContext,
  WritingHintsContext,
} from './IAiGateway';
import type {
  ErrorPatternPackResponse,
  InboxBatchEnrichmentResponse,
  SpeakingBlockResolutionResponse,
  VocabEnrichmentResponse,
  WritingEvaluationResponse,
  WritingPhase1HintsResponse,
} from './schemas';

export class MockAiGateway implements IAiGateway {
  public async lookupVocabWord(
    word: string,
    sourceSentence?: string,
  ): Promise<VocabEnrichmentResponse> {
    const clean = word.trim() || 'expression';
    return {
      word: clean,
      part_of_speech: clean.includes(' ') ? 'CHUNK' : 'VERB',
      cefr_level: 'B1',
      translation_es: `significado contextual de ${clean}`,
      definition_en: `to use ${clean} naturally in context`,
      ipa_general_american: '/ɪɡˈzæmpəl/',
      ipa_received_pronunciation: null,
      is_irregular_verb: false,
      irregular_forms: null,
      is_separable_phrasal: null,
      is_false_friend: false,
      practical_note_es: null,
      grammar_pattern: null,
      collocations: [`${clean} quickly`],
      primary_example: {
        sentence_en: sourceSentence?.trim() || `I try to ${clean} every morning.`,
        sentence_es: `Intento usar "${clean}" cada mañana.`,
        cloze_target: clean,
      },
      extra_example: {
        sentence_en: `She managed to ${clean} before the meeting.`,
        sentence_es: `Ella logró hacerlo antes de la reunión.`,
        cloze_target: clean,
      },
    };
  }

  public async enrichInboxBatch(
    items: Array<{ inboxId: string; rawExpression: string; sourceSentence?: string | null }>,
  ): Promise<InboxBatchEnrichmentResponse> {
    const enriched = await Promise.all(
      items.map(async (item) => ({
        inbox_id: item.inboxId,
        vocab: await this.lookupVocabWord(item.rawExpression, item.sourceSentence ?? undefined),
      })),
    );
    return { items: enriched };
  }

  public async evaluateWritingPhase1(
    text: string,
    _targetCefr: CefrLevel,
    _context?: WritingHintsContext,
  ): Promise<WritingPhase1HintsResponse> {
    const firstWords = text.trim().split(/\s+/).slice(0, 4).join(' ') || 'your sentence';
    return {
      encouragement_es:
        'Buen borrador inicial. Revisa estos detalles puntuales para que suene más natural:',
      hints: [
        {
          id: 'hint_1',
          category_code: 'L1_PREPOSITION_CALQUE',
          highlighted_fragment: firstWords,
          hint_es: 'Revisa qué preposición acompaña de forma natural al verbo en esta parte.',
          suggestion_type: 'REPAIR',
        },
      ],
    };
  }

  public async evaluateWritingFinal(
    draft1: string,
    draft2: string,
    _targetCefr: CefrLevel,
    context?: WritingEvalContext,
  ): Promise<WritingEvaluationResponse> {
    const cleanText = draft2.trim() || draft1.trim();
    const hasDependOf = cleanText.toLowerCase().includes('depend of');
    const probationChecks = (context?.probationPatterns ?? []).map((p) => ({
      pattern_key: p.patternKey,
      outcome: hasDependOf ? ('RELAPSE' as const) : ('CLEAN_USAGE' as const),
      evidence_snippet: cleanText.slice(0, 80),
    }));

    const resolvedHintIds = (context?.previousHints ?? [])
      .filter((h) => h.id && !draft2.includes(h.highlightedFragment))
      .map((h) => h.id);

    return {
      clean_structural_version: cleanText.replace(/depend of/gi, 'depend on'),
      native_natural_version: cleanText.replace(/depend of/gi, 'depend on'),
      natural_contrasts: [
        {
          original_phrase: 'very important thing',
          natural_alternative: 'a key priority',
          meaning_es: 'una prioridad clave',
          example_sentence_en: 'Clear communication is a key priority for our team.',
        },
      ],
      qualitative_notes: {
        clarity_es: 'Tus ideas se entienden con facilidad de principio a fin.',
        variety_es: 'Usas un vocabulario adecuado y cotidiano para el tema.',
        flow_es: 'Las oraciones se enlazan de manera natural y directa.',
        naturalness_es: hasDependOf
          ? 'Atención a las preposiciones traducidas literalmente del español.'
          : 'Tono muy cercano a cómo lo diría un hablante nativo.',
      },
      next_focus_es: hasDependOf
        ? 'Vigila siempre usar "depend on" en lugar de "depend of".'
        : 'Intenta incluir una o dos expresiones nuevas en tu próxima práctica.',
      overall_feedback_es: 'Tu texto comunica la idea con claridad y fluidez.',
      achievements_es: ['Mantuviste una estructura clara de principio a fin.'],
      corrections: hasDependOf
        ? [
            {
              pattern_key: 'PREP_DEPEND_ON',
              category_code: 'L1_PREPOSITION_CALQUE',
              title_es: 'Usar "depend on" en vez de "depend of"',
              is_l1_spanish_transfer: true,
              severity: 'HIGH',
              original_sentence_en: cleanText,
              corrected_sentence_en: cleanText.replace(/depend of/gi, 'depend on'),
              explanation_es: 'En inglés el verbo "depend" siempre se combina con "on".',
            },
          ]
        : [],
      probation_checks: probationChecks,
      resolved_hint_ids: resolvedHintIds,
    };
  }

  public async evaluateMicroOutput(
    text: string,
    targetCefr: CefrLevel,
    context?: WritingEvalContext,
  ): Promise<WritingEvaluationResponse> {
    return this.evaluateWritingFinal(text, text, targetCefr, {
      ...context,
      previousHints: [],
    });
  }

  public async generateErrorPatternPack(
    seed: ErrorPatternSeed,
  ): Promise<ErrorPatternPackResponse> {
    return {
      contrastive_rule_es: `${seed.titleEs}. Evita traducir literalmente desde el español.`,
      anchor_examples: [
        seed.correctedSentenceEn,
        'Everything depends on the time we have available.',
      ],
      contrast_drills: [
        {
          natural_sentence_en: 'Our final plan depends on the weather.',
          l1_trap_sentence_en: 'Our final plan depends of the weather.',
          focus_span: 'depends on',
          why_natural_es: 'Siempre usamos "on" después de "depend".',
        },
        {
          natural_sentence_en: 'Success often depends on daily consistency.',
          l1_trap_sentence_en: 'Success often depends of daily consistency.',
          focus_span: 'depends on',
          why_natural_es: 'Recuerda el bloque completo "depend on".',
        },
      ],
      variable_cloze_drills: [
        {
          sentence_with_blank: 'The schedule [ ____ ] your availability.',
          expected_answer: 'depends on',
          accepted_variants: ['depends upon'],
          hint_es: 'depende de',
          full_sentence_en: 'The schedule depends on your availability.',
        },
        {
          sentence_with_blank: 'We cannot [ ____ ] luck alone.',
          expected_answer: 'depend on',
          accepted_variants: [],
          hint_es: 'depender de',
          full_sentence_en: 'We cannot depend on luck alone.',
        },
        {
          sentence_with_blank: 'Good results [ ____ ] steady habits.',
          expected_answer: 'depend on',
          accepted_variants: [],
          hint_es: 'dependen de',
          full_sentence_en: 'Good results depend on steady habits.',
        },
      ],
    };
  }

  public async resolveSpeakingBlock(
    spanishIdea: string,
  ): Promise<SpeakingBlockResolutionResponse> {
    return {
      natural_expression: 'put it into practice',
      translation_es: spanishIdea,
      example_sentence_en: 'It is easier to remember new phrases when you put them into practice.',
      example_sentence_es: 'Es más fácil recordar frases nuevas cuando las pones en práctica.',
      usage_tip_es: 'Úsala cuando quieras decir "poner en práctica" en inglés.',
    };
  }
}
