import { describe, expect, it } from 'vitest';
import {
    buildFlightSearchParams,
    extractMoneyUnits,
    formatFlightDurationSeconds,
    normalizeFlightLocations,
    normalizeFlightSearchResponse,
    sliceIsoWallClockTime,
} from './booking-com-v1';
import {
    extractFlightFareSummary,
    isOfferExpiredUpstreamError,
    normalizeFlightDetailResponse,
} from './offer-details';

describe('booking-com v1 flights helpers', () => {
    it('builds exact v1 /flights/search params including locale, 0-based page, children_ages, and integer stops', () => {
        const params = buildFlightSearchParams({
            fromCode: 'ONT.AIRPORT',
            toCode: 'NYC.CITY',
            departDate: '2027-04-07',
            returnDate: '2027-04-08',
            flightType: 'ONEWAY',
            cabinClass: 'ECONOMY',
            orderBy: 'BEST',
            adults: '2',
            children: '5,0',
            currency: 'AED',
            page: '0',
            stops: 'nonstop_flights',
        });

        expect(params).toEqual({
            from_code: 'ONT.AIRPORT',
            to_code: 'NYC.CITY',
            depart_date: '2027-04-07',
            flight_type: 'ONEWAY',
            cabin_class: 'ECONOMY',
            order_by: 'BEST',
            adults: '2',
            children_ages: '5,0',
            currency: 'AED',
            locale: 'en-gb',
            page_number: '0',
            stops: '0',
        });
    });

    it('includes return_date only for ROUNDTRIP and synthesizes child ages from integer count', () => {
        const params = buildFlightSearchParams({
            fromCode: 'ADD.AIRPORT',
            toCode: 'DXB.AIRPORT',
            departDate: '2026-12-15',
            returnDate: '2026-12-20',
            flightType: 'ROUNDTRIP',
            children: '2',
            stops: 'maximum_one_stop',
        });

        expect(params.flight_type).toBe('ROUNDTRIP');
        expect(params.return_date).toBe('2026-12-20');
        expect(params.children_ages).toBe('10,10');
        expect(params.stops).toBe('1');
    });

    it('preserves airport wall-clock time without UTC timezone conversion', () => {
        expect(sliceIsoWallClockTime('2027-04-07T00:05:00')).toBe('00:05');
        expect(sliceIsoWallClockTime('2027-04-07T23:59:00-07:00')).toBe('23:59');
    });

    it('formats duration in seconds accurately instead of treating seconds as minutes', () => {
        expect(formatFlightDurationSeconds(28200)).toBe('7h 50m');
        expect(formatFlightDurationSeconds(15900)).toBe('4h 25m');
    });

    it('normalizes top-level /v1/flights/search offers and aggregation without data wrapper', () => {
        const payload = {
            aggregation: {
                totalCount: 334,
                filteredTotalCount: 334,
                airlines: [
                    {
                        name: 'Southwest Airlines',
                        iataCode: 'WN',
                        count: 44,
                        minPrice: { currencyCode: 'AED', units: 2029.16, nanos: 570000000 },
                    },
                ],
            },
            flightOffers: [
                {
                    token: 'offer-tok-1',
                    offerKeyToHighlight: '1_WN4951_WN1955.ONT20270407',
                    priceBreakdown: {
                        total: { currencyCode: 'AED', units: 2033.18, nanos: 250000000 },
                    },
                    brandedFareInfo: { cabinClass: 'ECONOMY' },
                    segments: [
                        {
                            totalTime: 28200,
                            legs: [
                                {
                                    departureTime: '2027-04-07T00:05:00',
                                    arrivalTime: '2027-04-07T05:50:00',
                                    cabinClass: 'ECONOMY',
                                    flightInfo: { flightNumber: 4951 },
                                    carriersData: [{ name: 'Southwest Airlines', code: 'WN', logo: 'https://r-xx.bstatic.com/data/airlines_logo/WN.png' }],
                                },
                                {
                                    departureTime: '2027-04-07T07:50:00',
                                    arrivalTime: '2027-04-07T10:55:00',
                                    cabinClass: 'ECONOMY',
                                    flightInfo: { flightNumber: 1955 },
                                    carriersData: [{ name: 'Southwest Airlines', code: 'WN', logo: 'https://r-xx.bstatic.com/data/airlines_logo/WN.png' }],
                                },
                            ],
                        },
                    ],
                },
            ],
        };

        const normalized = normalizeFlightSearchResponse(payload, { currency: 'AED', page: 0 });
        expect(normalized.flights).toHaveLength(1);
        expect(normalized.flights[0]).toMatchObject({
            id: 'offer-tok-1',
            selectionKey: 'offer-tok-1',
            airline: 'Southwest Airlines',
            airlineCode: 'WN',
            flightNumber: 'WN 4951',
            departureTime: '00:05',
            arrivalTime: '10:55',
            duration: '7h 50m',
            stops: '1 Stop',
            price: { amount: 2033.18, currency: 'AED' },
        });
        expect(normalized.aggregation?.airlines?.[0]?.minPrice?.amount).toBe(2029.16);
        expect(normalized.total).toBe(334);
        expect(normalized.hasNextPage).toBe(true);
    });

    it('filters normalized offers by selected airline name or IATA code', () => {
        const payload = {
            flightOffers: [
                {
                    token: 't1',
                    priceBreakdown: { total: { currencyCode: 'USD', units: 316 } },
                    segments: [{ totalTime: 14400, legs: [{ carriersData: [{ name: 'Fly Dubai', code: 'FZ' }] }] }],
                },
                {
                    token: 't2',
                    priceBreakdown: { total: { currencyCode: 'USD', units: 450 } },
                    segments: [{ totalTime: 14400, legs: [{ carriersData: [{ name: 'Ethiopian Airlines', code: 'ET' }] }] }],
                },
            ],
        };

        const filtered = normalizeFlightSearchResponse(payload, { airlinesFilter: 'Ethiopian Airlines' });
        expect(filtered.flights.map((f) => f.id)).toEqual(['t2']);
    });

    it('extracts units cleanly and normalizes top-level locations arrays', () => {
        expect(extractMoneyUnits({ currencyCode: 'AED', units: 2804.66, nanos: 310000000 })).toBe(2804.66);
        expect(normalizeFlightLocations([{ code: 'ADD.AIRPORT', name: 'Bole' }])).toHaveLength(1);
    });

    it('detects SEARCH_GETFLIGHTDETAILS_EXPIRED and normalizes v1 offer-details fare and baggage summary', () => {
        expect(isOfferExpiredUpstreamError({ detail: 'SEARCH_GETFLIGHTDETAILS_EXPIRED' })).toBe(true);
        expect(isOfferExpiredUpstreamError({ detail: 'OTHER_ERROR' })).toBe(false);

        const detail = normalizeFlightDetailResponse({
            token: 'fresh-tok',
            priceBreakdown: {
                total: { currencyCode: 'USD', units: 996.59 },
                baseFare: { currencyCode: 'USD', units: 619.18 },
                tax: { currencyCode: 'USD', units: 376.32 },
                fee: { currencyCode: 'USD', units: 0 },
                bcomMargin: { currencyCode: 'USD', units: 8.75 },
            },
            includedProducts: {
                areAllSegmentsIdentical: true,
                segments: [[{ luggageType: 'CHECKED_IN', maxPiece: 2, maxWeightPerPiece: 23, massUnit: 'KG' }]],
            },
            baggagePolicies: [{ code: 'ET', name: 'Ethiopian Airlines', url: 'https://www.ethiopianairlines.com/us/information/baggage-information' }],
            segments: [],
        });

        expect(detail?.fareSummary).toMatchObject({
            currencyCode: 'USD',
            total: 996.59,
            baseFare: 619.18,
            tax: 376.32,
        });
        expect(detail?.fareSummary.discount).toBeCloseTo(7.66, 2);
        expect(detail?.baggageSegments).toHaveLength(1);
        expect(detail?.baggagePolicies[0]?.code).toBe('ET');
        expect(extractFlightFareSummary(null, 'ETB').currencyCode).toBe('ETB');
    });
});
