import { Kysely } from 'kysely';
import { generateId } from '@/shared/utils/id';
import type { DatabaseSchema } from '../../../core/types/database';
import type {
  WritingCorrectionCandidate,
  WritingDraftRevision,
  WritingEvaluation,
  WritingHintItem,
  WritingNaturalContrast,
  WritingProbationCheck,
  WritingQualitativeNotes,
  WritingStyleMode,
  WritingSubmission,
  WritingSubmissionMode,
  WritingSubmissionStatus,
  WritingTopicFormat,
} from '../../../core/types/writing';
import type { CefrLevel } from '../../../core/types/profile';
import { safeJsonParse } from '@/shared/utils/json';

export class WritingRepository {
  constructor(private readonly db: Kysely<DatabaseSchema>) {}

  public async createSubmission(input: {
    submissionMode: WritingSubmissionMode;
    styleMode: WritingStyleMode;
    topicFormat: WritingTopicFormat;
    promptTitle?: string | null;
    userText: string;
    targetCefr: CefrLevel;
    status?: WritingSubmissionStatus;
    durationSeconds?: number | null;
  }): Promise<WritingSubmission> {
    const id = generateId('wsub');
    const wordCount = input.userText.trim().split(/\s+/).filter(Boolean).length;

    await this.db
      .insertInto('writing_submissions')
      .values({
        id,
        user_id: 'user_local',
        submission_mode: input.submissionMode,
        style_mode: input.styleMode,
        topic_format: input.topicFormat,
        prompt_title: input.promptTitle ?? null,
        user_text: input.userText,
        word_count: wordCount,
        target_cefr: input.targetCefr,
        status: input.status ?? 'DRAFT',
        duration_seconds: input.durationSeconds ?? null,
      })
      .execute();

    const row = await this.db
      .selectFrom('writing_submissions')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirstOrThrow();

    return {
      id: row.id,
      userId: row.user_id,
      submissionMode: row.submission_mode as WritingSubmissionMode,
      styleMode: row.style_mode as WritingStyleMode,
      topicFormat: row.topic_format as WritingTopicFormat,
      promptTitle: row.prompt_title,
      userText: row.user_text,
      wordCount: row.word_count,
      targetCefr: row.target_cefr as CefrLevel,
      status: row.status as WritingSubmissionStatus,
      durationSeconds: row.duration_seconds,
      submittedAt: row.submitted_at,
    };
  }

  public async saveDraftRevision(input: {
    submissionId: string;
    revisionNumber: number;
    draftText: string;
    hints: WritingHintItem[];
    resolvedHintsCount: number;
  }): Promise<WritingDraftRevision> {
    const id = generateId('wrev');
    await this.db
      .insertInto('writing_draft_revisions')
      .values({
        id,
        submission_id: input.submissionId,
        revision_number: input.revisionNumber,
        draft_text: input.draftText,
        ai_hints_json: JSON.stringify(input.hints),
        resolved_hints_count: input.resolvedHintsCount,
      })
      .execute();

    const row = await this.db
      .selectFrom('writing_draft_revisions')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirstOrThrow();

    return {
      id: row.id,
      submissionId: row.submission_id,
      revisionNumber: row.revision_number,
      draftText: row.draft_text,
      hints: safeJsonParse<WritingHintItem[]>(row.ai_hints_json, []),
      resolvedHintsCount: row.resolved_hints_count,
      createdAt: row.created_at,
    };
  }

