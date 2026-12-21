import React from 'react';

export type BadgeTone =
  | 'neutral'
  | 'indigo'
  | 'success'
  | 'info'
  | 'warning'
  | 'review'
  | 'violet'
  | 'danger';

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral:
    'bg-[#EEF1F6] dark:bg-[#22293A] text-[#4B5563] dark:text-[#CBD5E1] border border-transparent dark:border-[#2E374D]',
  indigo:
    'bg-[#EEF2FF] dark:bg-indigo-500/15 text-[#4F46E5] dark:text-indigo-300 border border-transparent dark:border-indigo-400/25',
  success:
    'bg-[#DCFCE7] dark:bg-emerald-500/15 text-[#047857] dark:text-emerald-300 border border-transparent dark:border-emerald-400/25',
  info:
    'bg-[#E0F2FE] dark:bg-sky-500/15 text-[#0369A1] dark:text-sky-300 border border-transparent dark:border-sky-400/25',
  warning:
    'bg-[#FEF3C7] dark:bg-amber-500/15 text-[#B45309] dark:text-amber-300 border border-transparent dark:border-amber-400/25',
  review:
    'bg-[#DBEAFE] dark:bg-blue-500/15 text-[#1D4ED8] dark:text-blue-300 border border-transparent dark:border-blue-400/25',
  violet:
    'bg-[#F3E8FF] dark:bg-violet-500/15 text-[#7E22CE] dark:text-violet-300 border border-transparent dark:border-violet-400/25',
  danger:
    'bg-[#FEE2E2] dark:bg-rose-500/15 text-[#B91C1C] dark:text-rose-300 border border-transparent dark:border-rose-400/25',
};

export interface BadgeProps {
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
}

export function Badge({ tone = 'neutral', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center justify-center gap-1 px-2.5 py-0.5 rounded-full text-[11.5px] font-medium tabular-nums whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
