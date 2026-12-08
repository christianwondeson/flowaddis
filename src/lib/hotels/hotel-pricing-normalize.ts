import { etbToUsdDisplay, usdToEtbDisplay } from '@/lib/etb-usd';

export interface RoomRateOverrideRule {
    room_id?: string | null;
    room_name: string;
    bed_type?: string | null;
    verified_nightly_rate: number;
    base_nightly_rate?: number | null;
    currency: 'ETB' | 'USD';
    taxes_included: boolean;
    apply_et_vat_service?: boolean;
    override_enabled: boolean;
    rapidapi_nightly_etb?: number | null;
    drift_percent?: number | null;
    notes?: string | null;
}

export type OverrideFreshnessStatus = 'fresh' | 'aging' | 'stale' | 'unverified';

export interface PublicHotelRateOverrideItem {
    id: string;
    rapidapi_hotel_id: string | null;
    hotel_id: string | null;
    gds_hotel_id?: string | null;
    hotel_name: string;
    official_website_url: string | null;
    verified_nightly_etb: number;
    verified_currency: 'ETB' | 'USD';
    taxes_included: boolean;
    tax_policy?: string;
    room_overrides?: RoomRateOverrideRule[];
    parity_status: string;
    drift_percent: number | null;
    freshness_status?: OverrideFreshnessStatus;
    last_checked_at: string | null;
}

export interface PublicHotelRateOverridesMap {
    byRapidApiId: Record<string, PublicHotelRateOverrideItem>;
    byHotelId: Record<string, PublicHotelRateOverrideItem>;
}

/** Ethiopian checkout tax breakdown (10% Service Charge + 15% VAT on base+service = 1.265x). */
export function computeEthiopianHotelTaxBreakdown(
    baseAmount: number,
    applyVatAndService: boolean,
): {
    baseAmount: number;
    serviceChargeAmount: number;
    vatAmount: number;
    allInclusiveAmount: number;
} {
    if (!Number.isFinite(baseAmount) || baseAmount <= 0) {
        return { baseAmount: 0, serviceChargeAmount: 0, vatAmount: 0, allInclusiveAmount: 0 };
    }
    const cleanBase = Math.round(baseAmount * 100) / 100;
    if (!applyVatAndService) {
        return {
            baseAmount: cleanBase,
            serviceChargeAmount: 0,
            vatAmount: 0,
            allInclusiveAmount: cleanBase,
        };
    }
    const serviceCharge = Math.round(cleanBase * 0.1 * 100) / 100;
    const vat = Math.round((cleanBase + serviceCharge) * 0.15 * 100) / 100;
    const allInclusive = Math.round((cleanBase + serviceCharge + vat) * 100) / 100;
    return {
        baseAmount: cleanBase,
        serviceChargeAmount: serviceCharge,
        vatAmount: vat,
        allInclusiveAmount: allInclusive,
    };
}

/** Classify verification freshness label from ISO timestamp. */
export function getOverrideFreshness(
    lastCheckedAt?: string | null,
    nowMs = Date.now(),
): { status: OverrideFreshnessStatus; ageDays: number | null; label: string } {
    if (!lastCheckedAt) {
        return { status: 'unverified', ageDays: null, label: 'Unverified' };
    }
    const ts = Date.parse(lastCheckedAt);
    if (!Number.isFinite(ts)) {
        return { status: 'unverified', ageDays: null, label: 'Unverified' };
    }
    const ageDays = Math.max(0, Math.floor((nowMs - ts) / 86_400_000));
    const when = ageDays === 0 ? 'today' : ageDays === 1 ? '1d ago' : `${ageDays}d ago`;
    if (ageDays <= 3) {
        return { status: 'fresh', ageDays, label: `Checked ${when}` };
    }
    if (ageDays <= 7) {
        return { status: 'aging', ageDays, label: `Checked ${when}` };
    }
    return { status: 'stale', ageDays, label: `Needs re-check (${when})` };
}

/**
 * Distribute total adult count cleanly across `roomsCount` for Booking.com RapidAPI
 * `adults_number_by_rooms` (e.g., 4 adults across 2 rooms -> "2,2", 3 across 2 -> "2,1").
 */
export function distributeAdultsAcrossRooms(adults: number, roomsCount: number): string {
    const safeRooms = Math.max(1, Math.min(8, Math.floor(roomsCount) || 1));
    const safeAdults = Math.max(safeRooms, Math.floor(adults) || safeRooms);
    const base = Math.floor(safeAdults / safeRooms);
    const rem = safeAdults % safeRooms;
    return Array.from({ length: safeRooms }, (_, i) => String(base + (i < rem ? 1 : 0))).join(',');
}

