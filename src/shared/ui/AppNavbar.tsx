import { Flame, Menu, Moon, Sun } from 'lucide-react';
import type { AppTab } from '@/shared/constants/app-tabs';

export interface AppNavbarProps {
  activeTab: AppTab;
  onToggleMobileMenu: () => void;
  onNavigateTab: (tab: AppTab) => void;
  streakDays: number;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
}

export function AppNavbar({
  onToggleMobileMenu,
  onNavigateTab,
  streakDays,
  isDarkMode,
  onToggleDarkMode,
}: AppNavbarProps) {
  return (
    <header className="h-14 sticky top-0 z-30 bg-white/95 dark:bg-[#151A25]/95 backdrop-blur-sm border-b border-[#E5E8EF] dark:border-[#242C3D] px-4 sm:px-6 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onToggleMobileMenu}
          aria-label="Abrir menú"
          className="md:hidden p-1.5 rounded-[8px] text-[#4B5563] dark:text-[#CBD5E1] hover:bg-[#EEF1F6] dark:hover:bg-[#1C2230] cursor-pointer"
        >
          <Menu className="w-5 h-5" strokeWidth={1.5} />
        </button>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onNavigateTab('analytics')}
          title="Ver tu progreso y constancia"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FEF3C7] dark:bg-amber-500/15 border border-transparent dark:border-amber-400/25 text-[#B45309] dark:text-amber-300 hover:bg-[#FDE68A]/80 dark:hover:bg-amber-500/25 text-[12px] font-medium tabular-nums transition-colors cursor-pointer"
        >
          <Flame className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>{streakDays} d</span>
        </button>

        <button
          type="button"
          onClick={onToggleDarkMode}
          aria-label={isDarkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
          className="p-2 rounded-[8px] text-[#4B5563] dark:text-[#CBD5E1] hover:bg-[#EEF1F6] dark:hover:bg-[#1C2230] transition-colors cursor-pointer"
        >
          {isDarkMode ? (
            <Sun className="w-4 h-4" strokeWidth={1.5} />
          ) : (
            <Moon className="w-4 h-4" strokeWidth={1.5} />
          )}
        </button>
      </div>
    </header>
  );
}
