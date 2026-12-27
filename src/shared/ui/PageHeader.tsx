import React from 'react';

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}

export function PageHeader({ title, subtitle, actions }: PageHeaderProps) {
  return (
    <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 sm:gap-6 mb-6">
      <div className="min-w-0">
        <h1 className="text-[21px] font-semibold tracking-tight text-[#111827] dark:text-[#F1F5F9]">
          {title}
        </h1>
        {subtitle && (
          <p className="text-[13.5px] text-[#4B5563] dark:text-[#94A3B8] mt-0.5 max-w-md leading-relaxed">
            {subtitle}
          </p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2.5 shrink-0">{actions}</div>}
    </header>
  );
}
