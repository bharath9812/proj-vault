import React from 'react';
import Link from 'next/link';

export interface PageHeaderBreadcrumb {
  label: string;
  href?: string;
}

interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  breadcrumbs?: PageHeaderBreadcrumb[];
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  tabs?: React.ReactNode;
  compact?: boolean;
}

/**
 * Standardized Page-Level Header Band.
 * Neutral `#fafaf9` surface with `#e7e5e4` divider above `#f3f2ee` working canvas.
 */
export function PageHeader({
  eyebrow,
  title,
  description,
  breadcrumbs,
  meta,
  actions,
  tabs,
  compact = false,
}: PageHeaderProps) {
  return (
    <section
      className={`bg-[#fafaf9] border-b border-stone-200 shrink-0 ${
        compact ? 'px-4 sm:px-6 pt-3.5' : 'px-4 sm:px-6 pt-5'
      } ${tabs ? 'pb-0' : compact ? 'pb-3.5' : 'pb-5'}`}
    >
      <div className="max-w-[1440px] mx-auto w-full flex flex-col gap-3">
        {breadcrumbs && breadcrumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-stone-500">
            {breadcrumbs.map((crumb, idx) => (
              <React.Fragment key={`${crumb.label}-${idx}`}>
                {idx > 0 && (
                  <span className="material-symbols-outlined text-[14px] text-stone-400">
                    chevron_right
                  </span>
                )}
                {crumb.href ? (
                  <Link
                    href={crumb.href}
                    className="hover:text-[#8c3f23] font-medium transition-colors"
                  >
                    {crumb.label}
                  </Link>
                ) : (
                  <span className="text-stone-800 font-semibold truncate">{crumb.label}</span>
                )}
              </React.Fragment>
            ))}
          </nav>
        )}

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            {(eyebrow || meta) && (
              <div className="flex items-center gap-2.5 flex-wrap mb-1">
                {eyebrow && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#faf3f0] border border-[#e5c9bd] text-[#8c3f23] text-[11px] font-semibold uppercase tracking-wider">
                    {eyebrow}
                  </span>
                )}
                {meta}
              </div>
            )}
            <h1
              className={`font-semibold tracking-tight text-stone-900 ${
                compact ? 'text-lg sm:text-xl' : 'text-xl sm:text-2xl'
              }`}
            >
              {title}
            </h1>
            {description && (
              <p className="text-[13px] text-stone-600 mt-1 max-w-3xl leading-relaxed">
                {description}
              </p>
            )}
          </div>

          {actions && (
            <div className="flex items-center gap-2 flex-wrap shrink-0">{actions}</div>
          )}
        </div>

        {tabs && <div className="pt-1 -mb-px">{tabs}</div>}
      </div>
    </section>
  );
}
