import axios from 'axios';
import { NextResponse } from 'next/server';
import { getApiHeaders, rapidApiMissingResponse } from '@/lib/api-config';

type CacheEntry = {
    data: unknown;
    freshUntil: number;
    staleUntil: number;
};

const MAX_CACHE_ENTRIES = 400;
const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<unknown>>();
const RETRYABLE_UPSTREAM = new Set([408, 429, 500, 502, 503, 504]);

function pruneCache(now: number) {
    if (cache.size < MAX_CACHE_ENTRIES) return;
    for (const [k, entry] of cache) {
        if (now > entry.staleUntil) cache.delete(k);
    }
    while (cache.size >= MAX_CACHE_ENTRIES) {
        const oldest = cache.keys().next().value;
        if (!oldest) break;
        cache.delete(oldest);
    }
}

export interface RapidApiProxyOptions {
    url: string;
    params: Record<string, string>;
    cacheKey: string;
    freshTtlMs?: number;
    staleTtlMs?: number;
    errorMessage?: string;
}

/**
 * Shared RapidAPI GET proxy with missing-key guard, in-flight coalescing,
 * transient retry, bounded fresh + stale caching, and accurate upstream status codes.
 */
export async function proxyRapidApiHotelGet(options: RapidApiProxyOptions): Promise<NextResponse> {
    const missing = rapidApiMissingResponse();
    if (missing) return missing;

    const {
        url,
        params,
        cacheKey,
        freshTtlMs = 3 * 60 * 1000,
        staleTtlMs = 15 * 60 * 1000,
        errorMessage = 'Failed to fetch hotel provider data',
    } = options;

    const now = Date.now();
    const existing = cache.get(cacheKey);
    if (existing && now < existing.freshUntil) {
        return NextResponse.json(existing.data);
    }

    let reqPromise = inflight.get(cacheKey);
    if (!reqPromise) {
        reqPromise = (async () => {
            let lastErr: unknown;
            for (let attempt = 0; attempt < 2; attempt++) {
                try {
                    const response = await axios.get(url, {
                        params,
                        headers: getApiHeaders(),
                        timeout: 8000,
                    });
                    const t = Date.now();
                    pruneCache(t);
                    cache.set(cacheKey, {
                        data: response.data,
                        freshUntil: t + freshTtlMs,
                        staleUntil: t + staleTtlMs,
                    });
                    return response.data;
                } catch (err: unknown) {
                    lastErr = err;
                    const status = (err as { response?: { status?: number } })?.response?.status;
                    if (attempt === 0 && (status == null || RETRYABLE_UPSTREAM.has(status))) {
                        await new Promise((r) => setTimeout(r, 350));
                        continue;
                    }
                    throw err;
                }
            }
            throw lastErr;
        })().finally(() => {
            inflight.delete(cacheKey);
        });
        inflight.set(cacheKey, reqPromise);
    }

    try {
        const data = await reqPromise;
        return NextResponse.json(data);
    } catch (err: unknown) {
        if (existing && Date.now() < existing.staleUntil) {
            return NextResponse.json(existing.data, {
                headers: { 'X-BookAddis-Cache': 'stale-fallback' },
            });
        }
        const upstreamStatus = (err as { response?: { status?: number } })?.response?.status;
        const message = err instanceof Error ? err.message : String(err);
        console.error(`${errorMessage} (${cacheKey}):`, upstreamStatus ?? 'network', message);
        const status =
            upstreamStatus && upstreamStatus >= 400 && upstreamStatus < 600
                ? upstreamStatus === 401 || upstreamStatus === 403
                    ? 502
                    : upstreamStatus
                : 502;
        return NextResponse.json({ error: errorMessage, upstreamStatus }, { status });
    }
}

/**
 * Reusable cached JSON fetcher for RapidAPI GET requests (used by hotel search & location lookup).
 * Coalesces concurrent requests for the same key and uses bounded fresh + stale caching.
 */
export async function fetchRapidApiJsonCached<T = Record<string, unknown>>(
    options: RapidApiProxyOptions & { timeoutMs?: number },
): Promise<T> {
    const keyErr = rapidApiMissingResponse(options.errorMessage || 'Hotel search');
    if (keyErr) {
        throw new Error('RAPIDAPI_KEY_MISSING');
    }

    const {
        url,
        params,
        cacheKey,
        freshTtlMs = 90_000,
        staleTtlMs = 10 * 60_000,
        timeoutMs = 10_000,
    } = options;

    const now = Date.now();
    const existing = cache.get(cacheKey);
    if (existing && now < existing.freshUntil) {
        return existing.data as T;
    }

    let reqPromise = inflight.get(cacheKey);
    if (!reqPromise) {
        reqPromise = (async () => {
            let lastErr: unknown;
            for (let attempt = 0; attempt < 2; attempt++) {
                try {
                    const response = await axios.get(url, {
                        params,
                        headers: getApiHeaders(),
                        timeout: timeoutMs,
                    });
                    const t = Date.now();
                    pruneCache(t);
                    cache.set(cacheKey, {
                        data: response.data,
                        freshUntil: t + freshTtlMs,
                        staleUntil: t + staleTtlMs,
                    });
                    return response.data;
                } catch (err: unknown) {
                    lastErr = err;
                    const status = (err as { response?: { status?: number } })?.response?.status;
                    if (attempt === 0 && (status == null || RETRYABLE_UPSTREAM.has(status))) {
                        await new Promise((r) => setTimeout(r, 350));
                        continue;
                    }
                    throw err;
                }
            }
            throw lastErr;
        })().finally(() => {
            inflight.delete(cacheKey);
        });
        inflight.set(cacheKey, reqPromise);
    }

    try {
        return (await reqPromise) as T;
    } catch (err) {
        if (existing && Date.now() < existing.staleUntil) {
            return existing.data as T;
        }
        throw err;
    }
}
