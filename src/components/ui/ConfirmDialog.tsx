'use client';

import React from 'react';
import { Button } from './Button';

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  isDestructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  isOpen,
  title,
  message,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  isDestructive = true,
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4"
      role="alertdialog"
      aria-modal="true"
      onClick={onCancel}
    >
      <div
        className="bg-white border border-stone-200 rounded-xl shadow-2xl max-w-md w-full overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 bg-[#fafaf9] border-b border-stone-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-7 h-7 rounded-md flex items-center justify-center border ${
                isDestructive
                  ? 'bg-rose-50 border-rose-200 text-rose-600'
                  : 'bg-stone-100 border-stone-200 text-stone-700'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">
                {isDestructive ? 'warning' : 'help'}
              </span>
            </div>
            <h3 className="text-sm font-semibold text-stone-900">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="text-stone-500 hover:text-stone-800 rounded p-1 transition-colors"
            aria-label="Close dialog"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <div className="p-5 bg-white">
          <p className="text-[13px] text-stone-600 leading-relaxed whitespace-pre-line">{message}</p>
        </div>

        <div className="bg-[#fafaf9] border-t border-stone-200 px-5 py-3 flex items-center justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onCancel} disabled={loading}>
            {cancelText}
          </Button>
          <Button
            variant={isDestructive ? 'danger' : 'primary'}
            size="sm"
            onClick={onConfirm}
            loading={loading}
          >
            {confirmText}
          </Button>
        </div>
      </div>
    </div>
  );
}
