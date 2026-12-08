'use client';

/**
 * ============================================================================
 * EKMS Enterprise 3-Tier Multi-Level Asset Caching Engine
 * ============================================================================
 *
 * Architecture:
 * - Tier 1 (L1): In-Memory RAM Cache (Sub-millisecond Map lookup)
 * - Tier 2 (L2): Local Browser CacheStorage (Persistent local disk cache)
 * - Tier 3 (L3): Cloud CDN Edge / Supabase Storage / Local App Server (/api/*)
 *
 * Freshness & Stale-While-Revalidate:
 * - Every cached entry records upstream ETag, Last-Modified, Content-Length, and
 *   optional Postgres `cacheToken` (`updated_at`).
 * - When L1 or L2 hits, a lightweight background `HEAD` check verifies if the
 *   upstream file changed; if modified, it fetches the latest binary (`no-store`),
 *   updates L1 + L2, and invokes `onUpdateAvailable`.
 */

export type CacheSourceLabel =
  | 'Local Memory (L1 RAM)'
  | 'Local Browser Cache (L2 CacheStorage)'
  | 'Cloud CDN Edge (L3 Cache Hit)'
  | 'Supabase Direct Storage (L3 Origin)'
  | 'Local App Server (/api)'
  | 'Built-in Fallback Data';

export interface CachedAssetResult {
  dataUrl: string;
  text?: string;
  blob: Blob;
  source: CacheSourceLabel;
  tier: 'L1' | 'L2' | 'L3' | 'Fallback';
  latencyMs: number;
  cacheHit: boolean;
  sizeBytes: number;
  etag?: string;
  lastModified?: string;
}

interface L1CacheEntry {
  dataUrl: string;
  text?: string;
  blob: Blob;
  sizeBytes: number;
  timestamp: number;
  version?: string;
  etag?: string;
  lastModified?: string;
  contentLength?: number;
}

const L1_RAM_CACHE = new Map<string, L1CacheEntry>();
const CACHE_NAME_L2 = 'ekms-asset-cache-v3';
const INFLIGHT_REVALIDATIONS = new Set<string>();

export function getAssetCacheKey(
  projectId: string,
  fileName: string,
  version = 'v1.0',
  cacheToken?: string
): string {
  const cleanProj = (projectId || 'default').toLowerCase().trim();
  const cleanName = (fileName || 'unnamed').toLowerCase().trim();
  const tokenPart = cacheToken ? `&t=${encodeURIComponent(cacheToken)}` : '';
  return `ekms://${cleanProj}/${cleanName}?v=${encodeURIComponent(version)}${tokenPart}`;
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(blob);
  });
}

async function decodeAssetBlob(
  blob: Blob,
  rendererType?: string
): Promise<{ dataUrl: string; text?: string }> {
  if (
    rendererType === 'drawio' ||
    rendererType === 'markdown' ||
    rendererType === 'text' ||
    rendererType === 'plantuml'
  ) {
    const text = await blob.text();
    const dataUrl = `data:text/plain;charset=utf-8,${encodeURIComponent(text)}`;
    return { dataUrl, text };
  }
  const dataUrl = await blobToDataUrl(blob);
  return { dataUrl };
}

export function getFromL1(cacheKey: string): { entry: L1CacheEntry; latencyMs: number } | null {
  const t0 = performance.now();
  const entry = L1_RAM_CACHE.get(cacheKey);
  if (entry) {
    const latencyMs = Number((performance.now() - t0).toFixed(2));
    return { entry, latencyMs: Math.max(0.1, latencyMs) };
  }
  return null;
}

export function saveToL1(cacheKey: string, entry: L1CacheEntry): void {
  if (L1_RAM_CACHE.size > 50) {
    const firstKey = L1_RAM_CACHE.keys().next().value;
    if (firstKey) L1_RAM_CACHE.delete(firstKey);
  }
  L1_RAM_CACHE.set(cacheKey, entry);
}

