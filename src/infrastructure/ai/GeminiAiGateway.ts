import { GoogleGenAI } from '@google/genai';
import { toJSONSchema } from 'zod';
import type { CefrLevel } from '../../core/types/profile';
import type { QuotaMatrixOrchestrator } from '../../core/ai/QuotaMatrixOrchestrator';
import type {
  ErrorPatternSeed,
  IAiGateway,
  WritingEvalContext,
  WritingHintsContext,
} from './IAiGateway';
import {
  ErrorPatternPackSchema,
  InboxBatchEnrichmentSchema,
  SpeakingBlockResolutionSchema,
  VocabEnrichmentSchema,
  WritingEvaluationSchema,
  WritingPhase1HintsSchema,
  type ErrorPatternPackResponse,
  type InboxBatchEnrichmentResponse,
  type SpeakingBlockResolutionResponse,
  type VocabEnrichmentResponse,
  type WritingEvaluationResponse,
  type WritingPhase1HintsResponse,
} from './schemas';

const VocabJsonSchema = toJSONSchema(VocabEnrichmentSchema);
const InboxBatchJsonSchema = toJSONSchema(InboxBatchEnrichmentSchema);
const Phase1HintsJsonSchema = toJSONSchema(WritingPhase1HintsSchema);
const WritingEvalJsonSchema = toJSONSchema(WritingEvaluationSchema);
const ErrorPackJsonSchema = toJSONSchema(ErrorPatternPackSchema);
const SpeakingBlockJsonSchema = toJSONSchema(SpeakingBlockResolutionSchema);

export class GeminiAiGateway implements IAiGateway {
  constructor(private readonly orchestrator: QuotaMatrixOrchestrator) {}

  private async runStructuredCall<T>(
    actionName: string,
    systemInstruction: string,
    userPrompt: string,
    responseSchema: unknown,
    validator: (raw: unknown) => T,
    maxRetries = 3,
  ): Promise<T> {
    let attempts = 0;
    let lastError: Error | null = null;

    while (attempts < maxRetries) {
      attempts += 1;
      const modelId = this.orchestrator.getDefaultModel();
      const route = this.orchestrator.resolveRoute(modelId);
      const keyLabel =
        this.orchestrator.getApiKeys().find((k) => k.id === route.apiKeyId)?.label ?? 'Gemini Key';

      try {
        const ai = new GoogleGenAI({ apiKey: route.secretKey });
        const reasoningLevel = this.orchestrator.getModelReasoningLevel(route.modelId);
        const response = await ai.models.generateContent({
          model: route.modelId,
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: responseSchema as never,
            temperature: 0.2,
            ...(reasoningLevel
              ? { thinkingConfig: { thinkingLevel: reasoningLevel } as never }
              : {}),
          },
        });

        const rawText = response.text?.trim() ?? '{}';
        const parsed = JSON.parse(rawText);
        const validated = validator(parsed);

        this.orchestrator.recordSuccess(route.apiKeyId, route.modelId);
        this.orchestrator.logRequest({
          timestamp: new Date().toISOString(),
          apiKeyId: route.apiKeyId,
          apiKeyLabel: keyLabel,
          modelId: route.modelId,
          action: actionName,
          status: 'SUCCESS',
        });
        return validated;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        lastError = err instanceof Error ? err : new Error(msg);

        if (msg.includes('429') || msg.toLowerCase().includes('quota')) {
          this.orchestrator.recordHttp429(route.apiKeyId, route.modelId, msg);
          this.orchestrator.logRequest({
            timestamp: new Date().toISOString(),
            apiKeyId: route.apiKeyId,
            apiKeyLabel: keyLabel,
            modelId: route.modelId,
            action: actionName,
            status: 'RATE_LIMITED',
            errorDetails: msg,
          });
          continue;
        }

        if (msg.includes('503') || msg.toLowerCase().includes('unavailable')) {
          this.orchestrator.logRequest({
            timestamp: new Date().toISOString(),
            apiKeyId: route.apiKeyId,
            apiKeyLabel: keyLabel,
            modelId: route.modelId,
            action: actionName,
            status: 'ERROR',
            errorDetails: msg,
          });
          throw new Error(
            `El modelo "${route.modelId}" está temporalmente saturado (503). No se cambió tu modelo automáticamente; puedes elegir otro manualmente en Configuración.`,
          );
        }

        this.orchestrator.logRequest({
          timestamp: new Date().toISOString(),
          apiKeyId: route.apiKeyId,
          apiKeyLabel: keyLabel,
          modelId: route.modelId,
          action: actionName,
          status: 'ERROR',
          errorDetails: msg,
        });
        throw lastError;
      }
    }

