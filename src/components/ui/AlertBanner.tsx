import React from 'react';

type AlertVariant = 'success' | 'error' | 'warning' | 'info';

interface AlertBannerProps {
    variant: AlertVariant;
    title?: string;
    message: string;
    onDismiss?: () => void;
    className?: string;
}

const ALERT_STYLES: Record<
    AlertVariant,
    { container: string; icon: string; iconColor: string }
> = {
    success: {
        container: 'bg-emerald-50 border-emerald-200 text-emerald-900',
        icon: 'check_circle',
        iconColor: 'text-emerald-600',
    },
    error: {
        container: 'bg-rose-50 border-rose-200 text-rose-900',
        icon: 'error',
        iconColor: 'text-rose-600',
    },
    warning: {
        container: 'bg-amber-50 border-amber-200 text-amber-900',
        icon: 'warning',
        iconColor: 'text-amber-600',
    },
    info: {
        container: 'bg-[#faf3f0] border-[#e5c9bd] text-stone-900',
        icon: 'info',
        iconColor: 'text-[#8c3f23]',
    },
};

export function AlertBanner({
    variant,
    title,
    message,
    onDismiss,
    className = '',
}: AlertBannerProps) {
    const style = ALERT_STYLES[variant];

    return (
        <div
            role="alert"
            className={`px-4 py-3 rounded-lg border text-xs flex items-start gap-3 shadow-2xs ${style.container} ${className}`}
        >
            <span className={`material-symbols-outlined text-[18px] shrink-0 mt-0.5 ${style.iconColor}`}>
                {style.icon}
            </span>
            <div className="flex-1 min-w-0">
                {title && <p className="font-semibold text-[13px] mb-0.5">{title}</p>}
                <p className="leading-relaxed">{message}</p>
            </div>
            {onDismiss && (
                <button
                    type="button"
                    onClick={onDismiss}
                    className="p-0.5 rounded hover:bg-black/5 transition-colors shrink-0"
                    aria-label="Dismiss notification"
                >
                    <span className="material-symbols-outlined text-[16px]">close</span>
                </button>
            )}
        </div>
    );
}
