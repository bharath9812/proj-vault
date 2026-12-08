import React from 'react';

export type BadgeVariant = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info' | 'dark';

interface BadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
  dot?: boolean;
  mono?: boolean;
  className?: string;
}

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'bg-stone-100 text-stone-700 border-stone-200',
  brand: 'bg-[#faf3f0] text-[#8c3f23] border-[#e5c9bd]',
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  warning: 'bg-amber-50 text-amber-800 border-amber-200',
  danger: 'bg-rose-50 text-rose-700 border-rose-200',
  info: 'bg-stone-100 text-stone-700 border-stone-300',
  dark: 'bg-stone-900 text-white border-stone-800',
};

const DOT_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'bg-stone-500',
  brand: 'bg-[#8c3f23]',
  success: 'bg-emerald-600',
  warning: 'bg-amber-500',
  danger: 'bg-rose-600',
  info: 'bg-stone-600',
  dark: 'bg-stone-300',
};

export function Badge({
  children,
  variant = 'neutral',
  dot = false,
  mono = false,
  className = '',
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[11px] font-semibold leading-4 ${
        mono ? 'font-mono' : ''
      } ${BADGE_CLASSES[variant]} ${className}`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${DOT_CLASSES[variant]}`} />}
      {children}
    </span>
  );
}

export function getStatusBadgeVariant(status?: string): BadgeVariant {
  const s = (status || '').toLowerCase();
  if (s === 'approved' || s === 'completed' || s === 'active') return 'success';
  if (s === 'in design' || s === 'in progress') return 'brand';
  if (s === 'under review' || s === 'on hold' || s === 'pending') return 'warning';
  if (s === 'archived' || s === 'deprecated') return 'neutral';
  if (s === 'rejected' || s === 'error') return 'danger';
  return 'neutral';
}
