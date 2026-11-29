/**
 * Pure request-building and response-normalization helpers for
 * Booking.com RapidAPI v1 Flights (`booking-com.p.rapidapi.com/v1/flights/*`).
 */

import type { LocationSuggestion } from '@/types/api';

export interface RapidApiMoney {
    currencyCode?: string;
    units?: number;
    nanos?: number;
}

export interface RapidApiCarrier {
    name?: string;
    code?: string;
    logo?: string;
}

export interface RapidApiAirportPoint {
    type?: string;
    code?: string;
    name?: string;
    city?: string;
    cityName?: string;
    country?: string;
    countryName?: string;
}

export interface RapidApiFlightLeg {
    departureTime?: string;
    arrivalTime?: string;
    departureTimeTz?: string;
    arrivalTimeTz?: string;
    departureTerminal?: string;
    arrivalTerminal?: string;
    departureAirport?: RapidApiAirportPoint;
    arrivalAirport?: RapidApiAirportPoint;
    cabinClass?: string;
    planeType?: string;
    flightInfo?: {
        flightNumber?: string | number;
        planeType?: string;
    };
    carriers?: string[];
    carriersData?: RapidApiCarrier[];
    totalTime?: number;
}

export interface RapidApiFlightSegment {
    departureAirport?: RapidApiAirportPoint;
    arrivalAirport?: RapidApiAirportPoint;
    departureTime?: string;
    arrivalTime?: string;
    totalTime?: number;
    legs?: RapidApiFlightLeg[];
}

export interface RapidApiLuggageRule {
    luggageType?: string;
    ruleType?: string;
    maxPiece?: number;
    piecePerPax?: number;
    maxWeightPerPiece?: number;
    massUnit?: string;
    sizeRestrictions?: {
        maxLength?: number;
        maxWidth?: number;
        maxHeight?: number;
        sizeUnit?: string;
    };
}

export interface RapidApiBaggagePolicy {
    code?: string;
    name?: string;
    url?: string;
}

export interface RapidApiBrandedFeature {
    featureName?: string;
    category?: string;
    code?: string;
    label?: string;
    availability?: string;
}

export interface RapidApiFlightOfferDetail extends RapidApiFlightOffer {
    priceBreakdown?: {
        total?: RapidApiMoney;
        baseFare?: RapidApiMoney;
        tax?: RapidApiMoney;
        fee?: RapidApiMoney;
        discount?: RapidApiMoney;
        totalRounded?: RapidApiMoney;
        bcomMargin?: RapidApiMoney;
    };
    includedProducts?: {
        areAllSegmentsIdentical?: boolean;
        segments?: RapidApiLuggageRule[][];
    };
    baggagePolicies?: RapidApiBaggagePolicy[];
    brandedFareInfo?: {
        fareName?: string;
        cabinClass?: string;
        features?: RapidApiBrandedFeature[];
    };
    pointOfSale?: string;
    tripType?: string;
}

export interface NormalizedFareSummary {
    currencyCode: string;
    total: number;
    baseFare: number;
    tax: number;
    fee: number;
    discount: number;
}

export interface RapidApiFlightOffer {
    token?: string;
    selectionKey?: string;
    offerKeyToHighlight?: string;
    airline?: string;
    brandedFareInfo?: {
        cabinClass?: string;
    };
    priceBreakdown?: {
        total?: RapidApiMoney;
    };
    unifiedPriceBreakdown?: {
        price?: RapidApiMoney;
    };
    segments?: RapidApiFlightSegment[];
}

export interface RapidApiAirlineAggregation {
    name?: string;
    iataCode?: string;
    logoUrl?: string;
    count?: number;
    minPrice?: RapidApiMoney | null;
    minPricePerAdult?: RapidApiMoney | null;
}

export interface RapidApiFlightAggregation {
    totalCount?: number;
    filteredTotalCount?: number;
    airlines?: RapidApiAirlineAggregation[];
    [key: string]: unknown;
}

