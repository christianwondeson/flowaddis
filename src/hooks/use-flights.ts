import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/react-query';
import { apiClient } from '@/lib/api-client';
import { APP_CONSTANTS } from '@/lib/constants';
import { formatDateLocal } from '@/lib/date-utils';

interface UseFlightsParams {
    fromCode?: string;
    toCode?: string;
    departDate?: Date;
    returnDate?: Date;
    flightType?: 'ROUNDTRIP' | 'ONEWAY' | 'MULTISTOP';
    cabinClass?: string;
    orderBy?: string;
    adults?: number;
    children?: number;
    page?: number;
    numberOfStops?: 'nonstop_flights' | 'maximum_one_stop' | 'all';
    nonstopFlightsOnly?: boolean;
    priceRange?: string; // "min,max"
    airlines?: string;   // "LH,NK" or carrier name
    segments?: { from: string; to: string; date: string }[];
    currency?: string;
}

export function useFlights({
    fromCode,
    toCode,
    departDate,
    returnDate,
    flightType = 'ROUNDTRIP',
    cabinClass,
    orderBy,
    adults = 1,
    children = 0,
    page = 0,
    numberOfStops,
    nonstopFlightsOnly,
    priceRange,
    airlines,
    segments,
    currency = 'ETB',
}: UseFlightsParams) {
    const fromId = fromCode;
    const toId = toCode;
    const formattedDepart = departDate ? formatDateLocal(departDate) : undefined;
    const formattedReturn = returnDate ? formatDateLocal(returnDate) : undefined;

    return useQuery({
        queryKey: queryKeys.flights.list({
            fromId,
            toId,
            departDate: formattedDepart,
            returnDate: formattedReturn,
            adults,
            children,
            page,
            flightType,
            cabinClass,
            orderBy,
            numberOfStops,
            nonstopFlightsOnly,
            priceRange,
            airlines,
            segments,
            currency,
        }),
        queryFn: async () => {
            const params: Record<string, any> = {
                fromId,
                toId,
                departureDate: formattedDepart,
                returnDate: formattedReturn,
                adults,
                children,
                page,
                flightType: flightType || 'ROUNDTRIP',
                cabinClass: cabinClass || 'ECONOMY',
                orderBy: orderBy || 'BEST',
                numberOfStops,
                nonstopFlightsOnly,
                priceRange,
                airlines,
                segments: segments ? JSON.stringify(segments) : undefined,
                currency,
            };

            const cleanParams = Object.fromEntries(
                Object.entries(params).filter(([_, v]) => v !== undefined),
            );

            const data = await apiClient.get<any>(APP_CONSTANTS.API.FLIGHTS, cleanParams);
            return {
                flights: data.flights || [],
                total: Number(data.total ?? data.flights?.length ?? 0),
                hasNextPage: Boolean(data.hasNextPage),
                searchPath: data.searchPath as string | undefined,
                aggregation: data.aggregation || data.resultSetMetaData || null,
                fx: (data.fx ?? null) as {
                    etbPerUsd: number;
                    source: string;
                    fetchedAt: string;
                    currency: 'ETB';
                } | null,
            };
        },
        enabled: Boolean(
            (fromId && toId && formattedDepart && (flightType === 'ONEWAY' || formattedReturn)) ||
                (flightType === 'MULTISTOP' && segments && segments.length > 0),
        ),
        refetchOnWindowFocus: false,
        refetchOnMount: false,
        refetchOnReconnect: false,
        staleTime: 60_000,
    });
}

export function useFlightLocations(query: string) {
    return useQuery({
        queryKey: queryKeys.flights.detail(query),
        queryFn: async () => {
            if (!query || query.length < 3) return [];
            return apiClient.get<any[]>('/api/flights/locations', { name: query });
        },
        enabled: query.length >= 3,
    });
}

export function useFlightDetail(selectionKey?: string, currencyCode: string = 'ETB') {
    return useQuery({
        queryKey: ['flight-detail', selectionKey, currencyCode],
        queryFn: async () => {
            return apiClient.get<any>('/api/flights/detail', {
                selectionKey,
                currency_code: currencyCode,
            });
        },
        enabled: Boolean(selectionKey),
        refetchOnWindowFocus: false,
        staleTime: 60_000,
    });
}

export function useFlightSeatMap(offerToken?: string, currencyCode: string = 'ETB') {
    return useQuery({
        queryKey: ['flight-seatmap', offerToken, currencyCode],
        queryFn: async () => {
            return apiClient.get<any>('/api/flights/seatmap', {
                offerToken,
                currency_code: currencyCode,
            });
        },
        enabled: Boolean(offerToken),
        refetchOnWindowFocus: false,
        staleTime: 60_000,
    });
}
