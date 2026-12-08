'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';

interface DrawioOfficialViewerProps {
  fileName: string;
  xmlDataUrl?: string;
  xmlRawContent?: string;
  onDownload: () => void;
}

/**
 * Draw.io Official Viewer — two rendering modes:
 *
 * 1. **Static Viewer (default)** — loads `viewer-static.min.js` from diagrams.net,
 *    creates a `<div class="mxgraph">` with `data-mxgraph` JSON containing the raw XML,
 *    and calls `GraphViewer.processElements()`. This works reliably for any file size
 *    and gives native page navigation, zoom, and fit controls.
 *
 * 2. **Embed iFrame** — loads `https://embed.diagrams.net` with `?proto=json&embed=1`.
 *    Listens for the `{ event: 'init' }` postMessage handshake from the iframe,
 *    then responds with `{ action: 'load', xml: '...' }`. This requires the iframe
 *    origin to accept cross-origin messages, which can be flaky on localhost.
 */
export function DrawioOfficialViewer({
  fileName,
  xmlDataUrl,
  xmlRawContent,
  onDownload,
}: DrawioOfficialViewerProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [xml, setXml] = useState<string>('');
  const [mode, setMode] = useState<'static' | 'iframe'>('iframe'); // Default to embed iFrame
  const [loading, setLoading] = useState<boolean>(true);
  const [scriptLoaded, setScriptLoaded] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const initHandledRef = useRef<boolean>(false);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  // Helper to decode various XML input formats (Data URIs, Base64, raw XML)
  const decodeXmlPayload = (payload: string): string => {
    if (!payload) return '';
    if (payload.trim().startsWith('<')) return payload;

    if (payload.startsWith('data:')) {
      const parts = payload.split(',');
      if (parts.length > 1) {
        const header = parts[0];
        const body = parts.slice(1).join(',');
        if (header.includes(';base64')) {
          try {
            const binString = window.atob(body);
            const bytes = Uint8Array.from(binString, (m) => m.codePointAt(0)!);
            return new TextDecoder().decode(bytes);
          } catch {
            try {
              return decodeURIComponent(escape(window.atob(body)));
            } catch {
              return window.atob(body);
            }
          }
        } else {
          try {
            return decodeURIComponent(body);
          } catch {
            return body;
          }
        }
      }
    }
    return payload;
  };

  // ── 1. Fetch / Decode XML ─────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;

    // Case A: Raw XML string directly passed
    if (xmlRawContent && xmlRawContent.length > 20) {
      const decoded = decodeXmlPayload(xmlRawContent);
      setXml(decoded);
      setLoading(false);
      return;
    }

    // Case B: Data URL or Supabase storage URL passed
    if (xmlDataUrl) {
      if (xmlDataUrl.startsWith('data:') || xmlDataUrl.trim().startsWith('<')) {
        const decoded = decodeXmlPayload(xmlDataUrl);
        setXml(decoded);
        setLoading(false);
        return;
      }

      if (xmlDataUrl.startsWith('http://') || xmlDataUrl.startsWith('https://')) {
        fetch(xmlDataUrl)
          .then((res) => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.text();
          })
          .then((text) => {
            if (!cancelled) {
              setXml(text);
              setLoading(false);
            }
          })
          .catch((err) => {
            console.warn('[DrawioViewer] Remote fetch error, falling back to local api:', err);
            if (!cancelled) fetchLocalFallback();
          });
        return;
      }
    }

    // Case C: Fallback to local /api/drawio route
    const fetchLocalFallback = () => {
      fetch('/api/drawio')
        .then((res) => res.text())
        .then((text) => {
          if (!cancelled && text.startsWith('<mxfile')) {
            setXml(text);
            setLoading(false);
          }
        })
        .catch((err) => {
          console.error('Failed to fetch drawio XML:', err);
          if (!cancelled) setLoading(false);
        });
    };

    fetchLocalFallback();

    return () => {
      cancelled = true;
    };
  }, [xmlRawContent, xmlDataUrl]);

  // ── 2. Static Viewer (viewer-static.min.js) ───────────────────────────
  useEffect(() => {
    if (!xml || mode !== 'static' || !containerRef.current) return;

    if (scriptLoaded && (window as any).GraphViewer) {
      renderStaticViewer();
      return;
    }

    if ((window as any).GraphViewer) {
      setScriptLoaded(true);
      renderStaticViewer();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://viewer.diagrams.net/js/viewer-static.min.js';
    script.async = true;

    script.onload = () => {
      setScriptLoaded(true);
      renderStaticViewer();
    };

    script.onerror = () => {
      console.error('Failed to load viewer-static.min.js');
    };

    document.head.appendChild(script);
  }, [xml, mode, scriptLoaded]);

  const renderStaticViewer = useCallback(() => {
    if (!containerRef.current || !xml) return;

    containerRef.current.innerHTML = '';

    const mxDiv = document.createElement('div');
    mxDiv.className = 'mxgraph';
    mxDiv.style.width = '100%';
    mxDiv.style.minHeight = '580px';
    mxDiv.setAttribute(
      'data-mxgraph',
      JSON.stringify({
        xml: xml,
        lightbox: false,
        highlight: '#8c3f23',
        resize: true,
        toolbar: 'pages zoom layers',
        page: 0,
        'toolbar-nohide': true,
      })
    );
    containerRef.current.appendChild(mxDiv);

    if ((window as any).GraphViewer) {
      (window as any).GraphViewer.processElements();
    }
  }, [xml]);

  // ── 3. Embed iFrame postMessage handshake with automatic fallback ──────
  useEffect(() => {
    if (!xml || mode !== 'iframe') return;

    initHandledRef.current = false;

    const handleMessage = (event: MessageEvent) => {
      if (!event.origin.includes('diagrams.net') && !event.origin.includes('draw.io')) {
        return;
      }

      let msg: any;
      try {
        msg = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
      } catch {
        return;
      }

      if (msg?.event === 'init' && !initHandledRef.current) {
        initHandledRef.current = true;
        const iframe = iframeRef.current;
        if (iframe?.contentWindow) {
          iframe.contentWindow.postMessage(
            JSON.stringify({
              action: 'load',
              xml: xml,
              autosave: 0,
            }),
            '*'
          );
        }
      }
    };

    window.addEventListener('message', handleMessage);

    // Timeout safety: If browser privacy protections block cross-origin postMessage,
    // switch to static viewer mode automatically after 4.5 seconds
    const timeoutTimer = setTimeout(() => {
      if (!initHandledRef.current && mode === 'iframe') {
        console.info('[DrawioViewer] postMessage handshake delayed or blocked by browser; switching to static viewer.');
        setMode('static');
      }
    }, 4500);

    return () => {
      window.removeEventListener('message', handleMessage);
      clearTimeout(timeoutTimer);
    };
  }, [xml, mode]);

  // ── Render ─────────────────────────────────────────────────────────────
  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-[100] bg-white flex flex-col w-screen h-screen overflow-hidden'
          : 'flex flex-col w-full h-full flex-1 min-h-0'
      }
    >
      {/* Slim Compact Viewer Controls */}
      <div className="px-3 py-1.5 bg-[#fafaf9] border-b border-stone-200 flex flex-wrap justify-between items-center gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {isFullscreen && (
            <span className="text-xs font-semibold text-stone-900 font-mono truncate max-w-[280px]">
              {fileName}
            </span>
          )}
          <span className="px-2 py-0.5 bg-white border border-stone-200 text-[#8c3f23] text-[10px] font-mono font-semibold rounded">
            {mode === 'static' ? 'Draw.io Static Viewer' : 'Draw.io Embed iFrame'}
          </span>
          <span className="hidden md:inline text-[11px] text-stone-500">
            {mode === 'static'
              ? 'Multi-Page • Zoom • Layers'
              : 'Interactive diagrams.net Canvas'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              initHandledRef.current = false;
              setMode(mode === 'static' ? 'iframe' : 'static');
            }}
            className="px-2.5 py-1 bg-white text-stone-700 hover:bg-stone-100 rounded text-[11px] font-semibold transition-colors border border-stone-300 cursor-pointer"
            title="Toggle between Static Viewer and Embed iFrame"
          >
            {mode === 'static' ? 'Switch to Embed iFrame' : 'Switch to Static Viewer'}
          </button>

          <button
            type="button"
            onClick={onDownload}
            className="px-2.5 py-1 bg-white text-stone-700 hover:bg-stone-100 rounded text-[11px] font-semibold transition-colors border border-stone-300 flex items-center gap-1 cursor-pointer"
            title="Download .drawio file"
          >
            <span className="material-symbols-outlined text-[14px]">download</span>
            <span className="hidden sm:inline">Download</span>
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen((prev) => !prev)}
            className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors flex items-center gap-1 cursor-pointer ${
              isFullscreen
                ? 'bg-[#8c3f23] text-white hover:bg-[#71311a]'
                : 'bg-stone-900 text-white hover:bg-stone-800'
            }`}
            title={isFullscreen ? 'Exit Full Screen (Esc)' : 'Open Diagram Full Screen'}
          >
            <span className="material-symbols-outlined text-[15px]">
              {isFullscreen ? 'fullscreen_exit' : 'fullscreen'}
            </span>
            <span>{isFullscreen ? 'Exit Full Screen' : 'Full Screen'}</span>
          </button>
        </div>
      </div>

      {/* Edge-to-Edge Main Renderer Container */}
      <div className="flex-1 bg-white overflow-hidden relative min-h-0 flex flex-col">
        {loading ? (
          <div className="absolute inset-0 bg-white z-20 flex flex-col items-center justify-center gap-2">
            <div className="w-8 h-8 border-3 border-[#8c3f23] border-t-transparent rounded-full animate-spin" />
            <span className="text-xs font-bold text-[#1c1917]">Loading Draw.io XML...</span>
          </div>
        ) : mode === 'static' ? (
          <div
            ref={containerRef}
            className="w-full h-full flex-1 overflow-auto min-h-0"
          />
        ) : (
          <iframe
            ref={iframeRef}
            src="https://embed.diagrams.net/?embed=1&proto=json&spin=1&modified=0&nav=1"
            className="w-full h-full border-0 flex-1 min-h-0"
            title={`Draw.io Embed - ${fileName}`}
            allow="fullscreen"
          />
        )}
      </div>
    </div>
  );
}
