import { useEffect } from 'react';
import { DailyFlowCoordinator } from '@/core/coordinator/DailyFlowCoordinator';
import { NotificationRuleEngine } from '@/core/habits/HabitsManager';
import { notificationService } from '@/infrastructure/notifications/NotificationService';
import { getLocalDateString } from '@/shared/utils/date';
import { useDatabase, useProfile } from '@/shared/hooks/useAppContexts';

export function useNotificationScheduler() {
  const { notificationRepo, activityRepo, cardRepo, errorRepo, inboxRepo } = useDatabase();
  const { profile, isMinimumViableDay } = useProfile();

  useEffect(() => {
    if (!profile || !notificationRepo || !activityRepo || !cardRepo || !errorRepo || !inboxRepo) {
      return;
    }

    const evaluateNow = async () => {
      try {
        const todayStr = getLocalDateString();
        const now = new Date();
        const [settings, notifLogs, actLogs, cards, patterns, pendingInboxCount] =
          await Promise.all([
            notificationRepo.getSettings(),
            notificationRepo.listRecentLogs(20),
            activityRepo.listLogs(100),
            cardRepo.listAllCards(),
            errorRepo.listPatterns(),
            inboxRepo.countPending(),
          ]);

        const todayLogs = actLogs.filter((l) => l.activityDate === todayStr);
        const hasLoggedToday = todayLogs.length > 0;
        const dueReviewCount = cards.filter(
          (c) => !c.isSuspended && c.state !== 'NEW' && new Date(c.scheduledFor).getTime() <= now.getTime(),
        ).length;
        const dueErrorCount = patterns.filter(
          (p) => p.status === 'ACTIVE' && new Date(p.scheduledFor).getTime() <= now.getTime(),
        ).length;

        const nextStep = DailyFlowCoordinator.computeNextStep({
          dueReviewCount,
          dueErrorCount,
          pendingInboxCount,
          didWriteToday: todayLogs.some((l) => l.module === 'WRITING'),
          didOralToday: todayLogs.some((l) => l.module === 'ORAL'),
          isMinimumViableDay,
          minimumViableMinutes: profile.minimumViableMinutes,
        });

        const decision = NotificationRuleEngine.evaluate({
          settings,
          recentLogs: notifLogs,
          hasLoggedPracticeToday: hasLoggedToday,
          suggestedStepTitle: nextStep.titleEs,
          suggestedMinutes: nextStep.estimatedMinutes,
          minimumViableMinutes: profile.minimumViableMinutes,
        });

        if (decision.shouldNotify && decision.type) {
          const sent = await notificationService.notify({
            title: decision.title,
            body: decision.body,
          });
          if (sent) {
            await notificationRepo.logNotification(decision.type, decision.title, decision.body);
          }
        }
      } catch {
        // Silent background scheduler
      }
    };

    const interval = setInterval(() => {
      void evaluateNow();
    }, 60_000);
    return () => clearInterval(interval);
  }, [profile, isMinimumViableDay, notificationRepo, activityRepo, cardRepo, errorRepo, inboxRepo]);
}
