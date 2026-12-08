import React from 'react';

interface EmptyStateProps {
  icon?: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
  compact?: boolean;
  className?: string;
}

export function EmptyState({
  icon = 'inbox',
  title,
  description,
  action,
  compact = false,
  className = '',
}: EmptyStateProps) {
  return (
    <div
      className={`bg-stone-50/70 border border-dashed border-stone-300 rounded-lg text-center flex flex-col items-center justify-center ${
        compact ? 'p-5 gap-1.5' : 'p-10 gap-2.5'
      } ${className}`}
    >
      <div
        className={`rounded-full bg-white border border-stone-200 flex items-center justify-center text-stone-500 shadow-2xs ${
          compact ? 'w-9 h-9' : 'w-12 h-12'
        }`}
      >
        <span className={`material-symbols-outlined ${compact ? 'text-[18px]' : 'text-[24px]'}`}>
          {icon}
        </span>
      </div>
      <h4 className={`font-semibold text-stone-900 ${compact ? 'text-xs' : 'text-sm'}`}>
        {title}
      </h4>
      {description && (
        <p className="text-xs text-stone-600 max-w-md leading-relaxed">{description}</p>
      )}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
