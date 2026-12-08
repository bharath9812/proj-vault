import React from 'react';

interface CardProps {
  children: React.ReactNode;
  className?: string;
}

export function Card({ children, className = '' }: CardProps) {
  return (
    <div
      className={`bg-white border border-stone-200 rounded-lg shadow-[0_1px_2px_0_rgba(28,25,23,0.04)] overflow-hidden ${className}`}
    >
      {children}
    </div>
  );
}

interface CardHeaderProps {
  title: React.ReactNode;
  subtitle?: string;
  icon?: string;
  iconClassName?: string;
  actions?: React.ReactNode;
  className?: string;
}

export function CardHeader({
  title,
  subtitle,
  icon,
  iconClassName = 'text-stone-500',
  actions,
  className = '',
}: CardHeaderProps) {
  return (
    <div
      className={`px-4 py-3 bg-[#fafaf9] border-b border-stone-200 flex items-center justify-between gap-3 ${className}`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {icon && (
          <span className={`material-symbols-outlined text-[18px] shrink-0 ${iconClassName}`}>
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <h3 className="text-[13px] font-semibold text-stone-900 tracking-tight truncate">
            {title}
          </h3>
          {subtitle && (
            <p className="text-[11px] text-stone-500 truncate mt-0.5">{subtitle}</p>
          )}
        </div>
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

interface CardBodyProps {
  children: React.ReactNode;
  className?: string;
  noPadding?: boolean;
}

export function CardBody({ children, className = '', noPadding = false }: CardBodyProps) {
  return <div className={`${noPadding ? '' : 'p-4 sm:p-5'} bg-white ${className}`}>{children}</div>;
}

interface CardFooterProps {
  children: React.ReactNode;
  className?: string;
}

export function CardFooter({ children, className = '' }: CardFooterProps) {
  return (
    <div
      className={`px-4 py-2.5 bg-[#fafaf9] border-t border-stone-200 flex items-center justify-between gap-2 text-xs text-stone-600 ${className}`}
    >
      {children}
    </div>
  );
}
