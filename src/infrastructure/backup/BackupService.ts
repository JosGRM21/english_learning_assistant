import { Kysely, sql } from 'kysely';
import { z } from 'zod';
import type { DatabaseSchema } from '../../core/types/database';

const TableRowsSchema = z.array(z.record(z.string(), z.any()));

export const BackupSchema = z.object({
  version: z.literal('3.0.0'),
  exportedAt: z.string(),
  tables: z.object({
    learner_profile: TableRowsSchema,
    capture_inbox: TableRowsSchema,
    vocab_items: TableRowsSchema,
    vocab_context_examples: TableRowsSchema,
    srs_cards: TableRowsSchema,
    review_logs: TableRowsSchema,
    error_patterns: TableRowsSchema,
    error_evidences: TableRowsSchema,
    error_pattern_packs: TableRowsSchema,
    error_drill_logs: TableRowsSchema,
    writing_submissions: TableRowsSchema,
    writing_draft_revisions: TableRowsSchema,
    writing_evaluations: TableRowsSchema,
    study_activity_logs: TableRowsSchema,
    user_streaks: TableRowsSchema,
    notification_settings: TableRowsSchema,
    app_settings: TableRowsSchema,
    study_plan_daily_logs: TableRowsSchema,
  }),
});

export type BackupPayload = z.infer<typeof BackupSchema>;

const TABLE_NAMES = [
  'learner_profile',
  'capture_inbox',
  'vocab_items',
  'vocab_context_examples',
  'srs_cards',
  'review_logs',
  'error_patterns',
  'error_evidences',
  'error_pattern_packs',
  'error_drill_logs',
  'writing_submissions',
  'writing_draft_revisions',
  'writing_evaluations',
  'study_activity_logs',
  'user_streaks',
  'notification_settings',
  'app_settings',
  'study_plan_daily_logs',
] as const;

export class BackupManager {
  public async exportDatabase(db: Kysely<DatabaseSchema>): Promise<BackupPayload> {
    const tables = {} as Record<(typeof TABLE_NAMES)[number], Record<string, unknown>[]>;

    for (const table of TABLE_NAMES) {
      const res = await sql<Record<string, unknown>>`SELECT * FROM ${sql.table(table)}`.execute(db);
      tables[table] = res.rows;
    }

    return BackupSchema.parse({
      version: '3.0.0',
      exportedAt: new Date().toISOString(),
      tables,
    });
  }

  public serialize(backup: BackupPayload): string {
    return JSON.stringify(backup, null, 2);
  }

  public parse(rawJson: string): BackupPayload {
    return BackupSchema.parse(JSON.parse(rawJson));
  }
}

export class RestoreService {
  public async restoreDatabase(
    db: Kysely<DatabaseSchema>,
    backup: BackupPayload,
  ): Promise<void> {
    const validated = BackupSchema.parse(backup);

    await db.transaction().execute(async (trx) => {
      for (const table of [...TABLE_NAMES].reverse()) {
        await trx.deleteFrom(table).execute();
      }

      for (const table of TABLE_NAMES) {
        const rows = validated.tables[table];
        for (const row of rows) {
          await trx.insertInto(table).values(row as never).execute();
        }
      }
    });
  }
}
