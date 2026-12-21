import { Kysely, sql } from 'kysely';
import type { DatabaseSchema } from '../../../core/types/database';
import type { ActivityModule, StudyActivityLog } from '../../../core/types/study-plan';
import type {
  NotificationLog,
  NotificationSettings,
  NotificationType,
  UserStreak,
} from '../../../core/types/habits';
import { HabitsManager } from '../../../core/habits/HabitsManager';
import { generateId } from '@/shared/utils/id';

export class StudyActivityRepository {
  constructor(private readonly db: Kysely<DatabaseSchema>) {}

  public async logActivity(input: {
    activityDate: string;
    planTaskId?: string | null;
    module: ActivityModule;
    durationMinutes: number;
    isMinimumViableDay?: boolean;
  }): Promise<StudyActivityLog> {
    const id = generateId('act');
    const mins = Math.max(1, Math.round(input.durationMinutes));

    await this.db
      .insertInto('study_activity_logs')
      .values({
        id,
        user_id: 'user_local',
        activity_date: input.activityDate,
        plan_task_id: input.planTaskId ?? null,
        module: input.module,
        duration_minutes: mins,
        is_minimum_viable_day: input.isMinimumViableDay ? 1 : 0,
      })
      .execute();

    const streakRepo = new StreakRepository(this.db);
    const currentStreak = await streakRepo.getStreak();
    const updatedStreak = HabitsManager.recordActivity(currentStreak);
    await streakRepo.saveStreak(updatedStreak);

    const row = await this.db
      .selectFrom('study_activity_logs')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirstOrThrow();

    return {
      id: row.id,
      userId: row.user_id,
      activityDate: row.activity_date,
      planTaskId: row.plan_task_id,
      module: row.module as ActivityModule,
      durationMinutes: row.duration_minutes,
      isMinimumViableDay: Boolean(row.is_minimum_viable_day),
      createdAt: row.created_at,
    };
  }

  public async listLogs(limit = 300): Promise<StudyActivityLog[]> {
    const rows = await this.db
      .selectFrom('study_activity_logs')
      .selectAll()
      .orderBy('created_at', 'desc')
      .limit(limit)
      .execute();

    return rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      activityDate: row.activity_date,
      planTaskId: row.plan_task_id,
      module: row.module as ActivityModule,
      durationMinutes: row.duration_minutes,
      isMinimumViableDay: Boolean(row.is_minimum_viable_day),
      createdAt: row.created_at,
    }));
  }
}

export class StreakRepository {
  constructor(private readonly db: Kysely<DatabaseSchema>) {}

  public async getStreak(userId = 'user_local'): Promise<UserStreak> {
    let row = await this.db
      .selectFrom('user_streaks')
      .selectAll()
      .where('user_id', '=', userId)
      .executeTakeFirst();

    if (!row) {
      await this.db
        .insertInto('user_streaks')
        .values({
          id: 'streak_local',
          user_id: userId,
          current_streak: 0,
          longest_streak: 0,
          available_freezes: 1,
          is_in_grace_period: 0,
        })
        .execute();
      row = await this.db
        .selectFrom('user_streaks')
        .selectAll()
        .where('user_id', '=', userId)
        .executeTakeFirstOrThrow();
    }

    return {
      id: row.id,
      userId: row.user_id,
      currentStreak: row.current_streak,
      longestStreak: row.longest_streak,
      lastActivityDate: row.last_activity_date,
      availableFreezes: row.available_freezes,
      isInGracePeriod: Boolean(row.is_in_grace_period),
      updatedAt: row.updated_at,
    };
  }

  public async saveStreak(streak: UserStreak): Promise<void> {
    await this.db
      .updateTable('user_streaks')
      .set({
        current_streak: streak.currentStreak,
        longest_streak: streak.longestStreak,
        last_activity_date: streak.lastActivityDate,
        available_freezes: streak.availableFreezes,
        is_in_grace_period: streak.isInGracePeriod ? 1 : 0,
        updated_at: sql`DATETIME('now')`,
      })
      .where('user_id', '=', streak.userId)
      .execute();
  }
}

