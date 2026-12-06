import { API_CONFIG, API_ENDPOINTS } from '@/lib/api-config';
import { assertHotelDetailAccess } from '@/lib/hotel-public-api-guard';
import { proxyRapidApiHotelGet } from '@/lib/rapidapi-hotel-client';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const locale = searchParams.get('locale') || 'en-gb';
  const guarded = assertHotelDetailAccess(request, searchParams.get('hotelId'), 'description');
  if (!guarded.ok) return guarded.response;
  const hotelId = guarded.hotelId;

  return proxyRapidApiHotelGet({
    url: `https://${API_CONFIG.RAPIDAPI_HOST}${API_ENDPOINTS.HOTELS.DESCRIPTION}`,
    params: {
      hotel_id: hotelId,
      locale,
    },
    cacheKey: `desc:${hotelId}:${locale}`,
    errorMessage: 'Failed to fetch description',
  });
}
