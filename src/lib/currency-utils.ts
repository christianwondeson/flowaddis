import { getPublicEtbPerUsd, usdToEtbDisplay } from '@/lib/etb-usd';
import { getSafeBackendBaseUrl } from '@/lib/safe-backend-url';

export type ServerEtbQuote = {
  etbPerUsd: number;
  source: string;
  fetchedAt: string;
};

const OPEN_ER_API_URL = 'https://open.er-api.com/v6/latest/USD';
const SERVER_FX_CACHE_MS = 10 * 60 * 1000;
let serverFxCache: { quote: ServerEtbQuote; expiresAt: number } | null = null;
let serverFxInflight: Promise<ServerEtbQuote> | null = null;

function parsePositiveRate(raw: unknown): number | null {
  const rate = Number(raw);
  return Number.isFinite(rate) && rate >= 1 && rate <= 10000 ? rate : null;
}

/**
 * Shared server-side ETB/USD resolver with short timeouts and live fallback:
 * 1) Nest `/api/v1/fx/etb-usd`
 * 2) Direct HTTPS `open.er-api.com/v6/latest/USD` (if Nest is slow/restarting)
 * 3) Public env fallback (`NEXT_PUBLIC_ETB_PER_USD` / `DEFAULT_ETB_PER_USD`)
 */
export async function fetchLiveEtbQuote(): Promise<ServerEtbQuote> {
  const now = Date.now();
  if (serverFxCache && serverFxCache.expiresAt > now) {
    return serverFxCache.quote;
  }
  if (serverFxInflight) {
    return serverFxInflight;
  }

  serverFxInflight = (async (): Promise<ServerEtbQuote> => {
    try {
      const backend = getSafeBackendBaseUrl();
      const res = await fetch(`${backend}/api/v1/fx/etb-usd`, {
        next: { revalidate: 300 },
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) {
        const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
        const rate = parsePositiveRate(data?.etbPerUsd);
        const source = typeof data?.source === 'string' ? data.source : 'live_fx';
        if (rate != null && source !== 'env_fallback') {
          const quote: ServerEtbQuote = {
            etbPerUsd: rate,
            source,
            fetchedAt:
              typeof data?.fetchedAt === 'string'
                ? data.fetchedAt
                : new Date().toISOString(),
          };
          serverFxCache = { quote, expiresAt: Date.now() + SERVER_FX_CACHE_MS };
          return quote;
        }
      }
    } catch {
      /* fall through to public HTTPS FX feed */
    }

    try {
      const erRes = await fetch(OPEN_ER_API_URL, {
        next: { revalidate: 900 },
        signal: AbortSignal.timeout(4000),
      });
      if (erRes.ok) {
        const erData = (await erRes.json().catch(() => null)) as {
          rates?: Record<string, unknown>;
          conversion_rates?: Record<string, unknown>;
        } | null;
        const rate =
          parsePositiveRate(erData?.conversion_rates?.ETB) ??
          parsePositiveRate(erData?.rates?.ETB);
        if (rate != null) {
          const quote: ServerEtbQuote = {
            etbPerUsd: Math.round(rate * 10000) / 10000,
            source: 'open_er_api',
            fetchedAt: new Date().toISOString(),
          };
          serverFxCache = { quote, expiresAt: Date.now() + SERVER_FX_CACHE_MS };
          return quote;
        }
      }
    } catch {
      /* fall through to env fallback */
    }

    const fallback: ServerEtbQuote = {
      etbPerUsd: getPublicEtbPerUsd(),
      source: 'env_fallback',
      fetchedAt: new Date().toISOString(),
    };
    serverFxCache = { quote: fallback, expiresAt: Date.now() + 60_000 };
    return fallback;
  })().finally(() => {
    serverFxInflight = null;
  });

  return serverFxInflight;
}

/** Fetch live ETB/USD from Nest FX / live fallback API. */
export async function fetchEtbPerUsd(): Promise<number> {
  const quote = await fetchLiveEtbQuote();
  return quote.etbPerUsd;
}

/** Convert USD-priced hotel listings (or RapidAPI scrapes) to ETB with live FX rate. */
export function convertRapidApiHotelToEtb(
  h: Record<string, unknown> & {
    inventory_source?: string;
    currency?: string;
    price?: number;
    originalPrice?: number;
  },
  etbPerUsd: number,
) {
  if (!h) return h;
  const rawCurrency = String(h.currency || '').trim().toUpperCase();
  const isUsdListing =
    h.inventory_source === 'rapidapi' || rawCurrency === 'USD';
  if (!isUsdListing) return h;
  const priceUsd = Number(h.price) || 0;
  const origUsd = Number(h.originalPrice) || 0;
  return {
    ...h,
    price_usd: priceUsd,
    original_price_usd: origUsd || undefined,
    price: usdToEtbDisplay(priceUsd, etbPerUsd),
    originalPrice: origUsd ? usdToEtbDisplay(origUsd, etbPerUsd) : undefined,
    currency: 'ETB',
    fx_etb_per_usd: etbPerUsd,
    // Preserve parsed tax-inclusion status from search extractor.
    priceIncludesTaxes:
      typeof h.priceIncludesTaxes === 'boolean' ? h.priceIncludesTaxes : false,
  };
}

export function nestCheckoutMoney(
  payload: Record<string, unknown>,
  fallbackAmount: number,
  fallbackCurrency: 'ETB' | 'USD',
): {
  amount: number;
  currency: 'ETB' | 'USD';
  paymentReference: string | null;
  bookingId: string | null;
} {
  const amountRaw = payload?.amount;
  const amount =
    typeof amountRaw === 'number' && Number.isFinite(amountRaw) && amountRaw > 0
      ? amountRaw
      : fallbackAmount;
  const cur = String(payload?.currency || fallbackCurrency).toUpperCase();
  const currency: 'ETB' | 'USD' = cur === 'USD' ? 'USD' : 'ETB';
  const paymentReference =
    typeof payload?.paymentReference === 'string'
      ? payload.paymentReference
      : typeof payload?.payNar === 'string'
        ? payload.payNar
        : null;
  const bookingId =
    typeof payload?.bookingId === 'string' ? payload.bookingId : null;
  return { amount, currency, paymentReference, bookingId };
}
