import { ReactNode, useEffect, useState } from 'react';
import type { AppTab } from '@/shared/constants/app-tabs';
import { AppSidebar } from '@/shared/ui/AppSidebar';
import { AppNavbar } from '@/shared/ui/AppNavbar';

export interface AppLayoutProps {
  activeTab: AppTab;
  onNavigateTab: (tab: AppTab) => void;
  onOpenQuickCapture: () => void;
  streakDays: number;
  reviewBadgeCount: number;
  inboxBadgeCount: number;
  children: ReactNode;
}

export function AppLayout({
  activeTab,
  onNavigateTab,
  onOpenQuickCapture,
  streakDays,
  reviewBadgeCount,
  inboxBadgeCount,
  children,
}: AppLayoutProps) {
  // Default Clean Light Mode per Design System spec
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('ela_theme_dark');
      return saved === 'true';
    } catch {
      return false;
    }
  });

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ela_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    try {
      localStorage.setItem('ela_theme_dark', String(isDarkMode));
    } catch {
      // ignore
    }
  }, [isDarkMode]);

  const handleToggleCollapse = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('ela_sidebar_collapsed', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  return (
    <div className="min-h-screen bg-[#F8F9FB] dark:bg-[#0B0E14] text-[#111827] dark:text-[#F1F5F9] flex font-sans">
      <div className="hidden md:flex h-screen sticky top-0">
        <AppSidebar
          activeTab={activeTab}
          onNavigateTab={onNavigateTab}
          onOpenQuickCapture={onOpenQuickCapture}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={handleToggleCollapse}
          reviewBadgeCount={reviewBadgeCount}
          inboxBadgeCount={inboxBadgeCount}
        />
      </div>

      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#111827]/40 dark:bg-black/65 md:hidden flex"
          onClick={() => setIsMobileMenuOpen(false)}
        >
          <div className="h-full" onClick={(e) => e.stopPropagation()}>
            <AppSidebar
              activeTab={activeTab}
              onNavigateTab={(tab) => {
                onNavigateTab(tab);
                setIsMobileMenuOpen(false);
              }}
              onOpenQuickCapture={() => {
                setIsMobileMenuOpen(false);
                onOpenQuickCapture();
              }}
              isCollapsed={false}
              onToggleCollapse={() => setIsMobileMenuOpen(false)}
              reviewBadgeCount={reviewBadgeCount}
              inboxBadgeCount={inboxBadgeCount}
            />
          </div>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        <AppNavbar
          activeTab={activeTab}
          onToggleMobileMenu={() => setIsMobileMenuOpen(true)}
          onNavigateTab={onNavigateTab}
          streakDays={streakDays}
          isDarkMode={isDarkMode}
          onToggleDarkMode={() => setIsDarkMode((d) => !d)}
        />

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {children}
        </main>
      </div>
    </div>
  );
}
