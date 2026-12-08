import React from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'dark';
type ButtonSize = 'xs' | 'sm' | 'md';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: string;
  loading?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#8c3f23] text-white border border-[#8c3f23] hover:bg-[#71311a] hover:border-[#71311a] shadow-2xs',
  secondary:
    'bg-stone-100 text-stone-800 border border-stone-300 hover:bg-stone-200/80 hover:text-stone-950',
  outline:
    'bg-white text-stone-700 border border-stone-300 hover:bg-stone-50 hover:border-stone-400 hover:text-stone-950 shadow-2xs',
  ghost:
    'bg-transparent text-stone-600 border border-transparent hover:bg-stone-100 hover:text-stone-900',
  danger:
    'bg-rose-600 text-white border border-rose-600 hover:bg-rose-700 hover:border-rose-700 shadow-2xs',
  dark:
    'bg-stone-900 text-white border border-stone-900 hover:bg-stone-800 shadow-2xs',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  xs: 'px-2.5 py-1 text-[11px] gap-1 rounded',
  sm: 'px-3 py-1.5 text-xs gap-1.5 rounded-md',
  md: 'px-4 py-2 text-xs gap-2 rounded-md',
};

export function Button({
  variant = 'primary',
  size = 'sm',
  icon,
  loading = false,
  disabled,
  children,
  className = '',
  ...props
}: ButtonProps) {
  return (
    <button
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...props}
    >
      {loading ? (
        <span className="material-symbols-outlined animate-spin text-[15px]">
          progress_activity
        </span>
      ) : icon ? (
        <span className="material-symbols-outlined text-[16px]">{icon}</span>
      ) : null}
      {children}
    </button>
  );
}
