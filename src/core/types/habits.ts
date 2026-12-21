export interface UserStreak {
  id: string;
  userId: string;
  currentStreak: number;
  longestStreak: number;
  lastActivityDate: string | null;
  availableFreezes: number;
  isInGracePeriod: boolean;
  updatedAt: string;
}

export interface NotificationSettings {
  userId: string;
  enabled: boolean;
  reminderTime: string;
  eveningNudgeEnabled: boolean;
  eveningNudgeTime: string;
  quietHoursStart: string;
  quietHoursEnd: string;
  minimizeToTray: boolean;
  updatedAt: string;
}

export type NotificationType = 'DAILY_PLAN_REMINDER' | 'EVENING_MINIMUM_NUDGE' | 'TEST';

export interface NotificationLog {
  id: string;
  userId: string;
  notificationType: NotificationType;
  title: string;
  body: string;
  sentAt: string;
}
