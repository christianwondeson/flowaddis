import { API_CONFIG, API_ENDPOINTS } from '@/lib/api-config';
import { assertHotelDetailAccess } from '@/lib/hotel-public-api-guard';
import { proxyRapidApiHotelGet } from '@/lib/rapidapi-hotel-client';

export async function GET(request: Request) {
    const { searchParams } = new URL(request.url);
    const guarded = assertHotelDetailAccess(request, searchParams.get('hotelId'), 'reviews');
    if (!guarded.ok) return guarded.response;
    const hotelId = guarded.hotelId;
    const locale = searchParams.get('locale') || 'en-gb';
    const customerType = searchParams.get('customer_type') || 'solo_traveller,review_category_group_of_friends';
    const languageFilter = searchParams.get('language_filter') || 'en-gb,de,fr';
    const sortType = searchParams.get('sort_type') || 'SORT_MOST_RELEVANT';
    const pageNumber = searchParams.get('page_number') || '0';

    return proxyRapidApiHotelGet({
        url: `https://${API_CONFIG.RAPIDAPI_HOST}${API_ENDPOINTS.HOTELS.REVIEWS}`,
        params: {
            hotel_id: hotelId,
            locale,
            customer_type: customerType,
            language_filter: languageFilter,
            sort_type: sortType,
            page_number: pageNumber,
        },
        cacheKey: `reviews:${hotelId}:${locale}:${pageNumber}:${sortType}`,
        errorMessage: 'Failed to fetch reviews',
    });
}