export async function getFromL2(cacheKey: string): Promise<{
  blob: Blob;
  latencyMs: number;
  etag?: string;
  lastModified?: string;
  contentLength?: number;
} | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;

  try {
    const t0 = performance.now();
    const cache = await window.caches.open(CACHE_NAME_L2);
    const reqUrl = `https://ekms.internal/cache/${encodeURIComponent(cacheKey)}`;
    const matchedResponse = await cache.match(reqUrl);

    if (matchedResponse) {
      const blob = await matchedResponse.blob();
      const latencyMs = Number((performance.now() - t0).toFixed(2));
      const lenHeader = matchedResponse.headers.get('X-EKMS-Upstream-Length');
      return {
        blob,
        latencyMs: Math.max(0.5, latencyMs),
        etag: matchedResponse.headers.get('X-EKMS-Upstream-ETag') || undefined,
        lastModified: matchedResponse.headers.get('X-EKMS-Upstream-LastModified') || undefined,
        contentLength: lenHeader ? Number(lenHeader) : blob.size,
      };
    }
  } catch (err) {
    console.warn('[AssetCacheEngine] L2 CacheStorage read error:', err);
  }

  return null;
}

export async function saveToL2(
  cacheKey: string,
  blob: Blob,
  mimeType: string,
  validators?: { etag?: string; lastModified?: string; contentLength?: number }
): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;

  try {
    const cache = await window.caches.open(CACHE_NAME_L2);
    const reqUrl = `https://ekms.internal/cache/${encodeURIComponent(cacheKey)}`;
    const headers: Record<string, string> = {
      'Content-Type': mimeType || blob.type || 'application/octet-stream',
      'Content-Length': String(blob.size),
      'X-EKMS-Cached-At': new Date().toISOString(),
    };
    if (validators?.etag) headers['X-EKMS-Upstream-ETag'] = validators.etag;
    if (validators?.lastModified) headers['X-EKMS-Upstream-LastModified'] = validators.lastModified;
    if (validators?.contentLength !== undefined) {
      headers['X-EKMS-Upstream-Length'] = String(validators.contentLength);
    }

    const response = new Response(blob, { headers });
    await cache.put(reqUrl, response);
  } catch (err) {
    console.warn('[AssetCacheEngine] L2 CacheStorage write error:', err);
  }
}

