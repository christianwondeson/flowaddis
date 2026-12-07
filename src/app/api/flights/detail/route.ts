import { NextResponse } from 'next/server';
import axios from 'axios';
import { API_CONFIG, API_ENDPOINTS, getApiHeaders, rapidApiMissingResponse } from '@/lib/api-config';
import type { RapidApiFlightOfferDetail } from '@/lib/flights/booking-com-v1';
import {
    isOfferExpiredUpstreamError,
    normalizeFlightDetailResponse,
} from '@/lib/flights/offer-details';
import { convertFlightDetailToEtb } from '@/lib/flights/flight-fx';
import { fetchLiveEtbQuote } from '@/lib/currency-utils';

export async function GET(request: Request) {
    const missingKey = rapidApiMissingResponse('Flight details');
    if (missingKey) return missingKey;

    const { searchParams } = new URL(request.url);
    const selectionKey = searchParams.get('selectionKey');
    const currencyCode = (searchParams.get('currency_code') || searchParams.get('currency') || 'ETB').toUpperCase();
    const upstreamCurrency = currencyCode === 'ETB' ? 'USD' : currencyCode;

    if (!selectionKey) {
        return NextResponse.json({ error: 'selectionKey is required' }, { status: 400 });
    }

    try {
        const url = `${API_CONFIG.FLIGHTS_BASE_URL}${API_ENDPOINTS.FLIGHTS.OFFER_DETAILS}`;
        const [response, fxQuote] = await Promise.all([
            axios.get<RapidApiFlightOfferDetail>(url, {
                params: {
                    offer_token: selectionKey,
                    currency: upstreamCurrency,
                    locale: 'en-gb',
                },
                headers: getApiHeaders(API_CONFIG.FLIGHTS_HOST),
                timeout: 15_000,
            }),
            currencyCode === 'ETB' ? fetchLiveEtbQuote() : Promise.resolve(null),
        ]);

        const normalized = normalizeFlightDetailResponse(response.data, upstreamCurrency);
        const detail =
            currencyCode === 'ETB' && fxQuote
                ? convertFlightDetailToEtb(normalized, fxQuote)
                : normalized;
        return NextResponse.json({ detail, mock: false });
    } catch (error: unknown) {
        const status = axios.isAxiosError(error) ? error.response?.status : undefined;
        const data = axios.isAxiosError(error) ? error.response?.data : undefined;
        const message = error instanceof Error ? error.message : 'Unknown error';
        console.error('Error fetching flight detail:', status, message, data);

        if (isOfferExpiredUpstreamError(data)) {
            return NextResponse.json(
                {
                    detail: null,
                    mock: false,
                    code: 'FLIGHT_OFFER_EXPIRED',
                    error: 410,
                    message: 'This flight fare has expired. Please refresh search results to view updated flights.',
                },
                { status: 410 },
            );
        }

        return NextResponse.json(
            {
                detail: null,
                mock: false,
                error: status || 502,
                message: 'Unable to load flight details from upstream.',
            },
            { status: typeof status === 'number' && status >= 400 && status < 500 ? status : 502 },
        );
    }
}
