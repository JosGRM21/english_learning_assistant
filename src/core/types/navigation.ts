export type AppTab =
  | 'home'
  | 'study_plan'
  | 'vocab_srs'
  | 'writing'
  | 'error_correction'
  | 'oral'
  | 'analytics'
  | 'settings'
  | 'about';

export type SettingsSection = 'profile' | 'ai' | 'notifications' | 'system';

export interface NavigationPayload {
  tab: AppTab;
  subTab?: string;
  draftText?: string;
  sourceTopic?: string;
  settingsSection?: SettingsSection;
}
