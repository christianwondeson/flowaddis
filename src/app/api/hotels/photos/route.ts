import { API_CONFIG, API_ENDPOINTS } from '@/lib/api-config';
import { assertHotelDetailAccess } from '@/lib/hotel-public-api-guard';
import { proxyRapidApiHotelGet } from '@/lib/rapidapi-hotel-client';

export async function GET(request: Request) {
    const { searchParams } = new URL(request.url);
    const guarded = assertHotelDetailAccess(request, searchParams.get('hotelId'), 'photos');
    if (!guarded.ok) return guarded.response;
    const hotelId = guarded.hotelId;

    return proxyRapidApiHotelGet({
        url: `${API_CONFIG.BASE_URL}${API_ENDPOINTS.HOTELS.PHOTOS}`,
        params: {
            hotel_id: hotelId,
            locale: 'en-gb',
        },
        cacheKey: `photos:${hotelId}`,
        errorMessage: 'Failed to fetch photos',
    });
}
