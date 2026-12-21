import { Kysely, sql } from 'kysely';
import { TauriSqliteDialect } from 'kysely-dialect-tauri';
import Database from '@tauri-apps/plugin-sql';
import type { DatabaseSchema } from '../../core/types/database';
import { SqlJsDialect } from './dialects/SqlJsDialect';
import { ensureCleanDatabase } from './migrations';

const activeInitPromises = new WeakMap<Kysely<DatabaseSchema>, Promise<void>>();
let globalTauriInitPromise: Promise<void> | null = null;
let tauriDbSingleton: Kysely<DatabaseSchema> | null = null;

export async function applyPerformancePragmas(db: Kysely<DatabaseSchema>): Promise<void> {
  const pragmas = [
    'PRAGMA foreign_keys = ON',
    'PRAGMA journal_mode = WAL',
    'PRAGMA synchronous = NORMAL',
    'PRAGMA cache_size = -64000',
    'PRAGMA temp_store = MEMORY',
    'PRAGMA busy_timeout = 5000',
  ];

  for (const pragma of pragmas) {
    try {
      await sql.raw(pragma).execute(db);
    } catch {
      // Ignore PRAGMAs unsupported in sql.js
    }
  }
}

export async function initializeDatabase(db: Kysely<DatabaseSchema>): Promise<void> {
  const existing = activeInitPromises.get(db);
  if (existing) return existing;

  const initPromise = (async () => {
    await applyPerformancePragmas(db);
    await ensureCleanDatabase(db);
  })();

  activeInitPromises.set(db, initPromise);
  try {
    await initPromise;
  } catch (err) {
    activeInitPromises.delete(db);
    throw err;
  }
}

export async function createTestDatabase(): Promise<Kysely<DatabaseSchema>> {
  const dialect = new SqlJsDialect();
  const db = new Kysely<DatabaseSchema>({ dialect });
  await initializeDatabase(db);
  return db;
}

export function createTauriDatabase(dbPath = 'sqlite:ela.db'): Kysely<DatabaseSchema> {
  if (!tauriDbSingleton) {
    const dialect = new TauriSqliteDialect({
      database: () => Database.load(dbPath),
      isQuery: (stmt) => /^\s*(SELECT|PRAGMA)/i.test(stmt),
    });
    tauriDbSingleton = new Kysely<DatabaseSchema>({ dialect });
  }
  return tauriDbSingleton;
}

export async function initializeTauriDatabase(db: Kysely<DatabaseSchema>): Promise<void> {
  if (globalTauriInitPromise) return globalTauriInitPromise;
  globalTauriInitPromise = initializeDatabase(db);
  try {
    await globalTauriInitPromise;
  } catch (err) {
    globalTauriInitPromise = null;
    throw err;
  }
}
