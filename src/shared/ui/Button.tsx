import React from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  iconLeft?: React.ReactNode;
  iconRight?: React.ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#4F46E5] dark:hover:bg-[#554DF0] text-white border border-transparent dark:border-[#818CF8]/25 shadow-[0_1px_2px_rgba(79,70,229,0.2)] dark:shadow-[0_1px_3px_rgba(0,0,0,0.45)] disabled:opacity-50',
  secondary:
    'bg-white dark:bg-[#1C2230] hover:bg-[#F8F9FB] dark:hover:bg-[#242C3D] text-[#111827] dark:text-[#F1F5F9] border border-[#E5E8EF] dark:border-[#2E374D] disabled:opacity-50',
  soft:
    'bg-[#EEF2FF] dark:bg-[#232A47] hover:bg-[#E0E7FF] dark:hover:bg-[#2D3659] text-[#4F46E5] dark:text-[#C7D2FE] border border-transparent dark:border-[#6366F1]/30 disabled:opacity-50',
  ghost:
    'bg-transparent hover:bg-[#EEF1F6] dark:hover:bg-[#1C2230] text-[#4B5563] dark:text-[#CBD5E1] hover:text-[#111827] dark:hover:text-[#F1F5F9] border border-transparent disabled:opacity-50',
  danger:
    'bg-[#FEE2E2] dark:bg-rose-500/15 hover:bg-[#FECACA] dark:hover:bg-rose-500/25 text-[#B91C1C] dark:text-rose-300 border border-transparent dark:border-rose-400/25 disabled:opacity-50',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-[12.5px] gap-1.5',
  md: 'h-9 px-4 text-[13.5px] gap-2',
  lg: 'h-10.5 px-5 text-[14px] gap-2',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  iconLeft,
  iconRight,
  className = '',
  disabled,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center rounded-[8px] font-medium transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...rest}
    >
      {loading ? (
        <span className="w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin shrink-0" />
      ) : (
        iconLeft
      )}
      {children}
      {!loading && iconRight}
    </button>
  );
}