export interface RapidApiFlightSearchPayload {
    flightOffers?: RapidApiFlightOffer[];
    aggregation?: RapidApiFlightAggregation;
    data?: {
        flightOffers?: RapidApiFlightOffer[];
        aggregation?: RapidApiFlightAggregation;
    };
}

export interface FlightSearchQueryInput {
    fromCode: string;
    toCode: string;
    departDate: string;
    returnDate?: string;
    flightType?: string;
    adults?: string | number;
    children?: string;
    cabinClass?: string;
    orderBy?: string;
    currency?: string;
    page?: string | number;
    stops?: string;
    nonstopOnly?: boolean;
    locale?: string;
}

export interface NormalizedFlightItem {
    id: string;
    airline: string;
    airlineCode: string;
    airlineLogo?: string;
    flightNumber: string;
    departureTime: string;
    arrivalTime: string;
    duration: string;
    stops: string;
    stopsCount: number;
    returnDepartureTime?: string;
    returnArrivalTime?: string;
    returnDuration?: string;
    returnStops?: string;
    price: {
        amount: number;
        currency: string;
    };
    cabinClass: string;
    selectionKey?: string;
}

const PERMITTED_FLIGHT_TYPES = new Set(['ONEWAY', 'ROUNDTRIP']);
const PERMITTED_ORDER_BY = new Set(['BEST', 'CHEAPEST', 'FASTEST']);
const PERMITTED_CABIN_CLASSES = new Set(['ECONOMY', 'PREMIUM_ECONOMY', 'BUSINESS', 'FIRST']);

/** Convert child count or comma-separated ages string into `children_ages` query value. */
export function buildChildrenAges(rawChildren?: string): string | undefined {
    if (!rawChildren) return undefined;
    const trimmed = rawChildren.trim();
    if (!trimmed) return undefined;

    if (trimmed.includes(',')) {
        const ages = trimmed
            .split(',')
            .map((v) => parseInt(v.trim(), 10))
            .filter((n) => Number.isFinite(n) && n >= 0 && n <= 17);
        return ages.length > 0 ? ages.join(',') : undefined;
    }

    const count = parseInt(trimmed, 10);
    if (Number.isFinite(count) && count > 0) {
        return Array(Math.min(count, 9)).fill('10').join(',');
    }
    return undefined;
}

/** Map UI stops filter values into integer stops parameter expected by v1 `/flights/search`. */
export function mapFlightStopsParam(
    numberOfStops?: string,
    nonstopOnly?: boolean,
): string | undefined {
    if (nonstopOnly || numberOfStops === 'nonstop_flights' || numberOfStops === '0') {
        return '0';
    }
    if (numberOfStops === 'maximum_one_stop' || numberOfStops === '1') {
        return '1';
    }
    return undefined;
}

/** Extract numeric wall-clock `HH:mm` from ISO timestamp without shifting server timezone. */
export function sliceIsoWallClockTime(iso?: string): string {
    if (!iso || typeof iso !== 'string') return '';
    const match = iso.match(/T(\d{2}:\d{2})/);
    if (match?.[1]) return match[1];
    return iso;
}

/** Format duration given in seconds (Booking.com v1 segments/legs `totalTime` is seconds). */
export function formatFlightDurationSeconds(seconds?: number): string {
    if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) return '';
    const totalMinutes = Math.round(seconds / 60);
    const hrs = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    return `${hrs}h ${mins.toString().padStart(2, '0')}m`;
}

/** Read Booking.com v1 monetary amount (`units` already carries decimals in v1 flights). */
export function extractMoneyUnits(money?: RapidApiMoney | null): number {
    if (!money || typeof money !== 'object') return 0;
    const units = Number(money.units);
    return Number.isFinite(units) ? units : 0;
}

