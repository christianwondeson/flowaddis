import { API_CONFIG, API_ENDPOINTS } from '@/lib/api-config';
import { assertHotelDetailAccess } from '@/lib/hotel-public-api-guard';
import { proxyRapidApiHotelGet } from '@/lib/rapidapi-hotel-client';

export async function GET(request: Request) {
    const { searchParams } = new URL(request.url);
    const guarded = assertHotelDetailAccess(request, searchParams.get('hotelId'), 'facilities');
    if (!guarded.ok) return guarded.response;
    const hotelId = guarded.hotelId;
    const locale = searchParams.get('locale') || 'en-gb';

    return proxyRapidApiHotelGet({
        url: `https://${API_CONFIG.RAPIDAPI_HOST}${API_ENDPOINTS.HOTELS.FACILITIES}`,
        params: {
            hotel_id: hotelId,
            locale,
        },
        cacheKey: `facilities:${hotelId}:${locale}`,
        errorMessage: 'Failed to fetch facilities',
    });
}