/** Distribute children count across `roomsCount` for `children_number_by_rooms`. */
export function distributeChildrenAcrossRooms(children: number, roomsCount: number): string {
    const safeChildren = Math.max(0, Math.floor(children) || 0);
    if (safeChildren === 0) return '0';
    const safeRooms = Math.max(1, Math.min(8, Math.floor(roomsCount) || 1));
    const base = Math.floor(safeChildren / safeRooms);
    const rem = safeChildren % safeRooms;
    return Array.from({ length: safeRooms }, (_, i) => String(base + (i < rem ? 1 : 0))).join(',');
}

const ROOM_STOP_WORDS = new Set(['room', 'rooms', 'with', 'and', 'the', 'or', 'for', 'non', 'refundable', 'free', 'cancellation', 'breakfast', 'included', 'only', 'offer', 'special']);

function tokenizeRoomLabel(label: string): string[] {
    return label
        .toLowerCase()
        .replace(/[^a-z0-9\s]+/g, ' ')
        .split(/\s+/)
        .map((t) => t.trim())
        .filter((t) => t.length > 0 && !ROOM_STOP_WORDS.has(t));
}

export interface MatchedRoomRateOverride {
    rule: RoomRateOverrideRule;
    nightlyEtb: number;
    stayEtb: number;
    baseNightlyEtb: number | null;
    taxesIncluded: boolean;
    vatAndServiceApplied: boolean;
}

/**
 * Match an individual hotel room block against Super Admin's per-room verified rules.
 * Prefers exact RapidAPI `room_id`, then exact normalized name, then unambiguous token subset.
 */
export function matchRoomRateOverride(params: {
    roomId?: string | number | null;
    roomName?: string | null;
    bedConfiguration?: string | null;
    roomOverrides?: RoomRateOverrideRule[] | null;
    nights: number;
    selectedRoomsCount?: number;
    etbPerUsd: number;
}): MatchedRoomRateOverride | null {
    const rules = (params.roomOverrides || []).filter(
        (r) => r.override_enabled !== false && Number(r.verified_nightly_rate) > 0,
    );
    if (rules.length === 0) return null;

    const rid = params.roomId != null ? String(params.roomId).trim() : '';
    let matched: RoomRateOverrideRule | null =
        (rid ? rules.find((r) => String(r.room_id || '').trim() === rid) : undefined) ?? null;

    if (!matched && params.roomName) {
        const targetRaw = params.roomName.trim().toLowerCase();
        matched =
            rules.find((r) => r.room_name.trim().toLowerCase() === targetRaw) ?? null;

        if (!matched) {
            const targetTokens = tokenizeRoomLabel(
                [params.roomName, params.bedConfiguration].filter(Boolean).join(' '),
            );
            const targetNameTokens = new Set(tokenizeRoomLabel(params.roomName));
            if (targetNameTokens.size > 0 || targetTokens.length > 0) {
                let bestScore = 0;
                for (const r of rules) {
                    const ruleTokens = tokenizeRoomLabel(r.room_name);
                    if (ruleTokens.length === 0) continue;
                    const ruleAllInTarget = ruleTokens.every((tok) =>
                        targetNameTokens.has(tok),
                    );
                    if (ruleAllInTarget) {
                        const specificity = ruleTokens.length / Math.max(1, targetNameTokens.size);
                        if (specificity > bestScore) {
                            bestScore = specificity;
                            matched = r;
                        }
                    }
                }
            }
        }
    }

    if (!matched) return null;

    const rawNightly = Number(matched.verified_nightly_rate);
    const nightlyEtb =
        matched.currency === 'USD'
            ? usdToEtbDisplay(rawNightly, params.etbPerUsd)
            : Math.round(rawNightly * 100) / 100;
    const baseNightlyEtb =
        matched.base_nightly_rate != null && Number(matched.base_nightly_rate) > 0
            ? matched.currency === 'USD'
                ? usdToEtbDisplay(Number(matched.base_nightly_rate), params.etbPerUsd)
                : Math.round(Number(matched.base_nightly_rate) * 100) / 100
            : null;
    const safeNights = Math.max(1, Math.floor(params.nights) || 1);
    const safeRooms = Math.max(1, Math.floor(params.selectedRoomsCount ?? 1) || 1);
    const stayEtb = Math.round(nightlyEtb * safeNights * safeRooms * 100) / 100;

    return {
        rule: matched,
        nightlyEtb,
        stayEtb,
        baseNightlyEtb,
        taxesIncluded: Boolean(matched.taxes_included),
        vatAndServiceApplied: Boolean(matched.apply_et_vat_service),
    };
}

