import { API_CONFIG, API_ENDPOINTS } from '@/lib/api-config';
import { assertHotelDetailAccess } from '@/lib/hotel-public-api-guard';
import { proxyRapidApiHotelGet } from '@/lib/rapidapi-hotel-client';

export async function GET(request: Request) {
    const { searchParams } = new URL(request.url);
    const guarded = assertHotelDetailAccess(request, searchParams.get('hotelId'), 'data');
    if (!guarded.ok) return guarded.response;
    const hotelId = guarded.hotelId;

    return proxyRapidApiHotelGet({
        url: `https://${API_CONFIG.RAPIDAPI_HOST}${API_ENDPOINTS.HOTELS.DETAILS}`,
        params: {
            hotel_id: hotelId,
            locale: 'en-gb',
        },
        cacheKey: `data:${hotelId}`,
        errorMessage: 'Failed to fetch hotel details',
    });
}
