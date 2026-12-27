import {
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Home,
  Info,
  Layers,
  Mic,
  PenLine,
  Settings,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { AppTab, NavigationPayload, SettingsSection } from '@/core/types/navigation';

export type { AppTab, NavigationPayload, SettingsSection };

export type AppTabSection = 'PRIMARY' | 'PRACTICE' | 'TRACKING' | 'SYSTEM';

export interface AppTabDefinition {
  id: AppTab;
  label: string;
  icon: LucideIcon;
  section: AppTabSection;
}

export const APP_TABS: AppTabDefinition[] = [
  { id: 'home', label: 'Inicio', icon: Home, section: 'PRIMARY' },
  { id: 'vocab_srs', label: 'Vocabulario y Repaso', icon: Layers, section: 'PRACTICE' },
  { id: 'writing', label: 'Escritura', icon: PenLine, section: 'PRACTICE' },
  { id: 'error_correction', label: 'Corrección de Errores', icon: CheckCircle2, section: 'PRACTICE' },
  { id: 'oral', label: 'Práctica Oral', icon: Mic, section: 'PRACTICE' },
  { id: 'study_plan', label: 'Plan de Estudio', icon: CalendarDays, section: 'TRACKING' },
  { id: 'analytics', label: 'Progreso', icon: BarChart3, section: 'TRACKING' },
  { id: 'settings', label: 'Configuración', icon: Settings, section: 'SYSTEM' },
  { id: 'about', label: 'Acerca de', icon: Info, section: 'SYSTEM' },
];
