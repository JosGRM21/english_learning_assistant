import { Kysely, sql } from 'kysely';
import type { DatabaseSchema } from '../../core/types/database';
import { SQLITE_SCHEMA } from './schema';

export const TARGET_SCHEMA_VERSION = 12;

export async function executeSqlBatch(
  db: Kysely<DatabaseSchema>,
  sqlBatch: string,
): Promise<void> {
  const cleanSql = sqlBatch
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/--.*$/gm, '');

  const statements = cleanSql
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  for (const statement of statements) {
    await sql.raw(statement).execute(db);
  }
}

/**
 * Clean schema initialization without legacy backwards compatibility:
 * if an older DB (user_version < TARGET_SCHEMA_VERSION) exists, drops old tables and creates a clean schema.
 */
export async function ensureCleanDatabase(db: Kysely<DatabaseSchema>): Promise<void> {
  const versionRes = await sql<{ user_version: number }>`PRAGMA user_version`.execute(db);
  const currentVersion = Number(versionRes.rows[0]?.user_version ?? 0);

  if (currentVersion > 0 && currentVersion < TARGET_SCHEMA_VERSION) {
    await sql.raw('PRAGMA foreign_keys = OFF').execute(db);
    const tablesRes = await sql<{ name: string }>`
      SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
    `.execute(db);
    for (const row of tablesRes.rows) {
      await sql.raw(`DROP TABLE IF EXISTS "${row.name}"`).execute(db);
    }
    await sql.raw('PRAGMA foreign_keys = ON').execute(db);
  }

  await executeSqlBatch(db, SQLITE_SCHEMA);
}
