/**
 * Request/response normalization and error classification helpers for
 * Booking.com RapidAPI v1 `/v1/flights/offer-details`.
 */

import {
    extractMoneyUnits,
    type NormalizedFareSummary,
    type RapidApiFlightOfferDetail,
} from './booking-com-v1';

/** Detect Booking.com v1 expired-search-token error from `/v1/flights/offer-details`. */
export function isOfferExpiredUpstreamError(payload: unknown): boolean {
    if (!payload || typeof payload !== 'object') return false;
    const detail = (payload as { detail?: unknown }).detail;
    return typeof detail === 'string' && detail.includes('SEARCH_GETFLIGHTDETAILS_EXPIRED');
}

/** Extract fare summary totals and tax/discount amounts from a v1 offer-details response. */
export function extractFlightFareSummary(
    detail: RapidApiFlightOfferDetail | null | undefined,
    fallbackCurrency: string = 'USD',
): NormalizedFareSummary {
    const pb = detail?.priceBreakdown;
    const totalMoney = pb?.total || detail?.unifiedPriceBreakdown?.price;
    const currencyCode = (totalMoney?.currencyCode || fallbackCurrency || 'USD').toUpperCase();
    const total = extractMoneyUnits(totalMoney);
    const baseFare = extractMoneyUnits(pb?.baseFare);
    const tax = extractMoneyUnits(pb?.tax);
    const fee = extractMoneyUnits(pb?.fee);
    const explicitDiscount = Math.abs(extractMoneyUnits(pb?.discount));
    const marginPlusTaxAndBase = baseFare + tax + fee + extractMoneyUnits(pb?.bcomMargin);
    const inferredDeal =
        explicitDiscount > 0
            ? explicitDiscount
            : marginPlusTaxAndBase > total + 0.01
                ? Number((marginPlusTaxAndBase - total).toFixed(2))
                : 0;

    return {
        currencyCode,
        total,
        baseFare,
        tax,
        fee,
        discount: inferredDeal,
    };
}

/** Build a normalized flight-detail payload preserving raw segment fields plus fare/baggage summaries. */
export function normalizeFlightDetailResponse(
    rawPayload: RapidApiFlightOfferDetail | { data?: RapidApiFlightOfferDetail } | null | undefined,
    fallbackCurrency: string = 'USD',
) {
    if (!rawPayload || typeof rawPayload !== 'object') return null;
    const candidate =
        'data' in rawPayload && rawPayload.data && typeof rawPayload.data === 'object'
            ? rawPayload.data
            : (rawPayload as RapidApiFlightOfferDetail);

    const fareSummary = extractFlightFareSummary(candidate, fallbackCurrency);
    const baggageSegments = Array.isArray(candidate.includedProducts?.segments)
        ? candidate.includedProducts.segments
        : [];
    const baggagePolicies = Array.isArray(candidate.baggagePolicies)
        ? candidate.baggagePolicies.filter((p) => Boolean(p?.url || p?.name))
        : [];

    return {
        ...candidate,
        fareSummary,
        baggageSegments,
        baggagePolicies,
    };
}