  public async saveEvaluation(
    evaluation: Omit<WritingEvaluation, 'id' | 'evaluatedAt'>,
    durationSeconds?: number | null,
  ): Promise<WritingEvaluation> {
    const id = generateId('weval');

    await this.db.transaction().execute(async (trx) => {
      await trx
        .insertInto('writing_evaluations')
        .values({
          id,
          submission_id: evaluation.submissionId,
          model_used: evaluation.modelUsed,
          clean_structural_version: evaluation.cleanStructuralVersion,
          native_natural_version: evaluation.nativeNaturalVersion,
          natural_contrasts_json: JSON.stringify(evaluation.naturalContrasts),
          qualitative_notes_json: JSON.stringify(evaluation.qualitativeNotes),
          next_focus_es: evaluation.nextFocusEs,
          overall_feedback_es: evaluation.overallFeedbackEs,
          achievements_es_json: JSON.stringify(evaluation.achievementsEs),
          corrections_json: JSON.stringify(evaluation.corrections),
          probation_checks_json: JSON.stringify(evaluation.probationChecks),
          resolved_hint_ids_json: JSON.stringify(evaluation.resolvedHintIds),
          lexical_variety_score: evaluation.lexicalVarietyScore,
          self_repair_rate: evaluation.selfRepairRate,
          errors_per_100_words: evaluation.errorsPer100Words,
        })
        .execute();

      await trx
        .updateTable('writing_submissions')
        .set({
          status: 'EVALUATED',
          ...(durationSeconds !== undefined ? { duration_seconds: durationSeconds } : {}),
        })
        .where('id', '=', evaluation.submissionId)
        .execute();
    });

    const row = await this.db
      .selectFrom('writing_evaluations')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirstOrThrow();

    return this.mapEvaluation(row);
  }

  private mapEvaluation(row: {
    id: string;
    submission_id: string;
    model_used: string;
    clean_structural_version: string;
    native_natural_version: string;
    natural_contrasts_json: string;
    qualitative_notes_json: string;
    next_focus_es: string;
    overall_feedback_es: string;
    achievements_es_json: string;
    corrections_json: string;
    probation_checks_json: string;
    resolved_hint_ids_json: string;
    lexical_variety_score: number;
    self_repair_rate: number | null;
    errors_per_100_words: number;
    evaluated_at: string;
  }): WritingEvaluation {
    const emptyNotes: WritingQualitativeNotes = {
      clarityEs: '',
      varietyEs: '',
      flowEs: '',
      naturalnessEs: '',
    };
    return {
      id: row.id,
      submissionId: row.submission_id,
      modelUsed: row.model_used,
      cleanStructuralVersion: row.clean_structural_version,
      nativeNaturalVersion: row.native_natural_version,
      naturalContrasts: safeJsonParse<WritingNaturalContrast[]>(row.natural_contrasts_json, []),
      qualitativeNotes: safeJsonParse<WritingQualitativeNotes>(
        row.qualitative_notes_json,
        emptyNotes,
      ),
      nextFocusEs: row.next_focus_es,
      overallFeedbackEs: row.overall_feedback_es,
      achievementsEs: safeJsonParse<string[]>(row.achievements_es_json, []),
      corrections: safeJsonParse<WritingCorrectionCandidate[]>(row.corrections_json, []),
      probationChecks: safeJsonParse<WritingProbationCheck[]>(row.probation_checks_json, []),
      resolvedHintIds: safeJsonParse<string[]>(row.resolved_hint_ids_json, []),
      lexicalVarietyScore: row.lexical_variety_score,
      selfRepairRate: row.self_repair_rate,
      errorsPer100Words: row.errors_per_100_words,
      evaluatedAt: row.evaluated_at,
    };
  }

  public async listHistory(limit = 20): Promise<
    Array<{
      submission: WritingSubmission;
      evaluation: WritingEvaluation | null;
    }>
  > {
    const submissions = await this.db
      .selectFrom('writing_submissions')
      .selectAll()
      .where('status', '=', 'EVALUATED')
      .orderBy('submitted_at', 'desc')
      .limit(limit)
      .execute();

    const evals = await this.db.selectFrom('writing_evaluations').selectAll().execute();
    const evalMap = new Map(evals.map((e) => [e.submission_id, this.mapEvaluation(e)]));

    return submissions.map((row) => ({
      submission: {
        id: row.id,
        userId: row.user_id,
        submissionMode: row.submission_mode as WritingSubmissionMode,
        styleMode: row.style_mode as WritingStyleMode,
        topicFormat: row.topic_format as WritingTopicFormat,
        promptTitle: row.prompt_title,
        userText: row.user_text,
        wordCount: row.word_count,
        targetCefr: row.target_cefr as CefrLevel,
        status: row.status as WritingSubmissionStatus,
        durationSeconds: row.duration_seconds,
        submittedAt: row.submitted_at,
      },
      evaluation: evalMap.get(row.id) ?? null,
    }));
  }
}
