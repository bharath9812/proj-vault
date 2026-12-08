'use client';

import React from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';

interface HelpModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function HelpModal({ isOpen, onClose }: HelpModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Velocis EKMS Documentation & Platform Guide"
      subtitle="Architecture standards, supported renderers, and operational workflows"
      icon="menu_book"
      maxWidthClass="max-w-2xl"
      footer={
        <Button variant="primary" size="sm" onClick={onClose}>
          Close Guide
        </Button>
      }
    >
      <div className="p-5 flex flex-col gap-5 text-[13px] text-stone-700">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-3.5 rounded-lg bg-stone-50 border border-stone-200">
            <h4 className="text-xs font-semibold text-stone-900 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-stone-500">folder_open</span>
              Project Workspaces
            </h4>
            <p className="text-xs text-stone-600 leading-relaxed">
              Every project organizes engineering files by section (Drawings, Specifications, BOQ) with single-active-renderer enforcement and direct Supabase Storage delivery.
            </p>
          </div>

          <div className="p-3.5 rounded-lg bg-stone-50 border border-stone-200">
            <h4 className="text-xs font-semibold text-stone-900 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-stone-500">devices_other</span>
              Hardware PIM & BOM
            </h4>
            <p className="text-xs text-stone-600 leading-relaxed">
              Standardized hardware models in the Engineering Library can be attached directly to any project with quantity, system role, and rack/room location tags.
            </p>
          </div>
        </div>

        <div className="border border-stone-200 rounded-lg overflow-hidden">
          <div className="px-4 py-2.5 bg-stone-50 border-b border-stone-200 text-xs font-semibold text-stone-900">
            Supported Technical File Renderers
          </div>
          <div className="p-4 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            {[
              { ext: '.drawio / .dwg', label: 'Draw.io Vector' },
              { ext: '.pdf', label: 'PDF Blueprints' },
              { ext: '.xlsx / .csv', label: 'SheetJS BOQ' },
              { ext: '.puml', label: 'PlantUML' },
              { ext: '.md', label: 'Markdown Specs' },
              { ext: '.json / .yaml', label: 'Config & Data' },
              { ext: '.png / .webp', label: 'Media Preview' },
              { ext: '.txt / .log', label: 'Command Logs' },
            ].map((item) => (
              <div
                key={item.ext}
                className="p-2 rounded bg-stone-50 border border-stone-200 flex flex-col gap-0.5"
              >
                <span className="font-mono font-semibold text-[#8c3f23] text-[11px]">{item.ext}</span>
                <span className="text-stone-600 text-[11px]">{item.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="p-3.5 rounded-lg bg-[#faf3f0] border border-[#e5c9bd] flex items-start gap-2.5 text-xs text-stone-700">
          <span className="material-symbols-outlined text-[18px] text-[#8c3f23] shrink-0 mt-0.5">
            verified_user
          </span>
          <div>
            <p className="font-semibold text-stone-900">Security & Data Governance</p>
            <p className="text-stone-600 mt-0.5">
              All binary assets are stored exclusively in Supabase Storage with PostgreSQL metadata indexing and Row-Level Security (RLS) enforced across workspaces.
            </p>
          </div>
        </div>
      </div>
    </Modal>
  );
}
