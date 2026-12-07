import { NextResponse } from 'next/server';
import axios from 'axios';
import { API_CONFIG, API_ENDPOINTS, getApiHeaders, rapidApiMissingResponse } from '@/lib/api-config';
import {
    buildFlightSearchParams,
    normalizeFlightSearchResponse,
} from '@/lib/flights/booking-com-v1';
import { convertFlightSearchResponseToEtb } from '@/lib/flights/flight-fx';
import { fetchLiveEtbQuote } from '@/lib/currency-utils';

export async function GET(request: Request) {
    const missingKey = rapidApiMissingResponse('Flight search');
    if (missingKey) return missingKey;

    const { searchParams } = new URL(request.url);

    const fromId = searchParams.get('fromId') || searchParams.get('fromCode') || 'ADD.AIRPORT';
    const toId = searchParams.get('toId') || searchParams.get('toCode') || 'JFK.AIRPORT';

    const departureDate =
        searchParams.get('departureDate') ||
        searchParams.get('departDate') ||
        new Date(Date.now() + 86400000).toISOString().split('T')[0];
    const returnDate = searchParams.get('returnDate') || searchParams.get('return_date') || undefined;

    const adults = searchParams.get('adults') || '1';
    const rawChildren = searchParams.get('children') || searchParams.get('children_ages') || undefined;
    const page = searchParams.get('page') || searchParams.get('page_number') || '0';
    const currency = (searchParams.get('currency') || 'ETB').toUpperCase();
    const upstreamCurrency = currency === 'ETB' ? 'USD' : currency;
    const flightType = (searchParams.get('flightType') || (returnDate ? 'ROUNDTRIP' : 'ONEWAY')).toUpperCase();
    const cabinClass = searchParams.get('cabinClass') || 'ECONOMY';
    const orderBy = searchParams.get('orderBy') || 'BEST';
    const nonstopFlightsOnly = searchParams.get('nonstopFlightsOnly');
    const numberOfStops = searchParams.get('numberOfStops') || searchParams.get('stops') || undefined;
    const airlines = searchParams.get('airlines') || undefined;
    const locale = searchParams.get('locale') || 'en-gb';

    if (flightType === 'MULTISTOP') {
        return NextResponse.json(
            {
                flights: [],
                total: 0,
                hasNextPage: false,
                aggregation: null,
                code: 'MULTISTOP_UNSUPPORTED',
                message: 'Multi-city search is not supported directly; please search one-way or round-trip flights.',
            },
            { status: 400 },
        );
    }

    try {
        const params = buildFlightSearchParams({
            fromCode: fromId,
            toCode: toId,
            departDate: departureDate,
            returnDate,
            flightType,
            adults,
            children: rawChildren,
            cabinClass,
            orderBy,
            currency: upstreamCurrency,
            page,
            stops: numberOfStops,
            nonstopOnly: nonstopFlightsOnly === 'true' || nonstopFlightsOnly === '1',
            locale,
        });

        const url = `${API_CONFIG.FLIGHTS_BASE_URL}${API_ENDPOINTS.FLIGHTS.SEARCH}`;
        const [response, fxQuote] = await Promise.all([
            axios.get(url, {
                params,
                headers: getApiHeaders(API_CONFIG.FLIGHTS_HOST),
                timeout: 20_000,
            }),
            currency === 'ETB' ? fetchLiveEtbQuote() : Promise.resolve(null),
        ]);

        const normalized = normalizeFlightSearchResponse(response.data, {
            currency: upstreamCurrency,
            page: Number(page) || 0,
            airlinesFilter: airlines,
        });

        const payload =
            currency === 'ETB' && fxQuote
                ? convertFlightSearchResponseToEtb(normalized, fxQuote)
                : normalized;

        return NextResponse.json({
            ...payload,
            mock: false,
        });
    } catch (error: unknown) {
        const status = axios.isAxiosError(error) ? error.response?.status : undefined;
        const data = axios.isAxiosError(error) ? error.response?.data : undefined;
        const message = error instanceof Error ? error.message : 'Unknown error';
        console.error('Error fetching flights:', status, message, data);

        const httpStatus = typeof status === 'number' && status >= 400 && status < 500 ? status : 502;
        return NextResponse.json(
            {
                flights: [],
                total: 0,
                hasNextPage: false,
                aggregation: null,
                mock: false,
                error: status || 'UPSTREAM_ERROR',
                message: 'Unable to fetch live flight offers right now. Please try again shortly.',
            },
            { status: httpStatus },
        );
    }
}
