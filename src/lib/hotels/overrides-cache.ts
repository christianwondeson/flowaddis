import { getSafeBackendBaseUrl } from '@/lib/safe-backend-url';
import type {
    PublicHotelRateOverrideItem,
    PublicHotelRateOverridesMap,
} from '@/lib/hotels/hotel-pricing-normalize';

const COMPACT_FRESH_MS = 60_000;
const COMPACT_STALE_MS = 30 * 60_000;
const SINGLE_FRESH_MS = 60_000;
const SINGLE_STALE_MS = 30 * 60_000;
const MAX_SINGLE_ENTRIES = 350;
const BACKEND_TIMEOUT_MS = 850;

let compactCache: {
    data: PublicHotelRateOverridesMap;
    freshUntil: number;
    staleUntil: number;
} | null = null;
let compactInflight: Promise<PublicHotelRateOverridesMap> | null = null;

const singleHotelCache = new Map<
    string,
    { data: PublicHotelRateOverrideItem | null; freshUntil: number; staleUntil: number }
>();
const singleHotelInflight = new Map<string, Promise<PublicHotelRateOverrideItem | null>>();

function pruneSingleCache(now: number) {
    if (singleHotelCache.size < MAX_SINGLE_ENTRIES) return;
    for (const [k, entry] of singleHotelCache) {
        if (now > entry.staleUntil) singleHotelCache.delete(k);
    }
    while (singleHotelCache.size >= MAX_SINGLE_ENTRIES) {
        const oldest = singleHotelCache.keys().next().value;
        if (!oldest) break;
        singleHotelCache.delete(oldest);
    }
}

/**
 * High-concurrency Stale-While-Revalidate cache for compact hotel search overrides.
 * Never blocks guest search on backend DB latency; coalesces concurrent refreshes.
 */
export async function getCachedCompactOverridesMap(): Promise<PublicHotelRateOverridesMap> {
    const now = Date.now();
    if (compactCache && now < compactCache.freshUntil) {
        return compactCache.data;
    }

    const fetchLatest = async (): Promise<PublicHotelRateOverridesMap> => {
        if (compactInflight) return compactInflight;
        compactInflight = (async () => {
            try {
                const backend = getSafeBackendBaseUrl();
                const res = await fetch(
                    `${backend}/api/v1/hotels/rate-overrides?compact=1`,
                    {
                        cache: 'no-store',
                        signal: AbortSignal.timeout(BACKEND_TIMEOUT_MS),
                    },
                );
                if (!res.ok) {
                    throw new Error(`HTTP ${res.status}`);
                }
                const json = (await res.json().catch(() => null)) as
                    | PublicHotelRateOverridesMap
                    | null;
                const normalized: PublicHotelRateOverridesMap = {
                    byRapidApiId: json?.byRapidApiId || {},
                    byHotelId: json?.byHotelId || {},
                };
                const t = Date.now();
                compactCache = {
                    data: normalized,
                    freshUntil: t + COMPACT_FRESH_MS,
                    staleUntil: t + COMPACT_STALE_MS,
                };
                return normalized;
            } catch {
                if (compactCache && Date.now() < compactCache.staleUntil) {
                    return compactCache.data;
                }
                return { byRapidApiId: {}, byHotelId: {} };
            } finally {
                compactInflight = null;
            }
        })();
        return compactInflight;
    };

    if (compactCache && now < compactCache.staleUntil) {
        void fetchLatest();
        return compactCache.data;
    }

    return fetchLatest();
}

/**
 * Single-hotel cached lookup for room-list detail pages (avoids pulling all hotels' room JSONs).
 */
export async function getCachedSingleHotelOverride(
    hotelId: string,
): Promise<PublicHotelRateOverrideItem | null> {
    const key = String(hotelId || '').trim();
    if (!key) return null;
    const now = Date.now();
    const cached = singleHotelCache.get(key);
    if (cached && now < cached.freshUntil) {
        return cached.data;
    }

    const fetchOne = async (): Promise<PublicHotelRateOverrideItem | null> => {
        const existingInflight = singleHotelInflight.get(key);
        if (existingInflight) return existingInflight;

        const p = (async () => {
            try {
                const backend = getSafeBackendBaseUrl();
                const res = await fetch(
                    `${backend}/api/v1/hotels/rate-overrides/hotel/${encodeURIComponent(key)}`,
                    {
                        cache: 'no-store',
                        signal: AbortSignal.timeout(BACKEND_TIMEOUT_MS),
                    },
                );
                if (!res.ok) {
                    throw new Error(`HTTP ${res.status}`);
                }
                const data = (await res.json().catch(() => null)) as
                    | PublicHotelRateOverrideItem
                    | null;
                const t = Date.now();
                pruneSingleCache(t);
                singleHotelCache.set(key, {
                    data: data && data.id ? data : null,
                    freshUntil: t + SINGLE_FRESH_MS,
                    staleUntil: t + SINGLE_STALE_MS,
                });
                return data && data.id ? data : null;
            } catch {
                if (cached && Date.now() < cached.staleUntil) {
                    return cached.data;
                }
                return null;
            } finally {
                singleHotelInflight.delete(key);
            }
        })();
        singleHotelInflight.set(key, p);
        return p;
    };

    if (cached && now < cached.staleUntil) {
        void fetchOne();
        return cached.data;
    }

    return fetchOne();
}

/** Clears Next.js server-side override caches immediately after admin updates. */
export function invalidateServerOverridesCache(hotelIds?: Array<string | null | undefined>): void {
    compactCache = null;
    if (!hotelIds || hotelIds.length === 0) {
        singleHotelCache.clear();
        return;
    }
    for (const id of hotelIds) {
        if (id && id.trim()) {
            singleHotelCache.delete(id.trim());
        }
    }
}