export class NotificationRepository {
  constructor(private readonly db: Kysely<DatabaseSchema>) {}

  public async getSettings(userId = 'user_local'): Promise<NotificationSettings> {
    let row = await this.db
      .selectFrom('notification_settings')
      .selectAll()
      .where('user_id', '=', userId)
      .executeTakeFirst();
    if (!row) {
      await this.db.insertInto('notification_settings').values({ user_id: userId }).execute();
      row = await this.db
        .selectFrom('notification_settings')
        .selectAll()
        .where('user_id', '=', userId)
        .executeTakeFirstOrThrow();
    }

    return {
      userId: row.user_id,
      enabled: Boolean(row.enabled),
      reminderTime: row.reminder_time,
      eveningNudgeEnabled: Boolean(row.evening_nudge_enabled),
      eveningNudgeTime: row.evening_nudge_time,
      quietHoursStart: row.quiet_hours_start,
      quietHoursEnd: row.quiet_hours_end,
      minimizeToTray: Boolean(row.minimize_to_tray),
      updatedAt: row.updated_at,
    };
  }

  public async updateSettings(
    patch: Partial<Omit<NotificationSettings, 'userId' | 'updatedAt'>>,
    userId = 'user_local',
  ): Promise<NotificationSettings> {
    await this.getSettings(userId);
    await this.db
      .updateTable('notification_settings')
      .set({
        ...(patch.enabled !== undefined ? { enabled: patch.enabled ? 1 : 0 } : {}),
        ...(patch.reminderTime !== undefined ? { reminder_time: patch.reminderTime } : {}),
        ...(patch.eveningNudgeEnabled !== undefined
          ? { evening_nudge_enabled: patch.eveningNudgeEnabled ? 1 : 0 }
          : {}),
        ...(patch.eveningNudgeTime !== undefined
          ? { evening_nudge_time: patch.eveningNudgeTime }
          : {}),
        ...(patch.quietHoursStart !== undefined
          ? { quiet_hours_start: patch.quietHoursStart }
          : {}),
        ...(patch.quietHoursEnd !== undefined ? { quiet_hours_end: patch.quietHoursEnd } : {}),
        ...(patch.minimizeToTray !== undefined
          ? { minimize_to_tray: patch.minimizeToTray ? 1 : 0 }
          : {}),
        updated_at: sql`DATETIME('now')`,
      })
      .where('user_id', '=', userId)
      .execute();

    return this.getSettings(userId);
  }

  public async listRecentLogs(limit = 30): Promise<NotificationLog[]> {
    const rows = await this.db
      .selectFrom('notification_logs')
      .selectAll()
      .orderBy('sent_at', 'desc')
      .limit(limit)
      .execute();
    return rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      notificationType: r.notification_type as NotificationType,
      title: r.title,
      body: r.body,
      sentAt: r.sent_at,
    }));
  }

  public async logNotification(
    type: NotificationType,
    title: string,
    body: string,
  ): Promise<void> {
    await this.db
      .insertInto('notification_logs')
      .values({
        id: generateId('notif'),
        user_id: 'user_local',
        notification_type: type,
        title,
        body,
      })
      .execute();
  }
}

export class AppSettingsRepository {
  constructor(private readonly db: Kysely<DatabaseSchema>) {}

  public async getSetting(key: string): Promise<string | null> {
    const row = await this.db
      .selectFrom('app_settings')
      .select('value')
      .where('key', '=', key)
      .executeTakeFirst();
    return row?.value ?? null;
  }

  public async setSetting(key: string, value: string): Promise<void> {
    await this.db
      .insertInto('app_settings')
      .values({ key, value })
      .onConflict((oc) =>
        oc.column('key').doUpdateSet({
          value,
          updated_at: sql`DATETIME('now')`,
        }),
      )
      .execute();
  }
}