/** Calculate positive stay nights between YYYY-MM-DD dates (minimum 1). */
export function calculateStayNights(checkIn?: string | null, checkOut?: string | null): number {
    if (!checkIn || !checkOut) return 1;
    const inMs = Date.parse(`${String(checkIn).slice(0, 10)}T00:00:00Z`);
    const outMs = Date.parse(`${String(checkOut).slice(0, 10)}T00:00:00Z`);
    if (!Number.isFinite(inMs) || !Number.isFinite(outMs) || outMs <= inMs) return 1;
    return Math.max(1, Math.round((outMs - inMs) / 86_400_000));
}

function asRecord(val: unknown): Record<string, unknown> | null {
    return typeof val === 'object' && val !== null ? (val as Record<string, unknown>) : null;
}

/**
 * Extract accurate stay & nightly USD pricing from a RapidAPI Booking.com search item.
 * - Uses true stay/nightly figures instead of mixing them up.
 * - Preserves actual tax inclusion status instead of forcing `false`.
 * - Never fabricates fake `-20%` discounts or `1.2x` strikethroughs.
 */
export function extractRapidApiSearchPricing(
    item: Record<string, unknown>,
    nights: number,
    rooms: number = 1,
): {
    stayUsd: number;
    nightlyUsd: number;
    excludedTaxesUsd: number;
    originalStayUsd?: number;
    discountPercentage?: number;
    priceIncludesTaxes: boolean;
} {
    const safeNights = Math.max(1, Math.floor(nights) || 1);
    const safeRooms = Math.max(1, Math.floor(rooms) || 1);
    const pb = asRecord(item?.priceBreakdown) ?? asRecord(item?.composite_price_breakdown) ?? {};
    const grossPrice = asRecord(pb.grossPrice);
    const minTotalPrice = asRecord(item?.min_total_price);
    const grossPerNightObj = asRecord(pb.gross_amount_per_night);
    const excludedPrice = asRecord(pb.excludedPrice);
    const excludedTaxesObj = asRecord(pb.excluded_taxes_and_charges);
    const legacyPb = asRecord(item?.price_breakdown);
    const strikePrice = asRecord(pb.strikethroughPrice);
    const strikeNightObj = asRecord(pb.strikethrough_amount_per_night);

    const grossTotal = Number(grossPrice?.value ?? minTotalPrice?.value ?? 0) || 0;
    const grossPerNight = Number(grossPerNightObj?.value ?? 0) || 0;
    const excludedUsd =
        Number(
            excludedPrice?.value ??
                excludedTaxesObj?.value ??
                legacyPb?.excluded_amount ??
                0,
        ) || 0;

    let stayUsd = 0;
    let nightlyUsd = 0;

    if (grossTotal > 0) {
        stayUsd = Math.round(grossTotal * 100) / 100;
        nightlyUsd = Math.round((stayUsd / (safeNights * safeRooms)) * 100) / 100;
    } else if (grossPerNight > 0) {
        nightlyUsd = Math.round(grossPerNight * 100) / 100;
        stayUsd = Math.round(nightlyUsd * safeNights * safeRooms * 100) / 100;
    }

    const strikeTotalRaw = Number(strikePrice?.value ?? 0) || 0;
    const strikeNightRaw = Number(strikeNightObj?.value ?? 0) || 0;
    const candidateStrikeUsd =
        strikeTotalRaw > 0
            ? strikeTotalRaw
            : strikeNightRaw > 0
              ? strikeNightRaw * safeNights * safeRooms
              : 0;

    const hasRealDiscount = stayUsd > 0 && candidateStrikeUsd > stayUsd + 0.01;
    const originalStayUsd = hasRealDiscount
        ? Math.round(candidateStrikeUsd * 100) / 100
        : undefined;
    const discountPercentage =
        hasRealDiscount && originalStayUsd
            ? Math.max(1, Math.round(((originalStayUsd - stayUsd) / originalStayUsd) * 100))
            : undefined;

    const priceIncludesTaxes =
        stayUsd > 0 &&
        excludedUsd <= 0 &&
        (Boolean(grossPrice?.value) ||
            Boolean(grossPerNightObj?.value) ||
            Boolean(legacyPb?.all_inclusive_price));

    return {
        stayUsd,
        nightlyUsd,
        excludedTaxesUsd: Math.round(excludedUsd * 100) / 100,
        originalStayUsd,
        discountPercentage,
        priceIncludesTaxes,
    };
}

