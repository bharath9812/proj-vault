'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { HelpModal } from '@/components/layout/HelpModal';

interface AppFooterProps {
  compact?: boolean;
}

/**
 * Application Footer
 * Neutral `#e7e5e4` surface with crisp top border `#d6d3d1`
 * visually separated from `#f3f2ee` page canvas and `#ffffff` cards.
 */
export function AppFooter({ compact = false }: AppFooterProps) {
  const [helpOpen, setHelpOpen] = useState(false);

  if (compact) {
    return (
      <>
        <footer className="bg-[#e7e5e4] border-t border-stone-300 px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-600 shrink-0 select-none">
          <div className="flex items-center gap-3">
            <span className="font-semibold text-stone-800 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-600 inline-block" />
              Velocis EKMS Workspace
            </span>
            <span className="text-stone-400">•</span>
            <span className="font-mono text-[10px] text-stone-600">
              RLS Enforced • 3-Tier Asset Cache
            </span>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/projects" className="hover:text-[#8c3f23] font-medium transition-colors">
              Projects
            </Link>
            <Link href="/library" className="hover:text-[#8c3f23] font-medium transition-colors">
              Library
            </Link>
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              className="hover:text-[#8c3f23] font-medium transition-colors cursor-pointer"
            >
              Documentation
            </button>
          </div>
        </footer>
        <HelpModal isOpen={helpOpen} onClose={() => setHelpOpen(false)} />
      </>
    );
  }

  return (
    <>
      <footer className="mt-auto bg-[#e7e5e4] border-t border-stone-300 px-6 py-5 shrink-0 select-none">
        <div className="max-w-[1440px] mx-auto w-full flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded bg-stone-900 text-white flex items-center justify-center text-[10px] font-bold">
                VE
              </div>
              <span className="text-xs font-semibold text-stone-900">
                Velocis Engineering EKMS
              </span>
            </div>
            <span className="hidden sm:inline text-stone-400">|</span>
            <div className="flex items-center gap-2 text-xs text-stone-600">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white border border-stone-300 text-[11px] font-medium text-stone-700">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                Operational • Supabase RLS Active
              </span>
              <span className="font-mono text-[11px] text-stone-600">v2.4 Enterprise</span>
            </div>
          </div>

          <nav className="flex flex-wrap items-center gap-4 text-xs text-stone-600">
            <Link href="/" className="hover:text-[#8c3f23] font-medium transition-colors">
              Dashboard
            </Link>
            <Link href="/projects" className="hover:text-[#8c3f23] font-medium transition-colors">
              Projects
            </Link>
            <Link href="/library" className="hover:text-[#8c3f23] font-medium transition-colors">
              Hardware Library
            </Link>
            <Link href="/categories" className="hover:text-[#8c3f23] font-medium transition-colors">
              Disciplines
            </Link>
            <Link href="/templates" className="hover:text-[#8c3f23] font-medium transition-colors">
              Templates
            </Link>
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              className="hover:text-[#8c3f23] font-medium transition-colors cursor-pointer"
            >
              Documentation & Support
            </button>
          </nav>
        </div>
      </footer>
      <HelpModal isOpen={helpOpen} onClose={() => setHelpOpen(false)} />
    </>
  );
}
