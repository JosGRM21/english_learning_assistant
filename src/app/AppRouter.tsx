import type { NavigationPayload } from '@/shared/constants/app-tabs';
import { PageHeader } from '@/shared/ui/PageHeader';
import { HomeView } from '@/features/home/components/HomeView';
import { StudyPlanView } from '@/features/study-plan/components/StudyPlanView';
import { VocabSrsHubView } from '@/features/vocab-srs/components/VocabSrsHubView';
import { ErrorCorrectionView } from '@/features/error-correction/components/ErrorCorrectionView';
import { WritingStudioView } from '@/features/writing/components/WritingStudioView';
import { OralPracticeView } from '@/features/fluency/components/OralPracticeView';
import { AnalyticsView } from '@/features/analytics/components/AnalyticsView';
import { SettingsView } from '@/features/settings/components/SettingsView';
import { AboutView } from '@/features/about/components/AboutView';

export interface AppRouterProps {
  route: NavigationPayload;
  onNavigate: (payload: NavigationPayload) => void;
  onBadgesChanged?: () => void;
}

export function AppRouter({
  route,
  onNavigate,
  onBadgesChanged,
}: AppRouterProps) {
  const openAiSettings = () => onNavigate({ tab: 'settings', settingsSection: 'ai' });

  switch (route.tab) {
    case 'home':
      return <HomeView onNavigate={onNavigate} />;
    case 'study_plan':
      return <StudyPlanView onNavigate={onNavigate} />;
    case 'vocab_srs':
      return (
        <VocabSrsHubView
          initialSubTab={route.subTab}
          onOpenAiSettings={openAiSettings}
          onBadgesChanged={onBadgesChanged}
        />
      );
    case 'writing':
      return (
        <div className="space-y-5">
          <PageHeader
            title="Escritura"
            subtitle="Activa tu vocabulario escribiendo textos breves en inglés vivo y recibiendo mejoras claras."
          />
          <WritingStudioView
            initialPromptText={route.draftText}
            initialPromptTitle={route.sourceTopic}
            onPracticeSpeaking={(naturalText) =>
              onNavigate({ tab: 'oral', subTab: 'shadowing', draftText: naturalText })
            }
            onOpenAiSettings={openAiSettings}
            onBadgesChanged={onBadgesChanged}
          />
        </div>
      );
    case 'error_correction':
      return <ErrorCorrectionView />;
    case 'oral':
      return (
        <div className="space-y-5">
          <PageHeader
            title="Práctica Oral"
            subtitle="Gana soltura hablando sobre una misma idea o imitando el ritmo de frases cortas de oído."
          />
          <OralPracticeView
            initialText={route.draftText}
            initialMode={route.subTab === 'shadowing' ? 'shadowing' : route.subTab === '321' ? '321' : '432'}
          />
        </div>
      );
    case 'analytics':
      return <AnalyticsView />;
    case 'settings':
      return <SettingsView initialSection={route.settingsSection ?? 'profile'} />;
    case 'about':
      return <AboutView />;
    default:
      return <HomeView onNavigate={onNavigate} />;
  }
}
