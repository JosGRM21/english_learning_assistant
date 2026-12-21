import { useCallback, useEffect, useState } from 'react';
import type { NavigationPayload } from '@/shared/constants/app-tabs';
import { useDatabase, useProfile } from '@/shared/hooks/useAppContexts';
import { useUpdater } from '@/shared/hooks/useUpdater';
import { LoadingSpinner } from '@/shared/ui/LoadingSpinner';
import { Button } from '@/shared/ui/Button';
import { QuickCaptureModal } from '@/shared/ui/QuickCaptureModal';
import { UpdateModal } from '@/shared/ui/UpdateModal';
import { OnboardingWizard } from '@/features/home/components/OnboardingWizard';
import { useNotificationScheduler } from '@/features/settings/hooks/useNotificationScheduler';
import { AppProviders } from './providers/AppProviders';
import { AppLayout } from './AppLayout';
import { AppRouter } from './AppRouter';

function AppContent() {
  const { isReady, error: dbError, retry, streakRepo, inboxRepo, cardRepo } = useDatabase();
  const { profile, isLoading: profileLoading } = useProfile();

  const [route, setRoute] = useState<NavigationPayload>({ tab: 'home' });
  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false);
  const [streakDays, setStreakDays] = useState(0);
  const [reviewCount, setReviewCount] = useState(0);
  const [inboxCount, setInboxCount] = useState(0);

  useNotificationScheduler();

  const refreshBadges = useCallback(async () => {
    if (!streakRepo || !inboxRepo || !cardRepo || !isReady) return;
    const [streak, count, cards] = await Promise.all([
      streakRepo.getStreak(),
      inboxRepo.countPending(),
      cardRepo.listAllCards(),
    ]);
    const nowMs = Date.now();
    const due = cards.filter((c) => !c.isSuspended && new Date(c.scheduledFor).getTime() <= nowMs).length;
    setStreakDays(streak.currentStreak);
    setInboxCount(count);
    setReviewCount(due);
  }, [streakRepo, inboxRepo, cardRepo, isReady]);

  useEffect(() => {
    void refreshBadges();
  }, [refreshBadges, route.tab]);

  // Global Ctrl+Shift+K Quick Capture shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickCaptureOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Tauri tray restore / close listeners
  useEffect(() => {
    let unlisten1: (() => void) | undefined;
    let unlisten2: (() => void) | undefined;
    let active = true;

    async function setupTray() {
      try {
        const { getCurrentWindow } = await import('@tauri-apps/api/window');
        const win = getCurrentWindow();
        const u1 = await win.listen('app-restored', () => {
          if (active) setRoute({ tab: 'home' });
        });
        const u2 = await win.listen('app-closed-to-tray', () => {
          if (active) setRoute({ tab: 'home' });
        });
        unlisten1 = u1;
        unlisten2 = u2;
      } catch {
        // Non-Tauri environment
      }
    }
    void setupTray();

    return () => {
      active = false;
      unlisten1?.();
      unlisten2?.();
    };
  }, []);

  if (dbError) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center gap-3">
        <p className="text-[15px] font-semibold">No se pudo abrir la base de datos local</p>
        <p className="text-[13px] text-[#4B5563] max-w-md">{dbError.message}</p>
        <Button onClick={retry}>Reintentar</Button>
      </div>
    );
  }

  if (!isReady || profileLoading || !profile) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingSpinner label="Iniciando tu espacio de aprendizaje..." />
      </div>
    );
  }

  if (!profile.onboardingCompleted) {
    return <OnboardingWizard />;
  }

  return (
    <>
      <AppLayout
        activeTab={route.tab}
        onNavigateTab={(tab) => setRoute({ tab })}
        onOpenQuickCapture={() => setQuickCaptureOpen(true)}
        streakDays={streakDays}
        reviewBadgeCount={reviewCount}
        inboxBadgeCount={inboxCount}
      >
        <AppRouter
          route={route}
          onNavigate={setRoute}
          onBadgesChanged={() => void refreshBadges()}
        />
      </AppLayout>

      <QuickCaptureModal
        isOpen={quickCaptureOpen}
        onClose={() => setQuickCaptureOpen(false)}
        onSaved={() => void refreshBadges()}
      />
    </>
  );
}

export default function App() {
  const {
    status,
    updateInfo,
    errorMessage,
    downloadProgress,
    checkForUpdates,
    downloadAndInstallUpdate,
    dismissModal,
  } = useUpdater();

  useEffect(() => {
    const timer = setTimeout(() => {
      void checkForUpdates(false);
    }, 2000);
    return () => clearTimeout(timer);
  }, [checkForUpdates]);

  return (
    <AppProviders>
      <AppContent />
      <UpdateModal
        isOpen={status === 'available' || status === 'downloading' || status === 'downloaded'}
        status={status}
        updateInfo={updateInfo}
        downloadProgress={downloadProgress}
        errorMessage={errorMessage}
        onConfirmUpdate={downloadAndInstallUpdate}
        onClose={dismissModal}
      />
    </AppProviders>
  );
}
