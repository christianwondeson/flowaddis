'use client';

import { useEffect, useState } from 'react';
import { getPublicEtbPerUsd } from '@/lib/etb-usd';

type FxState = {
    etbPerUsd: number;
    source: string;
    loading: boolean;
};

let cached: { etbPerUsd: number; source: string; at: number } | null = null;
let inflight: Promise<{ etbPerUsd: number; source: string }> | null = null;
const CACHE_MS = 5 * 60 * 1000;
const FALLBACK_RETRY_MS = 30 * 1000;

async function loadSharedFx(): Promise<{ etbPerUsd: number; source: string }> {
    const now = Date.now();
    const ttl = cached?.source === 'env_fallback' ? FALLBACK_RETRY_MS : CACHE_MS;
    if (cached && now - cached.at < ttl) {
        return { etbPerUsd: cached.etbPerUsd, source: cached.source };
    }
    if (inflight) return inflight;

    inflight = (async () => {
        try {
            const res = await fetch('/api/fx/etb-usd', { cache: 'no-store' });
            const data = await res.json();
            const rate = Number(data?.etbPerUsd);
            if (Number.isFinite(rate) && rate > 0) {
                const source = String(data?.source || 'open_er_api');
                cached = { etbPerUsd: rate, source, at: Date.now() };
                return { etbPerUsd: rate, source };
            }
        } catch {
            /* fallback below */
        }
        const fb = getPublicEtbPerUsd();
        cached = { etbPerUsd: fb, source: 'env_fallback', at: Date.now() };
        return { etbPerUsd: fb, source: 'env_fallback' };
    })().finally(() => {
        inflight = null;
    });

    return inflight;
}

/**
 * Live ETB per USD for converting USD listing prices to ETB display and vice-versa.
 */
export function useEtbUsdRate(): FxState {
    const [state, setState] = useState<FxState>({
        etbPerUsd: cached?.etbPerUsd ?? getPublicEtbPerUsd(),
        source: cached?.source ?? 'env_fallback',
        loading: !cached,
    });

    useEffect(() => {
        let cancelled = false;
        void loadSharedFx().then((res) => {
            if (!cancelled) {
                setState({
                    etbPerUsd: res.etbPerUsd,
                    source: res.source,
                    loading: false,
                });
            }
        });
        return () => {
            cancelled = true;
        };
    }, []);

    return state;
}