    throw lastError ?? new Error('No se pudo completar la petición con el modelo seleccionado.');
  }

  public async lookupVocabWord(
    word: string,
    sourceSentence?: string,
  ): Promise<VocabEnrichmentResponse> {
    const sys = `Eres un tutor de inglés preciso para hispanohablantes.
Reglas estrictas:
- Devuelve EXCLUSIVAMENTE UNA sola acepción: la que corresponde exactamente a la oración fuente (o el uso más común si no hay oración).
- Prohibido listar acepciones extra o arrays de phrasal verbs anidados.
- Solo rellena irregular_forms si el verbo es irregular (3 formas: base, past, participle). Para verbos regulares deja is_irregular_verb=false e irregular_forms=null.
- Solo rellena practical_note_es si hay una trampa real para hispanohablantes (falso amigo, preposición fija, incontable o pronombre separable). Si no hay trampa, null.
- Si se entrega sourceSentence, úsala en primary_example.sentence_en y crea 1 oración natural nueva distinta en extra_example.`;

    const user = sourceSentence
      ? `Expresión: "${word}"\nOración donde apareció: "${sourceSentence}"`
      : `Expresión: "${word}"`;

    return this.runStructuredCall(
      'lookupVocabWord',
      sys,
      user,
      VocabJsonSchema,
      (raw) => VocabEnrichmentSchema.parse(raw),
    );
  }

  public async enrichInboxBatch(
    items: Array<{ inboxId: string; rawExpression: string; sourceSentence?: string | null }>,
  ): Promise<InboxBatchEnrichmentResponse> {
    const sys = `Enriquece cada expresión capturada devolviendo exactamente 1 sola acepción por su contexto real. Respeta el inbox_id exacto de cada ítem.`;
    const user = JSON.stringify(items);
    return this.runStructuredCall(
      'enrichInboxBatch',
      sys,
      user,
      InboxBatchJsonSchema,
      (raw) => InboxBatchEnrichmentSchema.parse(raw),
    );
  }

  public async evaluateWritingPhase1(
    text: string,
    targetCefr: CefrLevel,
    context?: WritingHintsContext,
  ): Promise<WritingPhase1HintsResponse> {
    const isFormal = context?.styleMode === 'FORMAL';
    const criteria = isFormal
      ? 'Evalúa con criterio de redacción formal/profesional (claridad, gramática, tono profesional, cohesión y puntuación).'
      : 'Evalúa con criterio de inglés vivo (hablado y escrito cotidiano), NO como editor académico. Enfócate únicamente en errores que afecten la comprensión, calcos del español, gramática viva y frases antinaturales. NO des pistas sobre comas estilísticas, punto y coma, mayúsculas menores, repeticiones naturales del habla ni conectores formales de ensayo.';

    const sys = `Eres un tutor cercano de inglés para hispanohablantes (nivel objetivo ${targetCefr}).
${criteria}
Entrega pistas claras y breves en español SIN revelar la respuesta exacta ni usar jerga académica.
Respeta categoryHintDepth del contexto: "SUBTLE" = pregunta abierta suave; "DIRECT" = pista más concreta sin decir la palabra exacta.
Copia highlighted_fragment de forma LITERAL tal como aparece en el texto del alumno.
Máximo 4 pistas ordenadas por impacto comunicativo.`;

    const user = `Texto del alumno:\n"""\n${text}\n"""\nContexto: ${JSON.stringify(context ?? {})}`;
    return this.runStructuredCall(
      'evaluateWritingPhase1',
      sys,
      user,
      Phase1HintsJsonSchema,
      (raw) => WritingPhase1HintsSchema.parse(raw),
    );
  }

  public async evaluateWritingFinal(
    draft1: string,
    draft2: string,
    targetCefr: CefrLevel,
    context?: WritingEvalContext,
  ): Promise<WritingEvaluationResponse> {
    const isFormal = context?.styleMode === 'FORMAL';
    const criteria = isFormal
      ? 'En modo FORMAL puedes señalar errores de registro profesional, cohesión escrita y puntuación.'
      : 'En modo COMUNICACIÓN NATURAL evalúa inglés cotidiano hablado y escrito, NO como editor de ensayos. EXCLUYE de corrections: puntuación estilística no ambigua, mayúsculas menores, repeticiones propias del habla y conectores formales de ensayo. Incluye solo errores que afecten claridad, calcos del español y gramática viva.';

    const sys = `Evalúa la versión final de escritura (nivel objetivo ${targetCefr}) en español natural y cercano.
Reglas:
- ${criteria}
- NO estimes ni devuelvas nivel CEFR ni notas numéricas.
- clean_structural_version: corrección mínima respetando las palabras del alumno.
- native_natural_version: versión fluida como la diría un hablante nativo.
- natural_contrasts: hasta 3 frases que aunque se entiendan suenan más naturales de otra forma (como alternativa, no como error).
- qualitative_notes: 4 observaciones breves y claras en español (clarity_es, variety_es, flow_es, naturalness_es).
- next_focus_es: 1 solo hábito o foco concreto para el próximo texto.
- corrections: usa pattern_key canónico en MAYÚSCULAS_CON_GUIONES (ej. PREP_DEPEND_ON, SUBJ_IMPERSONAL_IT) y marca is_l1_spanish_transfer=true si viene de calco del español. Excluye erratas menores de teclado.
- probation_checks: revisa silenciosamente cada patrón en probationPatterns y reporta CLEAN_USAGE, RELAPSE o NOT_OBSERVED.
- resolved_hint_ids: devuelve los id exactos de context.previousHints que el alumno corrigió genuinamente en draft2 (array vacío si no hubo previousHints).`;

    const user = JSON.stringify({
      draft1,
      draft2,
      context: context ?? {},
    });

    return this.runStructuredCall(
      'evaluateWritingFinal',
      sys,
      user,
      WritingEvalJsonSchema,
      (raw) => WritingEvaluationSchema.parse(raw),
    );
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
    const sys = `Genera un paquete compacto de práctica offline para erradicar un error recurrente en inglés de un hispanohablante.
Reglas:
- contrastive_rule_es: 1-2 líneas claras en español cotidiano, sin jerga lingüística.
- anchor_examples: exactamente 2 oraciones naturales cortas.
- contrast_drills: 2 a 3 pares nuevos (natural_sentence_en vs l1_trap_sentence_en), distintos a la oración original del alumno.
- variable_cloze_drills: 2 a 4 oraciones nuevas con hueco [ ____ ], respuesta esperada exacta y pista breve en español.`;

    const user = JSON.stringify(seed);
    return this.runStructuredCall(
      'generateErrorPatternPack',
      sys,
      user,
      ErrorPackJsonSchema,
      (raw) => ErrorPatternPackSchema.parse(raw),
    );
  }

  public async resolveSpeakingBlock(
    spanishIdea: string,
    context?: string,
  ): Promise<SpeakingBlockResolutionResponse> {
    const sys = `El usuario intentó decir una idea hablando en inglés y se trabó. Dale la expresión más natural y útil en inglés junto con un ejemplo corto en contexto.`;
    const user = `Idea en español: "${spanishIdea}"\nContexto: "${context ?? 'Conversación cotidiana'}"`;
    return this.runStructuredCall(
      'resolveSpeakingBlock',
      sys,
      user,
      SpeakingBlockJsonSchema,
      (raw) => SpeakingBlockResolutionSchema.parse(raw),
    );
  }
}
