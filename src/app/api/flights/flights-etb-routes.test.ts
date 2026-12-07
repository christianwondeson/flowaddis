import { afterEach, describe, expect, it, vi } from 'vitest';

const { axiosGetMock, fetchLiveEtbQuoteMock } = vi.hoisted(() => ({
    axiosGetMock: vi.fn(),
    fetchLiveEtbQuoteMock: vi.fn(),
}));

vi.mock('axios', () => ({
    default: {
        get: axiosGetMock,
        isAxiosError: (err: unknown) =>
            Boolean(err && typeof err === 'object' && 'isAxiosError' in err),
    },
}));

vi.mock('@/lib/api-config', () => ({
    API_CONFIG: {
        FLIGHTS_BASE_URL: 'https://booking-com.p.rapidapi.com/v1/flights',
        FLIGHTS_HOST: 'booking-com.p.rapidapi.com',
    },
    API_ENDPOINTS: {
        FLIGHTS: {
            SEARCH: '/search',
            OFFER_DETAILS: '/offer-details',
        },
    },
    getApiHeaders: () => ({ 'X-RapidAPI-Key': 'test-key' }),
    rapidApiMissingResponse: () => null,
}));

vi.mock('@/lib/currency-utils', () => ({
    fetchLiveEtbQuote: fetchLiveEtbQuoteMock,
}));

import { GET as searchFlightsGET } from './search/route';
import { GET as flightDetailGET } from './detail/route';

describe('Flight API routes ETB FX integration', () => {
    afterEach(() => {
        vi.clearAllMocks();
    });

    it('GET /api/flights/search queries RapidAPI in USD and returns live-FX ETB prices by default', async () => {
        fetchLiveEtbQuoteMock.mockResolvedValueOnce({
            etbPerUsd: 162.5,
            source: 'open_er_api',
            fetchedAt: '2026-12-07T12:00:00.000Z',
        });
        axiosGetMock.mockResolvedValueOnce({
            data: {
                aggregation: {
                    totalCount: 1,
                    airlines: [
                        {
                            name: 'Ethiopian Airlines',
                            iataCode: 'ET',
                            count: 1,
                            minPrice: { currencyCode: 'USD', units: 200 },
                        },
                    ],
                },
                flightOffers: [
                    {
                        token: 'offer-1',
                        priceBreakdown: {
                            total: { currencyCode: 'USD', units: 250 },
                        },
                        segments: [
                            {
                                totalTime: 7200,
                                legs: [
                                    {
                                        departureTime: '2026-12-15T09:00:00',
                                        arrivalTime: '2026-12-15T11:00:00',
                                        cabinClass: 'ECONOMY',
                                        carriersData: [{ name: 'Ethiopian Airlines', code: 'ET' }],
                                    },
                                ],
                            },
                        ],
                    },
                ],
            },
        });

        const req = new Request(
            'http://localhost/api/flights/search?fromId=ADD.AIRPORT&toId=DXB.AIRPORT&departDate=2026-12-15',
        );
        const res = await searchFlightsGET(req);
        expect(res.status).toBe(200);

        // Upstream RapidAPI request uses USD while Next responds in ETB.
        expect(axiosGetMock).toHaveBeenCalledTimes(1);
        expect(axiosGetMock.mock.calls[0][1].params.currency).toBe('USD');
        expect(fetchLiveEtbQuoteMock).toHaveBeenCalledTimes(1);

        const json = await res.json();
        expect(json.fx).toEqual({
            etbPerUsd: 162.5,
            source: 'open_er_api',
            fetchedAt: '2026-12-07T12:00:00.000Z',
            currency: 'ETB',
        });
        expect(json.flights[0].price).toEqual({
            amount: 40625,
            currency: 'ETB',
            amountUsd: 250,
            fxEtbPerUsd: 162.5,
            fxSource: 'open_er_api',
        });
        expect(json.aggregation.airlines[0].minPrice).toMatchObject({
            amount: 32500,
            currencyCode: 'ETB',
            amountUsd: 200,
        });
    });

    it('GET /api/flights/detail queries offer-details in USD and converts fare breakdown to ETB', async () => {
        fetchLiveEtbQuoteMock.mockResolvedValueOnce({
            etbPerUsd: 162.5,
            source: 'cbe_remittance',
            fetchedAt: '2026-12-07T12:00:00.000Z',
        });
        axiosGetMock.mockResolvedValueOnce({
            data: {
                token: 'detail-tok',
                priceBreakdown: {
                    total: { currencyCode: 'USD', units: 400 },
                    baseFare: { currencyCode: 'USD', units: 300 },
                    tax: { currencyCode: 'USD', units: 100 },
                    fee: { currencyCode: 'USD', units: 0 },
                },
                segments: [],
            },
        });

        const req = new Request(
            'http://localhost/api/flights/detail?selectionKey=detail-tok',
        );
        const res = await flightDetailGET(req);
        expect(res.status).toBe(200);

        expect(axiosGetMock).toHaveBeenCalledTimes(1);
        expect(axiosGetMock.mock.calls[0][1].params.currency).toBe('USD');
        expect(fetchLiveEtbQuoteMock).toHaveBeenCalledTimes(1);

        const json = await res.json();
        expect(json.detail.fareSummary).toEqual({
            currencyCode: 'ETB',
            total: 65000,
            baseFare: 48750,
            tax: 16250,
            fee: 0,
            discount: 0,
            totalUsd: 400,
            fxEtbPerUsd: 162.5,
            fxSource: 'cbe_remittance',
        });
    });
});
