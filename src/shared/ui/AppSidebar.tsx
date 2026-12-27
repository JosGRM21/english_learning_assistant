import {
  ChevronLeft,
  ChevronRight,
  Plus,
} from 'lucide-react';
import { APP_TABS, type AppTab } from '@/shared/constants/app-tabs';

export interface AppSidebarProps {
  activeTab: AppTab;
  onNavigateTab: (tab: AppTab) => void;
  onOpenQuickCapture: () => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  reviewBadgeCount?: number;
  inboxBadgeCount?: number;
}

function getQuickCaptureShortcutLabel(): string {
  if (typeof navigator === 'undefined') return 'Ctrl+Shift+K';
  return /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent)
    ? '⌃⇧K'
    : 'Ctrl+Shift+K';
}

export function AppSidebar({
  activeTab,
  onNavigateTab,
  onOpenQuickCapture,
  isCollapsed,
  onToggleCollapse,
  reviewBadgeCount = 0,
  inboxBadgeCount = 0,
}: AppSidebarProps) {
  const primaryTabs = APP_TABS.filter((t) => t.section === 'PRIMARY');
  const practiceTabs = APP_TABS.filter((t) => t.section === 'PRACTICE');
  const trackingTabs = APP_TABS.filter((t) => t.section === 'TRACKING');
  const systemTabs = APP_TABS.filter((t) => t.section === 'SYSTEM');
  const shortcutLabel = getQuickCaptureShortcutLabel();

  const renderSectionDivider = () => (
    <div
      aria-hidden="true"
      className="mx-2 my-2 border-t border-[#E5E8EF] dark:border-[#242C3D]"
    />
  );

  const renderNavButton = (tab: (typeof APP_TABS)[number]) => {
    const Icon = tab.icon;
    const isActive = activeTab === tab.id;
    const badgeValue =
      tab.id === 'vocab_srs' ? (reviewBadgeCount > 0 ? reviewBadgeCount : inboxBadgeCount) : 0;
    const badgeTitle =
      tab.id === 'vocab_srs'
        ? reviewBadgeCount > 0
          ? `${reviewBadgeCount} tarjeta${reviewBadgeCount === 1 ? '' : 's'} para repasar hoy`
          : `${inboxBadgeCount} frase${inboxBadgeCount === 1 ? '' : 's'} en bandeja`
        : undefined;
    const showBadge = badgeValue > 0 && !isCollapsed;

    return (
      <button
        key={tab.id}
        type="button"
        onClick={() => onNavigateTab(tab.id)}
        title={isCollapsed ? tab.label : undefined}
        className={`relative w-full flex items-center gap-2.5 px-3 py-2 rounded-[8px] text-[13px] font-medium transition-colors cursor-pointer ${
          isActive
            ? 'bg-[#EEF2FF] dark:bg-indigo-500/18 text-[#4F46E5] dark:text-indigo-300'
            : 'text-[#4B5563] dark:text-[#CBD5E1] hover:text-[#111827] dark:hover:text-[#F1F5F9] hover:bg-[#E5E8EF]/55 dark:hover:bg-[#1C2230]'
        } ${isCollapsed ? 'justify-center px-2' : ''}`}
      >
        {isActive && (
          <span
            aria-hidden="true"
            className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-[#4F46E5]"
          />
        )}
        <Icon className="w-[17px] h-[17px] shrink-0" strokeWidth={1.5} />
        {!isCollapsed && <span className="truncate flex-1 text-left">{tab.label}</span>}
        {showBadge && (
          <span
            title={badgeTitle}
            className={`px-1.5 py-0.2 rounded-full text-[11px] font-medium tabular-nums ${
              reviewBadgeCount > 0
                ? 'bg-[#EEF2FF] dark:bg-[#4F46E5]/30 text-[#4F46E5] dark:text-[#A5B4FC]'
                : 'bg-[#E5E8EF] dark:bg-[#242C3D] text-[#4B5563] dark:text-[#CBD5E1]'
            }`}
          >
            {badgeValue}
          </span>
        )}
      </button>
    );
  };

  return (
    <aside
      className={`flex flex-col justify-between bg-[#F3F5F9] dark:bg-[#10141D] border-r border-[#E5E8EF] dark:border-[#242C3D] transition-all duration-200 select-none ${
        isCollapsed ? 'w-[72px]' : 'w-[248px]'
      }`}
    >
      <div className="flex-1 flex flex-col min-h-0">
        {/* Brand + Collapse */}
        <div
          className={`h-14 shrink-0 flex items-center border-b border-[#E5E8EF] dark:border-[#242C3D] ${
            isCollapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          {!isCollapsed && (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-[8px] bg-[#4F46E5] text-white flex items-center justify-center font-semibold text-[12px] shrink-0">
                EN
              </div>
              <span className="font-semibold text-[13.5px] text-[#111827] dark:text-[#F1F5F9] truncate">
                English Assistant
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleCollapse}
            title={isCollapsed ? 'Expandir menú' : 'Contraer menú'}
            className="p-1.5 rounded-[8px] text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9] hover:bg-[#E5E8EF]/60 dark:hover:bg-[#1C2230] transition-colors cursor-pointer"
          >
            {isCollapsed ? (
              <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
            ) : (
              <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
            )}
          </button>
        </div>

        {/* Top Quick Capture trigger with shortcut badge */}
        <div className="px-3 pt-3.5 pb-1 shrink-0">
          <button
            type="button"
            onClick={onOpenQuickCapture}
            title={`Captura rápida (${shortcutLabel})`}
            className={`w-full flex items-center gap-2 px-3 py-2 rounded-[8px] bg-white dark:bg-[#151A25] border border-[#E5E8EF] dark:border-[#242C3D] text-[#4B5563] dark:text-[#CBD5E1] hover:border-[#4F46E5]/50 dark:hover:border-indigo-400/50 hover:text-[#111827] dark:hover:text-[#F1F5F9] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors cursor-pointer ${
              isCollapsed ? 'justify-center px-2' : 'justify-between'
            }`}
          >
            <span className="inline-flex items-center gap-2 text-[12.5px] font-medium truncate">
              <Plus className="w-4 h-4 text-[#4F46E5] dark:text-indigo-400" strokeWidth={1.75} />
              {!isCollapsed && <span>Capturar frase</span>}
            </span>
            {!isCollapsed && (
              <kbd className="text-[10px] text-[#94A3B8] bg-[#EEF1F6] dark:bg-[#1C2230] px-1.5 py-0.5 rounded-[4px] font-mono whitespace-nowrap">
                {shortcutLabel}
              </kbd>
            )}
          </button>
        </div>

        {/* Primary Entry + Grouped Navigation */}
        <nav aria-label="Navegación principal" className="px-3 pt-3 pb-4 overflow-y-auto">
          {/* Primary (Inicio) */}
          <div className="space-y-0.5">{primaryTabs.map(renderNavButton)}</div>

          {/* Práctica diaria */}
          <div className="mt-4 space-y-0.5">
            {isCollapsed ? (
              renderSectionDivider()
            ) : (
              <p className="px-3 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                Práctica diaria
              </p>
            )}
            {practiceTabs.map(renderNavButton)}
          </div>

          {/* Plan y progreso */}
          <div className="mt-4 space-y-0.5">
            {isCollapsed ? (
              renderSectionDivider()
            ) : (
              <p className="px-3 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                Plan y progreso
              </p>
            )}
            {trackingTabs.map(renderNavButton)}
          </div>
        </nav>
      </div>

      {/* System Footer */}
      <div className="px-3 py-3 border-t border-[#E5E8EF] dark:border-[#252B3B] space-y-0.5 shrink-0">
        {!isCollapsed && (
          <p className="px-3 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#94A3B8]">
            Sistema
          </p>
        )}
        {systemTabs.map(renderNavButton)}
      </div>
    </aside>
  );
}