/** Convert ETB user filter thresholds into USD upstream hints for RapidAPI query params. */
export function convertEtbPriceRangeToUsd(
    minPriceEtb: string | null | undefined,
    maxPriceEtb: string | null | undefined,
    etbPerUsd: number,
): { minUsd?: string; maxUsd?: string } {
    const minN = minPriceEtb ? Number(minPriceEtb) : NaN;
    const maxN = maxPriceEtb ? Number(maxPriceEtb) : NaN;
    return {
        minUsd:
            Number.isFinite(minN) && minN > 0
                ? String(Math.floor(etbToUsdDisplay(minN, etbPerUsd)))
                : undefined,
        maxUsd:
            Number.isFinite(maxN) && maxN > 0
                ? String(Math.ceil(etbToUsdDisplay(maxN, etbPerUsd)))
                : undefined,
    };
}

/** Filter normalized hotel list consistently by ETB min/max card price. */
export function filterHotelsByEtbPrice<T extends { price?: number }>(
    hotels: T[],
    minPriceEtb?: string | number | null,
    maxPriceEtb?: string | number | null,
): T[] {
    const minN = minPriceEtb != null && minPriceEtb !== '' ? Number(minPriceEtb) : NaN;
    const maxN = maxPriceEtb != null && maxPriceEtb !== '' ? Number(maxPriceEtb) : NaN;
    const hasMin = Number.isFinite(minN) && minN > 0;
    const hasMax = Number.isFinite(maxN) && maxN > 0;
    if (!hasMin && !hasMax) return hotels;

    return hotels.filter((h) => {
        const p = Number(h.price ?? 0);
        if (hasMin && p < minN) return false;
        if (hasMax && p > maxN) return false;
        return true;
    });
}

/**
 * Apply a verified website/admin rate override to a matching hotel card so inaccurate
 * RapidAPI prices are replaced cleanly while retaining the original RapidAPI ETB figure.
 */
export function applyVerifiedHotelRateOverride<
    T extends Record<string, unknown> & { id?: string; price?: number; currency?: string },
