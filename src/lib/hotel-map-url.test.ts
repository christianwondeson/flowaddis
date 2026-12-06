import { describe, expect, it } from 'vitest';
import { buildHotelsMapHref } from './hotel-map-url';

describe('buildHotelsMapHref', () => {
    it('returns /hotels/map when no params or filters are present', () => {
        expect(buildHotelsMapHref()).toBe('/hotels/map');
        expect(buildHotelsMapHref({}, {})).toBe('/hotels/map');
    });

    it('merges link params and active filters without empty keys', () => {
        const href = buildHotelsMapHref(
            {
                query: 'Addis Ababa',
                checkIn: '2026-12-06',
                hotelName: undefined,
            },
            {
                sortOrder: 'price',
                stars: [4, 5],
                amenities: ['wifi'],
                minPrice: 50,
            },
        );
        const url = new URL(href, 'http://localhost:3000');
        expect(url.pathname).toBe('/hotels/map');
        expect(url.searchParams.get('query')).toBe('Addis Ababa');
        expect(url.searchParams.get('checkIn')).toBe('2026-12-06');
        expect(url.searchParams.get('sortOrder')).toBe('price');
        expect(url.searchParams.get('stars')).toBe('4,5');
        expect(url.searchParams.get('amenities')).toBe('wifi');
        expect(url.searchParams.get('minPrice')).toBe('50');
        expect(url.searchParams.has('hotelName')).toBe(false);
    });
});
