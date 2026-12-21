import React, { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import type { Kysely } from 'kysely';
import type { DatabaseSchema } from '@/core/types/database';
import {
  createTauriDatabase,
  createTestDatabase,
  initializeTauriDatabase,
} from '@/infrastructure/db/database';
import { isTauri } from '@/shared/utils/platform';
import {
  CaptureInboxRepository,
  LearnerProfileRepository,
} from '@/infrastructure/db/repositories/ProfileAndInboxRepository';
import {
  CardRepository,
  VocabRepository,
} from '@/infrastructure/db/repositories/VocabAndCardRepository';
import { ErrorCorrectionRepository } from '@/infrastructure/db/repositories/ErrorCorrectionRepository';
import { WritingRepository } from '@/infrastructure/db/repositories/WritingRepository';
import {
  AppSettingsRepository,
  NotificationRepository,
  StreakRepository,
  StudyActivityRepository,
} from '@/infrastructure/db/repositories/ActivityAndSystemRepository';

export interface DatabaseContextValue {
  db: Kysely<DatabaseSchema> | null;
  profileRepo: LearnerProfileRepository | null;
  inboxRepo: CaptureInboxRepository | null;
  vocabRepo: VocabRepository | null;
  cardRepo: CardRepository | null;
  errorRepo: ErrorCorrectionRepository | null;
  writingRepo: WritingRepository | null;
  activityRepo: StudyActivityRepository | null;
  streakRepo: StreakRepository | null;
  notificationRepo: NotificationRepository | null;
  appSettingsRepo: AppSettingsRepository | null;
  isReady: boolean;
  error: Error | null;
  retry: () => void;
}

export const DatabaseContext = createContext<DatabaseContextValue | null>(null);

export function DatabaseProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<Kysely<DatabaseSchema> | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [retryTrigger, setRetryTrigger] = useState(0);

  const retry = useCallback(() => {
    setError(null);
    setIsReady(false);
    setRetryTrigger((p) => p + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        setError(null);
        const database = isTauri()
          ? createTauriDatabase('sqlite:ela.db')
          : await createTestDatabase();

        if (isTauri()) {
          await initializeTauriDatabase(database);
        }
        if (!cancelled) {
          setDb(database);
          setIsReady(true);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err : new Error(String(err)));
        }
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, [retryTrigger]);

  const repos = useMemo(
    () =>
      db
        ? {
            profileRepo: new LearnerProfileRepository(db),
            inboxRepo: new CaptureInboxRepository(db),
            vocabRepo: new VocabRepository(db),
            cardRepo: new CardRepository(db),
            errorRepo: new ErrorCorrectionRepository(db),
            writingRepo: new WritingRepository(db),
            activityRepo: new StudyActivityRepository(db),
            streakRepo: new StreakRepository(db),
            notificationRepo: new NotificationRepository(db),
            appSettingsRepo: new AppSettingsRepository(db),
          }
        : {
            profileRepo: null,
            inboxRepo: null,
            vocabRepo: null,
            cardRepo: null,
            errorRepo: null,
            writingRepo: null,
            activityRepo: null,
            streakRepo: null,
            notificationRepo: null,
            appSettingsRepo: null,
          },
    [db],
  );

  const value = useMemo<DatabaseContextValue>(
    () => ({ db, ...repos, isReady, error, retry }),
    [db, repos, isReady, error, retry],
  );

  return <DatabaseContext.Provider value={value}>{children}</DatabaseContext.Provider>;
}