async function fetchFromNetworkAndStore(params: {
  cacheKey: string;
  projectId: string;
  fileName: string;
  version: string;
  storagePublicUrl: string;
  rendererType?: string;
  bypassBrowserHttpCache?: boolean;
}): Promise<CachedAssetResult> {
  const {
    cacheKey,
    projectId,
    fileName,
    version,
    storagePublicUrl,
    rendererType,
    bypassBrowserHttpCache,
  } = params;
  const t0 = performance.now();

  const res = await fetch(storagePublicUrl, {
    cache: bypassBrowserHttpCache ? 'no-store' : 'no-cache',
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch asset from cloud storage (Status: ${res.status})`);
  }

  const duration = Number((performance.now() - t0).toFixed(2));
  const blob = await res.blob();
  const isLocalApi = storagePublicUrl.startsWith('/');
  const cfCache =
    res.headers.get('cf-cache-status')?.toUpperCase() ||
    res.headers.get('x-cache')?.toUpperCase() ||
    '';
  const isCdnHit = !isLocalApi && (cfCache === 'HIT' || cfCache.startsWith('HIT'));

  const resultSource: CacheSourceLabel = isLocalApi
    ? 'Local App Server (/api)'
    : isCdnHit
    ? 'Cloud CDN Edge (L3 Cache Hit)'
    : 'Supabase Direct Storage (L3 Origin)';

  const etag = res.headers.get('etag') || undefined;
  const lastModified = res.headers.get('last-modified') || undefined;
  const rawLen = res.headers.get('content-length');
  const contentLength = rawLen ? Number(rawLen) : blob.size;

  const { dataUrl, text } = await decodeAssetBlob(blob, rendererType);

  await invalidateAssetCache(projectId, fileName, version);
  const entry: L1CacheEntry = {
    dataUrl,
    text,
    blob,
    sizeBytes: blob.size,
    timestamp: Date.now(),
    version,
    etag,
    lastModified,
    contentLength,
  };
  saveToL1(cacheKey, entry);
  await saveToL2(cacheKey, blob, res.headers.get('content-type') || blob.type, {
    etag,
    lastModified,
    contentLength,
  });

  return {
    dataUrl,
    text,
    blob,
    source: resultSource,
    tier: 'L3',
    latencyMs: Math.max(1, duration),
    cacheHit: isCdnHit,
    sizeBytes: blob.size,
    etag,
    lastModified,
  };
}

function triggerBackgroundRevalidation(params: {
  cacheKey: string;
  projectId: string;
  fileName: string;
  version: string;
  storagePublicUrl: string;
  rendererType?: string;
  cachedMeta: {
    etag?: string;
    lastModified?: string;
    contentLength?: number;
    sizeBytes: number;
  };
  onUpdateAvailable: (fresh: CachedAssetResult) => void;
}) {
  const {
    cacheKey,
    projectId,
    fileName,
    version,
    storagePublicUrl,
    rendererType,
    cachedMeta,
    onUpdateAvailable,
  } = params;

  if (!storagePublicUrl || INFLIGHT_REVALIDATIONS.has(cacheKey)) return;
  INFLIGHT_REVALIDATIONS.add(cacheKey);

  void (async () => {
    try {
      const headRes = await fetch(storagePublicUrl, {
        method: 'HEAD',
        cache: 'no-cache',
      });
      if (!headRes.ok) return;

      const remoteEtag = headRes.headers.get('etag') || undefined;
      const remoteLastMod = headRes.headers.get('last-modified') || undefined;
      const rawLen = headRes.headers.get('content-length');
      const remoteLen = rawLen ? Number(rawLen) : undefined;

      const etagChanged = Boolean(
        remoteEtag && cachedMeta.etag && remoteEtag !== cachedMeta.etag
      );
      const lastModChanged = Boolean(
        remoteLastMod && cachedMeta.lastModified && remoteLastMod !== cachedMeta.lastModified
      );
      const lengthChanged = Boolean(
        remoteLen !== undefined && remoteLen > 0 && remoteLen !== (cachedMeta.contentLength ?? cachedMeta.sizeBytes)
      );

      if (etagChanged || lastModChanged || lengthChanged) {
        const fresh = await fetchFromNetworkAndStore({
          cacheKey,
          projectId,
          fileName,
          version,
          storagePublicUrl,
          rendererType,
          bypassBrowserHttpCache: true,
        });
        onUpdateAvailable(fresh);
      }
    } catch {
      // Offline or HEAD unsupported: keep serving cached copy silently
    } finally {
      INFLIGHT_REVALIDATIONS.delete(cacheKey);
    }
  })();
}

/**
 * Master 3-Tier Multi-Level Asset Fetcher with Upstream Freshness Verification.
 */
export async function fetchAssetWith3TierCache(params: {
  projectId: string;
  fileName: string;
  version?: string;
  cacheToken?: string;
  storagePublicUrl: string;
  rendererType?: string;
  fallbackContent?: string;
  forceRefresh?: boolean;
  onUpdateAvailable?: (fresh: CachedAssetResult) => void;
}): Promise<CachedAssetResult> {
  const {
    projectId,
    fileName,
    version = 'v1.0',
    cacheToken,
    storagePublicUrl,
    rendererType,
    fallbackContent,
    forceRefresh = false,
    onUpdateAvailable,
  } = params;
  const cacheKey = getAssetCacheKey(projectId, fileName, version, cacheToken);

  if (!forceRefresh) {
    // ── TIER 1: L1 In-Memory RAM Cache ──────────────────────────────────────
    const l1Hit = getFromL1(cacheKey);
    if (l1Hit) {
      if (onUpdateAvailable) {
        triggerBackgroundRevalidation({
          cacheKey,
          projectId,
          fileName,
          version,
          storagePublicUrl,
          rendererType,
          cachedMeta: {
            etag: l1Hit.entry.etag,
            lastModified: l1Hit.entry.lastModified,
            contentLength: l1Hit.entry.contentLength,
            sizeBytes: l1Hit.entry.sizeBytes,
          },
          onUpdateAvailable,
        });
      }
      return {
        dataUrl: l1Hit.entry.dataUrl,
        text: l1Hit.entry.text,
        blob: l1Hit.entry.blob,
        source: 'Local Memory (L1 RAM)',
        tier: 'L1',
        latencyMs: l1Hit.latencyMs,
        cacheHit: true,
        sizeBytes: l1Hit.entry.sizeBytes,
        etag: l1Hit.entry.etag,
        lastModified: l1Hit.entry.lastModified,
      };
    }

    // ── TIER 2: L2 Browser CacheStorage ─────────────────────────────────────
    const l2Hit = await getFromL2(cacheKey);
    if (l2Hit) {
      const { blob, latencyMs, etag, lastModified, contentLength } = l2Hit;
      const { dataUrl, text } = await decodeAssetBlob(blob, rendererType);

      saveToL1(cacheKey, {
        dataUrl,
        text,
        blob,
        sizeBytes: blob.size,
        timestamp: Date.now(),
        version,
        etag,
        lastModified,
        contentLength,
      });

      if (onUpdateAvailable) {
        triggerBackgroundRevalidation({
          cacheKey,
          projectId,
          fileName,
          version,
          storagePublicUrl,
          rendererType,
          cachedMeta: {
            etag,
            lastModified,
            contentLength,
            sizeBytes: blob.size,
          },
          onUpdateAvailable,
        });
      }

      return {
        dataUrl,
        text,
        blob,
        source: 'Local Browser Cache (L2 CacheStorage)',
        tier: 'L2',
        latencyMs,
        cacheHit: true,
        sizeBytes: blob.size,
        etag,
        lastModified,
      };
    }
  }

  // ── TIER 3: Edge CDN / Supabase Storage / Local App Server ─────────────────
  try {
    return await fetchFromNetworkAndStore({
      cacheKey,
      projectId,
      fileName,
      version,
      storagePublicUrl,
      rendererType,
      bypassBrowserHttpCache: forceRefresh,
    });
  } catch (err) {
    if (fallbackContent) {
      const blob = new Blob([fallbackContent], { type: 'text/plain;charset=utf-8' });
      const dataUrl = `data:text/plain;charset=utf-8,${encodeURIComponent(fallbackContent)}`;
      return {
        dataUrl,
        text: fallbackContent,
        blob,
        source: 'Built-in Fallback Data',
        tier: 'Fallback',
        latencyMs: 0,
        cacheHit: false,
        sizeBytes: blob.size,
      };
    }
    throw err;
  }
}

/**
 * Writes a newly uploaded/updated Blob directly into L1 and L2 (after purging stale entries)
 * so the latest asset is cached immediately.
 */
export async function primeAssetCache(params: {
  projectId: string;
  fileName: string;
  version?: string;
  cacheToken?: string;
  blob: Blob;
  rendererType?: string;
}): Promise<void> {
  const { projectId, fileName, version = 'v1.0', cacheToken, blob, rendererType } = params;
  await invalidateAssetCache(projectId, fileName, version);
  const cacheKey = getAssetCacheKey(projectId, fileName, version, cacheToken);
  const { dataUrl, text } = await decodeAssetBlob(blob, rendererType);

  saveToL1(cacheKey, {
    dataUrl,
    text,
    blob,
    sizeBytes: blob.size,
    timestamp: Date.now(),
    version,
    contentLength: blob.size,
  });
  await saveToL2(cacheKey, blob, blob.type || 'application/octet-stream', {
    contentLength: blob.size,
  });
}

/**
 * Clears all matching entries for a given project+file across L1 and L2 (regardless of cacheToken).
 */
export async function invalidateAssetCache(
  projectId: string,
  fileName: string,
  version = 'v1.0'
): Promise<void> {
  const prefix = getAssetCacheKey(projectId, fileName, version).toLowerCase();

  for (const key of Array.from(L1_RAM_CACHE.keys())) {
    if (key.toLowerCase().startsWith(prefix)) {
      L1_RAM_CACHE.delete(key);
    }
  }

  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await window.caches.open(CACHE_NAME_L2);
      const encodedPrefix = `https://ekms.internal/cache/${encodeURIComponent(prefix)}`.toLowerCase();
      const requests = await cache.keys();
      await Promise.all(
        requests
          .filter((req) => req.url.toLowerCase().startsWith(encodedPrefix))
          .map((req) => cache.delete(req))
      );
    } catch (err) {
      console.warn('[AssetCacheEngine] Cache delete error:', err);
    }
  }
}

export async function purgeAllAssetCaches(): Promise<void> {
  L1_RAM_CACHE.clear();
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      await window.caches.delete(CACHE_NAME_L2);
    } catch (err) {
      console.warn('[AssetCacheEngine] Failed to purge L2 cache:', err);
    }
  }
}

export async function getCacheDiagnostics(): Promise<{
  l1Count: number;
  l2Count: number;
  l1Keys: string[];
}> {
  const l1Keys = Array.from(L1_RAM_CACHE.keys());
  let l2Count = 0;

  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await window.caches.open(CACHE_NAME_L2);
      const keys = await cache.keys();
      l2Count = keys.length;
    } catch {
      // Ignore
    }
  }

  return {
    l1Count: L1_RAM_CACHE.size,
    l2Count,
    l1Keys,
  };
}
