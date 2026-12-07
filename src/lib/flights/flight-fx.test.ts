import { describe, expect, it } from 'vitest';
import { normalizeFlightSearchResponse } from './booking-com-v1';
import { extractFlightFareSummary, normalizeFlightDetailResponse } from './offer-details';
import {
    convertFlightDetailToEtb,
    convertFlightSearchResponseToEtb,
} from './flight-fx';

const LIVE_QUOTE = {
    etbPerUsd: 162.0256,
    source: 'open_er_api',
    fetchedAt: '2026-12-07T11:50:00.000Z',
};

describe('flight ETB FX conversion', () => {
    it('converts USD flight search offers and airline filter minPrice to ETB with FX metadata', () => {
        const normalized = normalizeFlightSearchResponse(
            {
                aggregation: {
                    totalCount: 2,
                    airlines: [
                        {
                            name: 'Ethiopian Airlines',
                            iataCode: 'ET',
                            count: 2,
                            minPrice: { currencyCode: 'USD', units: 300, nanos: 0 },
                        },
                    ],
                },
                flightOffers: [
                    {
                        token: 'tok-usd-1',
                        priceBreakdown: {
                            total: { currencyCode: 'USD', units: 350.5, nanos: 0 },
                        },
                        segments: [
                            {
                                totalTime: 7200,
                                legs: [
                                    {
                                        departureTime: '2026-12-10T08:00:00',
                                        arrivalTime: '2026-12-10T10:00:00',
                                        cabinClass: 'ECONOMY',
                                        carriersData: [{ name: 'Ethiopian Airlines', code: 'ET' }],
                                    },
                                ],
                            },
                        ],
                    },
                ],
            },
            { currency: 'USD', page: 0 },
        );

        const converted = convertFlightSearchResponseToEtb(normalized, LIVE_QUOTE);

        expect(converted.fx).toEqual({
            etbPerUsd: 162.0256,
            source: 'open_er_api',
            fetchedAt: '2026-12-07T11:50:00.000Z',
            currency: 'ETB',
        });
        expect(converted.flights[0].price).toEqual({
            amount: 56789.97,
            currency: 'ETB',
            amountUsd: 350.5,
            fxEtbPerUsd: 162.0256,
            fxSource: 'open_er_api',
        });
        expect(converted.aggregation?.airlines?.[0]?.minPrice).toMatchObject({
            amount: 48607.68,
            currencyCode: 'ETB',
            amountUsd: 300,
        });
    });

    it('is idempotent and never double-converts prices already in ETB', () => {
        const normalized = normalizeFlightSearchResponse(
            {
                aggregation: {
                    airlines: [
                        {
                            name: 'Ethiopian Airlines',
                            iataCode: 'ET',
                            count: 1,
                            minPrice: { currencyCode: 'ETB', units: 48607.68 },
                        },
                    ],
                },
                flightOffers: [
                    {
                        token: 'tok-etb-1',
                        priceBreakdown: { total: { currencyCode: 'ETB', units: 56789.97 } },
                        segments: [{ totalTime: 3600, legs: [{ carriersData: [{ name: 'Ethiopian Airlines', code: 'ET' }] }] }],
                    },
                ],
            },
            { currency: 'ETB', page: 0 },
        );

        const converted = convertFlightSearchResponseToEtb(normalized, LIVE_QUOTE);

        expect(converted.flights[0].price.amount).toBe(56789.97);
        expect(converted.flights[0].price.currency).toBe('ETB');
        expect(converted.aggregation?.airlines?.[0]?.minPrice?.amount).toBe(48607.68);
    });

    it('converts offer-details fareSummary and priceBreakdown cleanly into ETB', () => {
        const detail = normalizeFlightDetailResponse(
            {
                token: 'fresh-tok',
                priceBreakdown: {
                    total: { currencyCode: 'USD', units: 996.59 },
                    baseFare: { currencyCode: 'USD', units: 619.18 },
                    tax: { currencyCode: 'USD', units: 376.32 },
                    fee: { currencyCode: 'USD', units: 0 },
                    bcomMargin: { currencyCode: 'USD', units: 8.75 },
                },
                segments: [],
            },
            'USD',
        );

        const converted = convertFlightDetailToEtb(detail, LIVE_QUOTE);
        expect(converted).not.toBeNull();
        expect(converted!.fareSummary).toEqual({
            currencyCode: 'ETB',
            total: 161473.09,
            baseFare: 100323.01,
            tax: 60973.47,
            fee: 0,
            discount: 1241.12,
            totalUsd: 996.59,
            fxEtbPerUsd: 162.0256,
            fxSource: 'open_er_api',
        });

        // Downstream UI extractor reading detail.priceBreakdown matches fareSummary exactly.
        const extractedFromBreakdown = extractFlightFareSummary(converted);
        expect(extractedFromBreakdown.currencyCode).toBe('ETB');
        expect(extractedFromBreakdown.total).toBe(161473.09);
        expect(extractedFromBreakdown.baseFare).toBe(100323.01);
        expect(extractedFromBreakdown.tax).toBe(60973.47);
        expect(extractedFromBreakdown.discount).toBe(1241.12);
    });

    it('keeps discount at zero without synthetic rounding artifacts when raw discount is 0', () => {
        const detail = normalizeFlightDetailResponse(
            {
                token: 'no-disc-tok',
                priceBreakdown: {
                    total: { currencyCode: 'USD', units: 350.5 },
                    baseFare: { currencyCode: 'USD', units: 250.25 },
                    tax: { currencyCode: 'USD', units: 100.25 },
                    fee: { currencyCode: 'USD', units: 0 },
                },
                segments: [],
            },
            'USD',
        );

        const converted = convertFlightDetailToEtb(detail, LIVE_QUOTE);
        expect(converted?.fareSummary.discount).toBe(0);
        const extracted = extractFlightFareSummary(converted);
        expect(extracted.discount).toBe(0);
    });
});
