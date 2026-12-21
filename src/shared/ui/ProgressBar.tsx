export type ProgressTone = 'indigo' | 'success' | 'info' | 'violet' | 'warning';

const FILL_CLASSES: Record<ProgressTone, string> = {
  indigo: 'bg-[#4F46E5]',
  success: 'bg-[#10B981]',
  info: 'bg-[#06B6D4]',
  violet: 'bg-[#8B5CF6]',
  warning: 'bg-[#F59E0B]',
};

export interface ProgressBarProps {
  value: number;
  max?: number;
  tone?: ProgressTone;
  className?: string;
  ariaLabel?: string;
}

export function ProgressBar({
  value,
  max = 100,
  tone = 'indigo',
  className = '',
  ariaLabel,
}: ProgressBarProps) {
  const safeMax = max <= 0 ? 100 : max;
  const pct = Math.max(0, Math.min(100, (value / safeMax) * 100));

  return (
    <div
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={`w-full h-1.5 rounded-full bg-[#EEF1F6] dark:bg-[#1F2433] overflow-hidden ${className}`}
    >
      <div
        className={`h-full rounded-full transition-all duration-300 ${FILL_CLASSES[tone]}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