/** Build validated query params for `GET /v1/flights/search`. */
export function buildFlightSearchParams(
    input: FlightSearchQueryInput,
): Record<string, string> {
    const rawFlightType = (input.flightType || (input.returnDate ? 'ROUNDTRIP' : 'ONEWAY')).toUpperCase();
    const flightType = PERMITTED_FLIGHT_TYPES.has(rawFlightType)
        ? rawFlightType
        : input.returnDate
            ? 'ROUNDTRIP'
            : 'ONEWAY';

    const rawCabin = (input.cabinClass || 'ECONOMY').toUpperCase();
    const cabinClass = PERMITTED_CABIN_CLASSES.has(rawCabin) ? rawCabin : 'ECONOMY';

    const rawOrder = (input.orderBy || 'BEST').toUpperCase();
    const orderBy = PERMITTED_ORDER_BY.has(rawOrder) ? rawOrder : 'BEST';

    const adultsNum = Math.max(1, parseInt(String(input.adults ?? 1), 10) || 1);
    const pageNum = Math.max(0, parseInt(String(input.page ?? 0), 10) || 0);

    const params: Record<string, string> = {
        from_code: input.fromCode,
        to_code: input.toCode,
        depart_date: input.departDate,
        flight_type: flightType,
        cabin_class: cabinClass,
        order_by: orderBy,
        adults: String(adultsNum),
        currency: (input.currency || 'USD').toUpperCase(),
        locale: input.locale || 'en-gb',
        page_number: String(pageNum),
    };

    if (flightType === 'ROUNDTRIP' && input.returnDate) {
        params.return_date = input.returnDate;
    }

    const childrenAges = buildChildrenAges(input.children);
    if (childrenAges) {
        params.children_ages = childrenAges;
    }

    const stops = mapFlightStopsParam(input.stops, input.nonstopOnly);
    if (stops !== undefined) {
        params.stops = stops;
    }

    return params;
}

/** Summarize one Booking.com v1 flight segment (outbound or return). */
function summarizeSegment(seg?: RapidApiFlightSegment) {
    const legs = Array.isArray(seg?.legs) ? seg.legs : [];
    const firstLeg = legs[0] || {};
    const lastLeg = legs[legs.length - 1] || {};
    const carrier = firstLeg?.carriersData?.[0] || {};
    const stopsCount = Math.max(0, legs.length - 1);

    return {
        carrierName: carrier?.name || '',
        carrierCode: carrier?.code || '',
        carrierLogo: carrier?.logo,
        flightNumber: firstLeg?.flightInfo?.flightNumber
            ? `${carrier?.code || ''} ${firstLeg.flightInfo.flightNumber}`.trim()
            : '',
        departureTime: sliceIsoWallClockTime(firstLeg?.departureTime || seg?.departureTime),
        arrivalTime: sliceIsoWallClockTime(lastLeg?.arrivalTime || seg?.arrivalTime),
        duration: formatFlightDurationSeconds(seg?.totalTime),
        stopsCount,
        stops: stopsCount === 0 ? 'Non-stop' : `${stopsCount} Stop${stopsCount > 1 ? 's' : ''}`,
        cabinClass: firstLeg?.cabinClass || '',
    };
}

/** Normalize upstream `/v1/flights/locations` payload (top-level array or `{ data }`). */
export function normalizeFlightLocations(payload: unknown): LocationSuggestion[] {
    if (Array.isArray(payload)) {
        return payload as LocationSuggestion[];
    }
    const obj = payload as { data?: unknown } | null | undefined;
    if (obj && Array.isArray(obj.data)) {
        return obj.data as LocationSuggestion[];
    }
    return [];
}

/** Normalize upstream `/v1/flights/search` aggregation block so UI filters read consistent fields. */
function normalizeAggregation(
    rawAggregation: RapidApiFlightAggregation | undefined,
    fallbackCurrency: string,
) {
    if (!rawAggregation || typeof rawAggregation !== 'object') return null;

    const airlines = Array.isArray(rawAggregation.airlines)
        ? rawAggregation.airlines.map((airline) => {
            const units = extractMoneyUnits(airline?.minPrice);
            const currencyCode = airline?.minPrice?.currencyCode || fallbackCurrency;
            return {
                ...airline,
                minPrice: airline?.minPrice
                    ? {
                        ...airline.minPrice,
                        amount: units,
                        units,
                        currencyCode,
                    }
                    : null,
            };
        })
        : [];

    return {
        ...rawAggregation,
        airlines,
    };
}

