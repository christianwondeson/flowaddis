import type { HotelFilters } from '@/types';

/** Builds the `/hotels/map` URL preserving search and active filter parameters cleanly. */
export function buildHotelsMapHref(
    linkParams?: Record<string, string | number | undefined | null>,
    filters?: Partial<HotelFilters>,
): string {
    const params = new URLSearchParams();
    if (linkParams) {
        for (const [key, val] of Object.entries(linkParams)) {
            if (val !== undefined && val !== null && val !== '') {
                params.set(key, String(val));
            }
        }
    }
    if (filters) {
        const filterEntries: Array<[string, string | number | undefined | null]> = [
            ['sortOrder', filters.sortOrder],
            ['minPrice', filters.minPrice],
            ['maxPrice', filters.maxPrice],
            ['minRating', filters.minRating],
            ['stars', filters.stars?.length ? filters.stars.join(',') : undefined],
            ['amenities', filters.amenities?.length ? filters.amenities.join(',') : undefined],
            ['hotelName', filters.hotelName],
        ];
        for (const [key, val] of filterEntries) {
            if (val !== undefined && val !== null && val !== '') {
                params.set(key, String(val));
            }
        }
    }
    const qs = params.toString();
    return `/hotels/map${qs ? `?${qs}` : ''}`;
}
