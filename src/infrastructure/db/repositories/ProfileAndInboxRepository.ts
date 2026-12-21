import { Kysely, sql } from 'kysely';
import { generateId } from '@/shared/utils/id';
import type { DatabaseSchema } from '../../../core/types/database';
import type {
  AccentPreference,
  CaptureInboxItem,
  CaptureStatus,
  CefrLevel,
  LearnerProfile,
  LearningFocus,
  SourceOrigin,
} from '../../../core/types/profile';

export class LearnerProfileRepository {
  constructor(private readonly db: Kysely<DatabaseSchema>) {}

  public async getProfile(id = 'user_local'): Promise<LearnerProfile> {
    let row = await this.db
      .selectFrom('learner_profile')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst();

    if (!row) {
      await this.db
        .insertInto('learner_profile')
        .values({ id })
        .execute();
      row = await this.db
        .selectFrom('learner_profile')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirstOrThrow();
    }

    return {
      id: row.id,
      currentCefr: row.current_cefr as CefrLevel,
      targetCefr: row.target_cefr as CefrLevel,
      dailyBudgetMinutes: row.daily_budget_minutes,
      weekendBudgetMinutes: row.weekend_budget_minutes,
      minimumViableMinutes: row.minimum_viable_minutes,
      accentPreference: row.accent_preference as AccentPreference,
      immersionDefinitionsEnabled: Boolean(row.immersion_definitions_enabled),
      learningFocus: row.learning_focus as LearningFocus,
      srsNewCardsCap: row.srs_new_cards_cap,
      srsDailyReviewCap: row.srs_daily_review_cap,
      onboardingCompleted: Boolean(row.onboarding_completed),
      updatedAt: row.updated_at,
    };
  }

  public async updateProfile(
    patch: Partial<Omit<LearnerProfile, 'id' | 'updatedAt'>>,
    id = 'user_local',
  ): Promise<LearnerProfile> {
    await this.getProfile(id);

    await this.db
      .updateTable('learner_profile')
      .set({
        ...(patch.currentCefr !== undefined ? { current_cefr: patch.currentCefr } : {}),
        ...(patch.targetCefr !== undefined ? { target_cefr: patch.targetCefr } : {}),
        ...(patch.dailyBudgetMinutes !== undefined
          ? { daily_budget_minutes: patch.dailyBudgetMinutes }
          : {}),
        ...(patch.weekendBudgetMinutes !== undefined
          ? { weekend_budget_minutes: patch.weekendBudgetMinutes }
          : {}),
        ...(patch.minimumViableMinutes !== undefined
          ? { minimum_viable_minutes: patch.minimumViableMinutes }
          : {}),
        ...(patch.accentPreference !== undefined
          ? { accent_preference: patch.accentPreference }
          : {}),
        ...(patch.immersionDefinitionsEnabled !== undefined
          ? { immersion_definitions_enabled: patch.immersionDefinitionsEnabled ? 1 : 0 }
          : {}),
        ...(patch.learningFocus !== undefined ? { learning_focus: patch.learningFocus } : {}),
        ...(patch.srsNewCardsCap !== undefined ? { srs_new_cards_cap: patch.srsNewCardsCap } : {}),
        ...(patch.srsDailyReviewCap !== undefined
          ? { srs_daily_review_cap: patch.srsDailyReviewCap }
          : {}),
        ...(patch.onboardingCompleted !== undefined
          ? { onboarding_completed: patch.onboardingCompleted ? 1 : 0 }
          : {}),
        updated_at: sql`DATETIME('now')`,
      })
      .where('id', '=', id)
      .execute();

    return this.getProfile(id);
  }
}

export class CaptureInboxRepository {
  constructor(private readonly db: Kysely<DatabaseSchema>) {}

  private mapRow(row: {
    id: string;
    user_id: string;
    raw_expression: string;
    source_sentence: string | null;
    source_origin: string;
    source_label: string | null;
    user_note: string | null;
    status: string;
    linked_vocab_id: string | null;
    created_at: string;
    processed_at: string | null;
  }): CaptureInboxItem {
    return {
      id: row.id,
      userId: row.user_id,
      rawExpression: row.raw_expression,
      sourceSentence: row.source_sentence,
      sourceOrigin: row.source_origin as SourceOrigin,
      sourceLabel: row.source_label,
      userNote: row.user_note,
      status: row.status as CaptureStatus,
      linkedVocabId: row.linked_vocab_id,
      createdAt: row.created_at,
      processedAt: row.processed_at,
    };
  }

  public async addCapture(input: {
    rawExpression: string;
    sourceSentence?: string | null;
    sourceOrigin?: SourceOrigin;
    sourceLabel?: string | null;
    userNote?: string | null;
  }): Promise<CaptureInboxItem> {
    const id = generateId('cap');
    await this.db
      .insertInto('capture_inbox')
      .values({
        id,
        user_id: 'user_local',
        raw_expression: input.rawExpression.trim(),
        source_sentence: input.sourceSentence?.trim() || null,
        source_origin: input.sourceOrigin ?? 'MANUAL',
        source_label: input.sourceLabel?.trim() || null,
        user_note: input.userNote?.trim() || null,
        status: 'PENDING',
      })
      .execute();

    const created = await this.db
      .selectFrom('capture_inbox')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirstOrThrow();

    return this.mapRow(created);
  }

  public async listPending(userId = 'user_local'): Promise<CaptureInboxItem[]> {
    const rows = await this.db
      .selectFrom('capture_inbox')
      .selectAll()
      .where('user_id', '=', userId)
      .where('status', '=', 'PENDING')
      .orderBy('created_at', 'desc')
      .execute();
    return rows.map((r) => this.mapRow(r));
  }

  public async countPending(userId = 'user_local'): Promise<number> {
    const res = await this.db
      .selectFrom('capture_inbox')
      .select(sql<number>`COUNT(*)`.as('cnt'))
      .where('user_id', '=', userId)
      .where('status', '=', 'PENDING')
      .executeTakeFirst();
    return Number(res?.cnt ?? 0);
  }

  public async markProcessed(id: string, linkedVocabId: string): Promise<void> {
    await this.db
      .updateTable('capture_inbox')
      .set({
        status: 'PROCESSED',
        linked_vocab_id: linkedVocabId,
        processed_at: new Date().toISOString(),
      })
      .where('id', '=', id)
      .execute();
  }

  public async discard(id: string): Promise<void> {
    await this.db
      .updateTable('capture_inbox')
      .set({
        status: 'DISCARDED',
        processed_at: new Date().toISOString(),
      })
      .where('id', '=', id)
      .execute();
  }
}
