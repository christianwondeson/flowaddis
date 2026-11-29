import { NextResponse } from 'next/server';
import axios from 'axios';
import { API_CONFIG, API_ENDPOINTS, getApiHeaders, rapidApiMissingResponse } from '@/lib/api-config';
import type { RapidApiFlightOfferDetail } from '@/lib/flights/booking-com-v1';
import {
    isOfferExpiredUpstreamError,
    normalizeFlightDetailResponse,
} from '@/lib/flights/offer-details';

export async function GET(request: Request) {
    const missingKey = rapidApiMissingResponse('Flight details');
    if (missingKey) return missingKey;

    const { searchParams } = new URL(request.url);
    const selectionKey = searchParams.get('selectionKey');
    const currencyCode = (searchParams.get('currency_code') || searchParams.get('currency') || 'USD').toUpperCase();

    if (!selectionKey) {
        return NextResponse.json({ error: 'selectionKey is required' }, { status: 400 });
    }

    try {
        const url = `${API_CONFIG.FLIGHTS_BASE_URL}${API_ENDPOINTS.FLIGHTS.OFFER_DETAILS}`;
        const response = await axios.get<RapidApiFlightOfferDetail>(url, {
            params: {
                offer_token: selectionKey,
                currency: currencyCode,
                locale: 'en-gb',
            },
            headers: getApiHeaders(API_CONFIG.FLIGHTS_HOST),
            timeout: 15_000,
        });

        const detail = normalizeFlightDetailResponse(response.data, currencyCode);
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
