import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Layers,
  Mic,
  PenLine,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { AppTab, NavigationPayload } from '@/shared/constants/app-tabs';

export interface HomeViewProps {
  onNavigate?: (payload: NavigationPayload) => void;
}

interface QuickAccessCard {
  tab: AppTab;
  title: string;
  description: string;
  icon: LucideIcon;
  accentClass: string;
}

const QUICK_ACCESS_CARDS: QuickAccessCard[] = [
  {
    tab: 'study_plan',
    title: 'Plan de Estudio',
    description: 'Tu guía semanal simple y el modo día ocupado.',
    icon: CalendarDays,
    accentClass: 'bg-[#EEF2FF] dark:bg-indigo-500/18 text-[#4F46E5] dark:text-indigo-300',
  },
  {
    tab: 'vocab_srs',
    title: 'Vocabulario y Repaso',
    description: 'Repasa tus tarjetas, revisa tu bandeja y tu lista personal.',
    icon: Layers,
    accentClass: 'bg-[#DBEAFE] dark:bg-sky-500/18 text-[#1D4ED8] dark:text-sky-300',
  },
  {
    tab: 'writing',
    title: 'Escritura',
    description: 'Escribe textos breves en inglés vivo y mejora con pistas claras.',
    icon: PenLine,
    accentClass: 'bg-[#DCFCE7] dark:bg-emerald-500/18 text-[#047857] dark:text-emerald-300',
  },
  {
    tab: 'error_correction',
    title: 'Corrección de Errores',
    description: 'Entiende, practica en frases nuevas y comprueba tus fallos frecuentes.',
    icon: CheckCircle2,
    accentClass: 'bg-[#FEF3C7] dark:bg-amber-500/18 text-[#B45309] dark:text-amber-300',
  },
  {
    tab: 'oral',
    title: 'Práctica Oral',
    description: 'Gana soltura con rondas 4-3-2 e imitación de frases cortas.',
    icon: Mic,
    accentClass: 'bg-[#FEE2E2] dark:bg-rose-500/18 text-[#B91C1C] dark:text-rose-300',
  },
  {
    tab: 'analytics',
    title: 'Progreso',
    description: 'Tu constancia, recuerdo de vocabulario y evolución al escribir.',
    icon: BarChart3,
    accentClass: 'bg-[#EEF1F6] dark:bg-[#22293A] text-[#374151] dark:text-[#E2E8F0]',
  },
];

export function HomeView({ onNavigate }: HomeViewProps) {
  return (
    <div className="max-w-4xl mx-auto py-4 sm:py-8 space-y-6">
      <div className="space-y-1">
        <h1 className="text-[22px] font-semibold tracking-tight text-[#111827] dark:text-[#F1F5F9]">
          Inicio
        </h1>
        <p className="text-[13.5px] text-[#4B5563] dark:text-[#94A3B8]">
          Elige qué quieres practicar hoy.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {QUICK_ACCESS_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.tab}
              type="button"
              onClick={() => onNavigate?.({ tab: card.tab })}
              className="group text-left p-5 rounded-[12px] bg-white dark:bg-[#151A25] border border-[#E5E8EF] dark:border-[#242C3D] hover:border-[#4F46E5]/50 dark:hover:border-indigo-400/50 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:shadow-[0_4px_12px_rgba(15,23,42,0.06)] dark:hover:shadow-[0_4px_16px_rgba(0,0,0,0.3)] transition-all cursor-pointer flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`w-9 h-9 rounded-[10px] inline-flex items-center justify-center shrink-0 ${card.accentClass}`}
                  >
                    <Icon className="w-[18px] h-[18px]" strokeWidth={1.65} />
                  </span>
                  <ArrowRight
                    className="w-4 h-4 text-[#94A3B8] group-hover:text-[#4F46E5] dark:group-hover:text-indigo-300 group-hover:translate-x-0.5 transition-all"
                    strokeWidth={1.5}
                  />
                </div>
                <div className="space-y-1">
                  <h2 className="text-[15px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                    {card.title}
                  </h2>
                  <p className="text-[12.5px] leading-relaxed text-[#4B5563] dark:text-[#94A3B8]">
                    {card.description}
                  </p>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