>(
    hotel: T,
    overridesMap: PublicHotelRateOverridesMap | null | undefined,
    nights: number,
    rooms: number,
    etbPerUsd: number,
): T & {
    nightlyPrice?: number;
    nights?: number;
    priceIncludesTaxes?: boolean;
    priceSource?: 'bookaddis_direct' | 'pms_synced' | 'verified_website' | 'rapidapi_estimate';
    officialWebsiteUrl?: string | null;
    rapidApiPriceEtb?: number;
    rateDriftPercent?: number | null;
    freshnessStatus?: OverrideFreshnessStatus;
    lastCheckedAt?: string | null;
    verifiedRoomCount?: number;
} {
    const safeNights = Math.max(1, Math.floor(nights) || 1);
    const safeRooms = Math.max(1, Math.floor(rooms) || 1);
    const isDirect =
        hotel.inventory_source === 'bookaddis_direct' ||
        hotel.inventory_source === 'pms_synced';

    const hotelId = typeof hotel.id === 'string' ? hotel.id : '';
    const override =
        (hotelId
            ? overridesMap?.byHotelId?.[hotelId] || overridesMap?.byRapidApiId?.[hotelId]
            : undefined) || undefined;

    if (override && Number(override.verified_nightly_etb) > 0 && !isDirect) {
        const activeRooms = (override.room_overrides || []).filter(
            (r) => r.override_enabled !== false && Number(r.verified_nightly_rate) > 0,
        );
        const minRoomEtb =
            activeRooms.length > 0
                ? Math.min(
                      ...activeRooms.map((r) =>
                          r.currency === 'USD'
                              ? usdToEtbDisplay(Number(r.verified_nightly_rate), etbPerUsd)
                              : Math.round(Number(r.verified_nightly_rate) * 100) / 100,
                      ),
                  )
                : null;
        const hotelBaseEtb =
            override.verified_currency === 'USD'
                ? usdToEtbDisplay(Number(override.verified_nightly_etb), etbPerUsd)
                : Math.round(Number(override.verified_nightly_etb) * 100) / 100;
        const verifiedNightlyEtb =
            minRoomEtb != null && minRoomEtb > 0 ? minRoomEtb : hotelBaseEtb;
        const stayEtb =
            Math.round(verifiedNightlyEtb * safeNights * safeRooms * 100) / 100;
        const rapidApiPriceEtb =
            Number(hotel.price) > 0 ? Math.round(Number(hotel.price) * 100) / 100 : undefined;
        const freshness =
            override.freshness_status ?? getOverrideFreshness(override.last_checked_at).status;

        const out = {
            ...hotel,
            price: stayEtb,
            nightlyPrice: verifiedNightlyEtb,
            nights: safeNights,
            currency: 'ETB',
            priceIncludesTaxes: override.taxes_included,
            priceSource: 'verified_website' as const,
            officialWebsiteUrl: override.official_website_url,
            rapidApiPriceEtb,
            rateDriftPercent: override.drift_percent,
            freshnessStatus: freshness,
            lastCheckedAt: override.last_checked_at,
            verifiedRoomCount: activeRooms.length,
            originalPrice: undefined,
            discountPercentage: undefined,
        };
        return out as T & {
            nightlyPrice?: number;
            nights?: number;
            priceIncludesTaxes?: boolean;
            priceSource?:
                | 'bookaddis_direct'
                | 'pms_synced'
                | 'verified_website'
                | 'rapidapi_estimate';
            officialWebsiteUrl?: string | null;
            rapidApiPriceEtb?: number;
            rateDriftPercent?: number | null;
            freshnessStatus?: OverrideFreshnessStatus;
            lastCheckedAt?: string | null;
            verifiedRoomCount?: number;
        };
    }

    const curPrice = Number(hotel.price) || 0;
    const existingNightly = Number((hotel as { nightly_price?: number }).nightly_price ?? hotel.nightlyPrice) || 0;
    const derivedNightly =
        existingNightly > 0
            ? Math.round(existingNightly * 100) / 100
            : curPrice > 0
              ? Math.round((curPrice / (safeNights * safeRooms)) * 100) / 100
              : 0;

    return {
        ...hotel,
        nightlyPrice: derivedNightly,
        nights: safeNights,
        priceSource: isDirect
            ? (hotel.inventory_source as 'bookaddis_direct' | 'pms_synced')
            : ('rapidapi_estimate' as const),
    };
}

/** Extract room price, currency, and excluded taxes from a RapidAPI room-list block. */
export function extractRapidApiRoomBlockPricing(block: unknown): {
    amount: number;
    currency: string;
    excludedAmount: number;
} {
    const obj = asRecord(block);
    if (!obj) {
        return { amount: 0, currency: 'USD', excludedAmount: 0 };
    }
    const pb = asRecord(obj.price_breakdown) ?? {};
    const ppb = asRecord(obj.product_price_breakdown) ?? {};
    const mp = asRecord(obj.min_price) ?? {};

    const grossObj = asRecord(ppb.gross_amount);
    const excludedObj = asRecord(ppb.excluded_amount);

    const candidates: Array<{ val: unknown; cur: unknown }> = [
        { val: pb.all_inclusive_price, cur: pb.currency },
        { val: mp.price, cur: mp.currency ?? pb.currency },
        { val: grossObj ? grossObj.value : ppb.gross_amount, cur: grossObj?.currency ?? pb.currency },
    ];

    let amount = 0;
    let currency = 'USD';
    for (const c of candidates) {
        const n = typeof c.val === 'string' ? Number.parseFloat(c.val) : Number(c.val);
        if (Number.isFinite(n) && n > 0) {
            amount = Math.round(n * 100) / 100;
            currency =
                typeof c.cur === 'string' && c.cur.trim()
                    ? c.cur.trim().toUpperCase()
                    : 'USD';
            break;
        }
    }

    const excludedRaw =
        pb?.excluded_amount ??
        (excludedObj ? excludedObj.value : ppb?.excluded_amount) ??
        0;
    const excludedNum = Number(excludedRaw);
    let excludedAmount =
        Number.isFinite(excludedNum) && excludedNum > 0
            ? Math.round(excludedNum * 100) / 100
            : 0;

    if (excludedAmount <= 0 && amount > 0) {
        const allInclObj = asRecord(ppb.all_inclusive_amount);
        const allInclNum = Number(
            allInclObj ? allInclObj.value : ppb.all_inclusive_amount,
        );
        if (Number.isFinite(allInclNum) && allInclNum > amount + 0.01) {
            excludedAmount = Math.round((allInclNum - amount) * 100) / 100;
        }
    }

    return { amount, currency, excludedAmount };
}
