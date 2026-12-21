import dayjs from 'dayjs';
import { getLocalDateString } from '@/shared/utils/date';
import type { NotificationLog, NotificationSettings, UserStreak } from '../types/habits';

export class HabitsManager {
  public static getLocalDateString(date: Date = new Date()): string {
    return getLocalDateString(date);
  }

  /**
   * Registers any real practice session inside the app (including 15-min days).
   */
  public static recordActivity(streak: UserStreak, now: Date = new Date()): UserStreak {
    const today = HabitsManager.getLocalDateString(now);
    if (streak.lastActivityDate === today) {
      return streak;
    }

    let currentStreak = streak.currentStreak;
    let availableFreezes = streak.availableFreezes;

    if (!streak.lastActivityDate) {
      currentStreak = 1;
    } else {
      const diffDays = dayjs(today).diff(dayjs(streak.lastActivityDate), 'day');
      if (diffDays === 1) {
        currentStreak += 1;
      } else if (diffDays === 2 && availableFreezes > 0) {
        availableFreezes -= 1;
        currentStreak += 1;
      } else {
        currentStreak = 1;
      }
    }

    // Earn 1 freeze every 7 active streak days (capped at 3)
    if (currentStreak > 0 && currentStreak % 7 === 0 && availableFreezes < 3) {
      availableFreezes += 1;
    }

    return {
      ...streak,
      currentStreak,
      longestStreak: Math.max(streak.longestStreak, currentStreak),
      lastActivityDate: today,
      availableFreezes,
      isInGracePeriod: false,
      updatedAt: now.toISOString(),
    };
  }
}

export interface NotificationDecision {
  shouldNotify: boolean;
  type: 'DAILY_PLAN_REMINDER' | 'EVENING_MINIMUM_NUDGE' | null;
  title: string;
  body: string;
}

export class NotificationRuleEngine {
  private static parseMinutes(hhmm: string): number {
    const [h, m] = hhmm.split(':').map((v) => Number(v));
    if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
    return h * 60 + m;
  }

  public static isInQuietHours(settings: NotificationSettings, now: Date): boolean {
    const currentMin = now.getHours() * 60 + now.getMinutes();
    const startMin = NotificationRuleEngine.parseMinutes(settings.quietHoursStart);
    const endMin = NotificationRuleEngine.parseMinutes(settings.quietHoursEnd);

    if (startMin <= endMin) {
      return currentMin >= startMin && currentMin < endMin;
    }
    return currentMin >= startMin || currentMin < endMin;
  }

  /**
   * Fixed-time daily reminder + optional soft evening nudge + quiet hours.
   */
  public static evaluate(params: {
    settings: NotificationSettings;
    recentLogs: NotificationLog[];
    hasLoggedPracticeToday: boolean;
    suggestedStepTitle: string;
    suggestedMinutes: number;
    minimumViableMinutes: number;
    now?: Date;
  }): NotificationDecision {
    const now = params.now ?? new Date();
    const { settings } = params;

    if (!settings.enabled || NotificationRuleEngine.isInQuietHours(settings, now)) {
      return { shouldNotify: false, type: null, title: '', body: '' };
    }

    const todayStr = HabitsManager.getLocalDateString(now);
    const sentToday = params.recentLogs.filter((l) => l.sentAt.slice(0, 10) === todayStr);

    // Anti-spam cooldown: max 1 reminder every 4 hours
    const latest = params.recentLogs[0];
    if (latest && now.getTime() - new Date(latest.sentAt).getTime() < 4 * 60 * 60 * 1000) {
      return { shouldNotify: false, type: null, title: '', body: '' };
    }

    const nowMin = now.getHours() * 60 + now.getMinutes();
    const dailyMin = NotificationRuleEngine.parseMinutes(settings.reminderTime);

    const alreadySentDaily = sentToday.some((l) => l.notificationType === 'DAILY_PLAN_REMINDER');
    if (!params.hasLoggedPracticeToday && !alreadySentDaily && Math.abs(nowMin - dailyMin) <= 20) {
      return {
        shouldNotify: true,
        type: 'DAILY_PLAN_REMINDER',
        title: `Tu paso de hoy (${params.suggestedMinutes} min)`,
        body: `${params.suggestedStepTitle}. Abre la app cuando quieras empezar.`,
      };
    }

    const eveningMin = NotificationRuleEngine.parseMinutes(settings.eveningNudgeTime);
    const alreadySentEvening = sentToday.some(
      (l) => l.notificationType === 'EVENING_MINIMUM_NUDGE',
    );
    if (
      settings.eveningNudgeEnabled &&
      !params.hasLoggedPracticeToday &&
      !alreadySentEvening &&
      nowMin >= eveningMin &&
      nowMin <= eveningMin + 45
    ) {
      return {
        shouldNotify: true,
        type: 'EVENING_MINIMUM_NUDGE',
        title: `¿Día ocupado? Haz ${params.minimumViableMinutes} minutos rápidos`,
        body: 'Una sesión breve mantiene tu ritmo sin agotarte.',
      };
    }

    return { shouldNotify: false, type: null, title: '', body: '' };
  }
}
