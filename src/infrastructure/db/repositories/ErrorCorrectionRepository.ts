import { Kysely, sql } from 'kysely';
import { generateId } from '@/shared/utils/id';
import type { DatabaseSchema } from '../../../core/types/database';
import type {
  ContrastDrillItem,
  ErrorCategoryCode,
  ErrorDrillLog,
  ErrorDrillType,
  ErrorEvidence,
  ErrorPattern,
  ErrorPatternPack,
  ErrorSeverity,
  ErrorSourceType,
  ErrorStage,
  ErrorStatus,
  VariableClozeDrillItem,
} from '../../../core/types/error-correction';
import { ErrorMasteryModel } from '../../../core/error-correction/ErrorMasteryModel';
import { safeJsonParse } from '@/shared/utils/json';

export class ErrorCorrectionRepository {
  private readonly masteryModel = new ErrorMasteryModel();

  constructor(private readonly db: Kysely<DatabaseSchema>) {}

  private mapPattern(row: {
    id: string;
    user_id: string;
    pattern_key: string;
    category_code: string;
    title_es: string;
    is_l1_spanish_transfer: number;
    severity: string;
    stage: number;
    status: string;
    practice_step: number;
    relapse_count: number;
    spontaneous_clean_uses: number;
    last_practiced_at: string | null;
    scheduled_for: string;
    created_at: string;
    updated_at: string;
  }): ErrorPattern {
    return {
      id: row.id,
      userId: row.user_id,
      patternKey: row.pattern_key,
      categoryCode: row.category_code as ErrorCategoryCode,
      titleEs: row.title_es,
      isL1SpanishTransfer: Boolean(row.is_l1_spanish_transfer),
      severity: row.severity as ErrorSeverity,
      stage: row.stage as ErrorStage,
      status: row.status as ErrorStatus,
      practiceStep: row.practice_step,
      relapseCount: row.relapse_count,
      spontaneousCleanUses: row.spontaneous_clean_uses,
      lastPracticedAt: row.last_practiced_at,
      scheduledFor: row.scheduled_for,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  public async listPatterns(userId = 'user_local'): Promise<ErrorPattern[]> {
    const rows = await this.db
      .selectFrom('error_patterns')
      .selectAll()
      .where('user_id', '=', userId)
      .orderBy('relapse_count', 'desc')
      .execute();
    return rows.map((r) => this.mapPattern(r));
  }

  public async findByPatternKey(
    patternKey: string,
    userId = 'user_local',
  ): Promise<ErrorPattern | null> {
    const row = await this.db
      .selectFrom('error_patterns')
      .selectAll()
      .where('user_id', '=', userId)
      .where('pattern_key', '=', patternKey)
      .executeTakeFirst();
    return row ? this.mapPattern(row) : null;
  }

  public async listPacks(): Promise<Map<string, ErrorPatternPack>> {
    const rows = await this.db.selectFrom('error_pattern_packs').selectAll().execute();
    const map = new Map<string, ErrorPatternPack>();
    for (const r of rows) {
      map.set(r.pattern_id, {
        patternId: r.pattern_id,
        contrastiveRuleEs: r.contrastive_rule_es,
        anchorExamples: safeJsonParse<string[]>(r.anchor_examples_json, []),
        contrastDrills: safeJsonParse<ContrastDrillItem[]>(r.contrast_drills_json, []),
        variableClozeDrills: safeJsonParse<VariableClozeDrillItem[]>(
          r.variable_cloze_drills_json,
          [],
        ),
        modelUsed: r.model_used,
        generatedAt: r.generated_at,
      });
    }
    return map;
  }

  public async listEvidencesForPattern(patternId: string): Promise<ErrorEvidence[]> {
    const rows = await this.db
      .selectFrom('error_evidences')
      .selectAll()
      .where('pattern_id', '=', patternId)
      .orderBy('occurred_at', 'desc')
      .execute();
    return rows.map((r) => ({
      id: r.id,
      patternId: r.pattern_id,
      sourceType: r.source_type as ErrorSourceType,
      sourceSubmissionId: r.source_submission_id,
      originalSentenceEn: r.original_sentence_en,
      correctedSentenceEn: r.corrected_sentence_en,
      explanationEs: r.explanation_es,
      occurredAt: r.occurred_at,
    }));
  }

  public async listSavedPatternKeysForSubmission(submissionId: string): Promise<string[]> {
    const rows = await this.db
      .selectFrom('error_evidences')
      .innerJoin('error_patterns', 'error_patterns.id', 'error_evidences.pattern_id')
      .select('error_patterns.pattern_key')
      .where('error_evidences.source_submission_id', '=', submissionId)
      .execute();
    return Array.from(new Set(rows.map((r) => r.pattern_key)));
  }

  public async getLatestExampleMap(): Promise<Record<string, string>> {
    const rows = await this.db
      .selectFrom('error_evidences')
      .select(['pattern_id', 'corrected_sentence_en'])
      .orderBy('occurred_at', 'desc')
      .execute();
    const out: Record<string, string> = {};
    for (const r of rows) {
      if (!out[r.pattern_id]) out[r.pattern_id] = r.corrected_sentence_en;
    }
    return out;
  }

  public async listDrillLogs(limit = 200): Promise<ErrorDrillLog[]> {
    const rows = await this.db
      .selectFrom('error_drill_logs')
      .selectAll()
      .orderBy('practiced_at', 'desc')
      .limit(limit)
      .execute();
    return rows.map((r) => ({
      id: r.id,
      patternId: r.pattern_id,
      stageAtAttempt: r.stage_at_attempt as ErrorStage,
      drillType: r.drill_type as ErrorDrillType,
      isCorrect: Boolean(r.is_correct),
      wasMinorTypo: Boolean(r.was_minor_typo),
      elapsedMs: r.elapsed_ms,
      practicedAt: r.practiced_at,
    }));
  }

  /**
   * 0-AI deduplication: if pattern_key exists, adds evidence & reactivates practice without creating a duplicate.
   */
  public async upsertPatternFromEvidence(input: {
    patternKey: string;
    categoryCode: ErrorCategoryCode;
    titleEs: string;
    isL1SpanishTransfer: boolean;
    severity: ErrorSeverity;
    sourceType: ErrorSourceType;
    sourceSubmissionId?: string | null;
    originalSentenceEn: string;
    correctedSentenceEn: string;
    explanationEs?: string | null;
  }): Promise<{ pattern: ErrorPattern; isNewPattern: boolean }> {
    const existing = await this.findByPatternKey(input.patternKey);
    const evidenceId = generateId('ev');

    if (existing) {
      const updated = this.masteryModel.recordSpontaneousRelapse(existing);
      await this.db.transaction().execute(async (trx) => {
        await trx
          .updateTable('error_patterns')
          .set({
            stage: updated.stage,
            status: updated.status,
            practice_step: updated.practiceStep,
            relapse_count: updated.relapseCount,
            spontaneous_clean_uses: updated.spontaneousCleanUses,
            scheduled_for: updated.scheduledFor,
            updated_at: updated.updatedAt,
          })
          .where('id', '=', existing.id)
          .execute();

        await trx
          .insertInto('error_evidences')
          .values({
            id: evidenceId,
            pattern_id: existing.id,
            source_type: input.sourceType,
            source_submission_id: input.sourceSubmissionId ?? null,
            original_sentence_en: input.originalSentenceEn,
            corrected_sentence_en: input.correctedSentenceEn,
            explanation_es: input.explanationEs ?? null,
          })
          .execute();
      });
      return { pattern: updated, isNewPattern: false };
    }

    const patternId = generateId('epat');

    await this.db.transaction().execute(async (trx) => {
      await trx
        .insertInto('error_patterns')
        .values({
          id: patternId,
          user_id: 'user_local',
          pattern_key: input.patternKey,
          category_code: input.categoryCode,
          title_es: input.titleEs,
          is_l1_spanish_transfer: input.isL1SpanishTransfer ? 1 : 0,
          severity: input.severity,
          stage: 1,
          status: 'ACTIVE',
          practice_step: 0,
          relapse_count: 0,
          spontaneous_clean_uses: 0,
        })
        .execute();

      await trx
        .insertInto('error_evidences')
        .values({
          id: evidenceId,
          pattern_id: patternId,
          source_type: input.sourceType,
          source_submission_id: input.sourceSubmissionId ?? null,
          original_sentence_en: input.originalSentenceEn,
          corrected_sentence_en: input.correctedSentenceEn,
          explanation_es: input.explanationEs ?? null,
        })
        .execute();
    });

    const created = await this.findByPatternKey(input.patternKey);
    return { pattern: created!, isNewPattern: true };
  }

  public async savePatternPack(pack: ErrorPatternPack): Promise<void> {
    await this.db
      .insertInto('error_pattern_packs')
      .values({
        pattern_id: pack.patternId,
        contrastive_rule_es: pack.contrastiveRuleEs,
        anchor_examples_json: JSON.stringify(pack.anchorExamples),
        contrast_drills_json: JSON.stringify(pack.contrastDrills),
        variable_cloze_drills_json: JSON.stringify(pack.variableClozeDrills),
        model_used: pack.modelUsed,
        generated_at: pack.generatedAt,
      })
      .onConflict((oc) =>
        oc.column('pattern_id').doUpdateSet({
          contrastive_rule_es: pack.contrastiveRuleEs,
          anchor_examples_json: JSON.stringify(pack.anchorExamples),
          contrast_drills_json: JSON.stringify(pack.contrastDrills),
          variable_cloze_drills_json: JSON.stringify(pack.variableClozeDrills),
          model_used: pack.modelUsed,
          generated_at: pack.generatedAt,
        }),
      )
      .execute();
  }

  public async saveDrillProgress(
    updatedPattern: ErrorPattern,
    log: Omit<ErrorDrillLog, 'id' | 'practicedAt'>,
  ): Promise<void> {
    const logId = generateId('edrill');
    await this.db.transaction().execute(async (trx) => {
      await trx
        .updateTable('error_patterns')
        .set({
          stage: updatedPattern.stage,
          status: updatedPattern.status,
          practice_step: updatedPattern.practiceStep,
          relapse_count: updatedPattern.relapseCount,
          spontaneous_clean_uses: updatedPattern.spontaneousCleanUses,
          last_practiced_at: updatedPattern.lastPracticedAt,
          scheduled_for: updatedPattern.scheduledFor,
          updated_at: sql`DATETIME('now')`,
        })
        .where('id', '=', updatedPattern.id)
        .execute();

      await trx
        .insertInto('error_drill_logs')
        .values({
          id: logId,
          pattern_id: log.patternId,
          stage_at_attempt: log.stageAtAttempt,
          drill_type: log.drillType,
          is_correct: log.isCorrect ? 1 : 0,
          was_minor_typo: log.wasMinorTypo ? 1 : 0,
          elapsed_ms: log.elapsedMs,
        })
        .execute();
    });
  }

  public async updatePatternStatus(patternId: string, status: ErrorStatus): Promise<void> {
    await this.db
      .updateTable('error_patterns')
      .set({ status, updated_at: sql`DATETIME('now')` })
      .where('id', '=', patternId)
      .execute();
  }
}
