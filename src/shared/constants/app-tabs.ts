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

export interface AppTabDefinition {
  id: AppTab;
  label: string;
  icon: LucideIcon;
  section: 'DAILY' | 'SYSTEM';
}

export const APP_TABS: AppTabDefinition[] = [
  { id: 'home', label: 'Inicio', icon: Home, section: 'DAILY' },
  { id: 'study_plan', label: 'Plan de Estudio', icon: CalendarDays, section: 'DAILY' },
  { id: 'vocab_srs', label: 'Vocabulario y Repaso', icon: Layers, section: 'DAILY' },
  { id: 'writing', label: 'Escritura', icon: PenLine, section: 'DAILY' },
  { id: 'error_correction', label: 'Corrección de Errores', icon: CheckCircle2, section: 'DAILY' },
  { id: 'oral', label: 'Práctica Oral', icon: Mic, section: 'DAILY' },
  { id: 'analytics', label: 'Progreso', icon: BarChart3, section: 'DAILY' },
  { id: 'settings', label: 'Configuración', icon: Settings, section: 'SYSTEM' },
  { id: 'about', label: 'Acerca de', icon: Info, section: 'SYSTEM' },
];
