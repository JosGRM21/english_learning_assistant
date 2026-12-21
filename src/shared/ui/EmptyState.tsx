import React from 'react';
import { Card } from './Card';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <Card className="flex flex-col items-center justify-center text-center py-12 px-6">
      {icon && (
        <div className="w-11 h-11 rounded-[12px] bg-[#EEF2FF] dark:bg-[#4F46E5]/15 text-[#4F46E5] dark:text-[#A5B4FC] flex items-center justify-center mb-3.5">
          {icon}
        </div>
      )}
      <h3 className="text-[15px] font-semibold text-[#111827] dark:text-[#F1F5F9]">{title}</h3>
      <p className="text-[13.5px] text-[#4B5563] dark:text-[#94A3B8] max-w-md mt-1.5">
        {description}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </Card>
  );
}