/** Check whether any carrier in an offer matches the requested airline filter (name or IATA code). */
function matchesAirlineFilter(offer: RapidApiFlightOffer, filterTokens: string[]): boolean {
    if (filterTokens.length === 0) return true;
    const segments = Array.isArray(offer?.segments) ? offer.segments : [];
    for (const seg of segments) {
        const legs = Array.isArray(seg?.legs) ? seg.legs : [];
        for (const leg of legs) {
            const carriers = Array.isArray(leg?.carriersData) ? leg.carriersData : [];
            for (const c of carriers) {
                const name = String(c?.name || '').trim().toLowerCase();
                const code = String(c?.code || '').trim().toLowerCase();
                if (filterTokens.some((tok) => tok === name || tok === code)) {
                    return true;
                }
            }
        }
    }
    return false;
}

/** Normalize `/v1/flights/search` JSON into frontend `flights`, `aggregation`, and pagination fields. */
export function normalizeFlightSearchResponse(
    rawPayload: RapidApiFlightSearchPayload | null | undefined,
    options: { currency?: string; page?: number; airlinesFilter?: string } = {},
) {
    const fallbackCurrency = (options.currency || 'USD').toUpperCase();
    const root = rawPayload?.flightOffers ? rawPayload : rawPayload?.data || {};
    const rawOffers = Array.isArray(root?.flightOffers) ? root.flightOffers : [];

    const filterTokens = (options.airlinesFilter || '')
        .split(',')
        .map((v) => v.trim().toLowerCase())
        .filter(Boolean);

    const filteredOffers =
        filterTokens.length > 0
            ? rawOffers.filter((offer) => matchesAirlineFilter(offer, filterTokens))
            : rawOffers;

    const flights: NormalizedFlightItem[] = filteredOffers.map((offer, idx) => {
        const segments = Array.isArray(offer?.segments) ? offer.segments : [];
        const outbound = summarizeSegment(segments[0]);
        const inbound = segments[1] ? summarizeSegment(segments[1]) : null;
        const priceObj = offer?.priceBreakdown?.total || offer?.unifiedPriceBreakdown?.price;
        const priceCurrency = priceObj?.currencyCode || fallbackCurrency;

        return {
            id: offer?.token || offer?.offerKeyToHighlight || String(idx + 1),
            airline: outbound.carrierName || offer?.airline || 'Airline',
            airlineCode: outbound.carrierCode,
            airlineLogo: outbound.carrierLogo,
            flightNumber: outbound.flightNumber || offer?.offerKeyToHighlight || '',
            departureTime: outbound.departureTime,
            arrivalTime: outbound.arrivalTime,
            duration: outbound.duration,
            stops: outbound.stops,
            stopsCount: outbound.stopsCount,
            ...(inbound
                ? {
                    returnDepartureTime: inbound.departureTime,
                    returnArrivalTime: inbound.arrivalTime,
                    returnDuration: inbound.duration,
                    returnStops: inbound.stops,
                }
                : {}),
            price: {
                amount: extractMoneyUnits(priceObj),
                currency: priceCurrency,
            },
            cabinClass:
                outbound.cabinClass ||
                offer?.brandedFareInfo?.cabinClass ||
                'ECONOMY',
            selectionKey: offer?.token || offer?.selectionKey,
        };
    });

    const aggregation = normalizeAggregation(root?.aggregation, fallbackCurrency);
    const totalCount =
        filterTokens.length > 0
            ? flights.length
            : Number(
                aggregation?.filteredTotalCount ??
                aggregation?.totalCount ??
                flights.length,
            );
    const pageIndex = Math.max(0, Number(options.page) || 0);
    const pageSize = rawOffers.length;
    const hasNextPage =
        filterTokens.length === 0 &&
        pageSize > 0 &&
        pageSize * (pageIndex + 1) < totalCount;

    return {
        flights,
        total: totalCount,
        hasNextPage,
        aggregation,
    };
}
