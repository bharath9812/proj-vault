'use client';

import React, { useEffect, useState } from 'react';

interface PlantumlViewerProps {
  fileName: string;
  content: string;
  onDownload: () => void;
}

/**
 * Encodes UTF-8 PlantUML source using PlantUML's official hex encoding (`~h...`)
 * so vector SVG diagrams render cleanly without external compression dependencies.
 */
function encodePlantumlHex(source: string): string {
  const bytes = new TextEncoder().encode(source);
  let hex = '~h';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export function PlantumlViewer({ fileName, content, onDownload }: PlantumlViewerProps) {
  const [sourceText, setSourceText] = useState(content);
  const [viewMode, setViewMode] = useState<'split' | 'diagram' | 'source'>('split');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [diagramError, setDiagramError] = useState(false);

  useEffect(() => {
    setSourceText(content);
    setDiagramError(false);
  }, [content]);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  const svgUrl = sourceText.trim()
    ? `https://www.plantuml.com/plantuml/svg/${encodePlantumlHex(sourceText)}`
    : '';

  const handleCopySource = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(sourceText);
    }
  };

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-[100] bg-white flex flex-col w-screen h-screen overflow-hidden'
          : 'flex flex-col w-full h-full flex-1 min-h-0'
      }
    >
      {/* Slim Compact Viewer Bar */}
      <div className="px-3 py-1.5 bg-[#fafaf9] border-b border-stone-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {isFullscreen && (
            <span className="text-xs font-semibold text-stone-900 font-mono truncate max-w-[260px]">
              {fileName}
            </span>
          )}
          <span className="px-2 py-0.5 bg-white border border-stone-200 text-[#8c3f23] text-[10px] font-mono font-semibold rounded">
            PlantUML Workbench
          </span>
          <div className="flex bg-stone-100 border border-stone-200 rounded p-0.5 text-[11px] font-semibold">
            {(
              [
                { key: 'split', label: 'Split' },
                { key: 'diagram', label: 'Diagram' },
                { key: 'source', label: 'Source' },
              ] as const
            ).map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => setViewMode(m.key)}
                className={`px-2 py-0.5 rounded transition-colors cursor-pointer ${
                  viewMode === m.key
                    ? 'bg-white text-stone-900 shadow-2xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleCopySource}
            className="px-2 py-1 bg-white text-stone-700 hover:bg-stone-100 rounded text-[11px] font-semibold border border-stone-300 flex items-center gap-1 cursor-pointer"
            title="Copy PlantUML source"
          >
            <span className="material-symbols-outlined text-[14px]">content_copy</span>
            <span className="hidden sm:inline">Copy</span>
          </button>

          <button
            type="button"
            onClick={onDownload}
            className="px-2.5 py-1 bg-white text-stone-700 hover:bg-stone-100 rounded text-[11px] font-semibold border border-stone-300 flex items-center gap-1 cursor-pointer"
            title="Download .puml source"
          >
            <span className="material-symbols-outlined text-[14px]">download</span>
            <span className="hidden sm:inline">Download</span>
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen((prev) => !prev)}
            className={`px-2.5 py-1 rounded text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
              isFullscreen
                ? 'bg-[#8c3f23] text-white hover:bg-[#71311a]'
                : 'bg-stone-900 text-white hover:bg-stone-800'
            }`}
            title={isFullscreen ? 'Exit Full Screen (Esc)' : 'Expand Diagram Full Screen'}
          >
            <span className="material-symbols-outlined text-[15px]">
              {isFullscreen ? 'fullscreen_exit' : 'fullscreen'}
            </span>
            <span>{isFullscreen ? 'Exit Full Screen' : 'Full Screen'}</span>
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div
        className={`flex-1 min-h-0 grid ${
          viewMode === 'split' ? 'grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-stone-200' : 'grid-cols-1'
        } overflow-hidden`}
      >
        {(viewMode === 'split' || viewMode === 'source') && (
          <div
            className={`${
              viewMode === 'split' ? 'lg:col-span-5' : ''
            } flex flex-col min-h-0 bg-stone-900`}
          >
            <div className="px-3 py-1.5 bg-stone-950 border-b border-stone-800 flex items-center justify-between text-[11px] text-stone-400 font-mono">
              <span>PUML Definition (Editable Live Preview)</span>
              <span>{sourceText.split('\n').length} lines</span>
            </div>
            <textarea
              value={sourceText}
              onChange={(e) => {
                setSourceText(e.target.value);
                setDiagramError(false);
              }}
              spellCheck={false}
              className="flex-1 w-full bg-stone-900 text-stone-100 font-mono text-xs p-3.5 leading-relaxed resize-none focus:outline-none min-h-[320px]"
            />
          </div>
        )}

        {(viewMode === 'split' || viewMode === 'diagram') && (
          <div
            className={`${
              viewMode === 'split' ? 'lg:col-span-7' : ''
            } flex-1 min-h-0 bg-white overflow-auto p-4 flex flex-col items-center justify-center relative`}
          >
            {svgUrl && !diagramError ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={svgUrl}
                alt={`PlantUML Diagram - ${fileName}`}
                onError={() => setDiagramError(true)}
                className="max-w-full max-h-full object-contain"
              />
            ) : (
              <div className="text-center max-w-md flex flex-col items-center gap-2 p-6 bg-stone-50 border border-stone-200 rounded-lg">
                <span className="material-symbols-outlined text-[28px] text-stone-500">
                  account_tree
                </span>
                <p className="text-xs font-semibold text-stone-800">
                  Live SVG preview requires PlantUML server connectivity
                </p>
                <p className="text-[11px] text-stone-600 leading-relaxed">
                  Switch to Source view or edit directly in the left pane.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
