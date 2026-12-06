import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase', () => ({ auth: null }));

import {
    buildConferenceApiPayload,
    buildShuttleApiPayload,
    formatPriceUnit,
    normalizeProductImages,
    parseTagList,
    PLATFORM_HOTEL_VALUE,
} from './admin-products-api';

describe('admin-products-api helpers', () => {
    it('deduplicates images across image_url, string arrays, and photo objects', () => {
        const result = normalizeProductImages('https://cms-prod.bookaddis.com/uploads/a.jpg', [
            'https://cms-prod.bookaddis.com/uploads/a.jpg',
            { url: 'https://cms-prod.bookaddis.com/uploads/b.jpg' },
            '/uploads/c.jpg',
            '   ',
        ]);
        expect(result).toHaveLength(3);
        expect(result[0]).toBe('https://cms-prod.bookaddis.com/uploads/a.jpg');
        expect(result[1]).toBe('https://cms-prod.bookaddis.com/uploads/b.jpg');
        expect(result[2]).toContain('/uploads/c.jpg');
    });

    it('parses and deduplicates tag lists cleanly', () => {
        expect(parseTagList('WiFi, Projector\nWiFi, Sound')).toEqual([
            'WiFi',
            'Projector',
            'Sound',
        ]);
        expect(parseTagList(['Bole Airport', 'bole airport', ' UNECA '])).toEqual([
            'Bole Airport',
            'UNECA',
        ]);
    });

    it('builds structured conference and shuttle payloads for NestJS DTOs', () => {
        const conf = buildConferenceApiPayload({
            hotel_id: '',
            provider_name: 'Millennium Convention Center',
            provider_phone: '+251911223344',
            name: 'Grand Ballroom',
            venue_name: 'East Wing',
            city: 'Addis Ababa',
            location: 'Bole',
            capacity: '250',
            area_sqm: '400',
            price: '45000',
            currency: 'ETB',
            price_unit: 'per_day',
            setup_styles: ['Theater', 'Banquet'],
            features: ['Projector', 'WiFi'],
            description: 'Main hall',
            images: ['https://cms-prod.bookaddis.com/uploads/hall.jpg'],
            status: 'active',
        });
        expect(conf.hotel_id).toBe(PLATFORM_HOTEL_VALUE);
        expect(conf.provider_name).toBe('Millennium Convention Center');
        expect(conf.provider_phone).toBe('+251911223344');
        expect(conf.capacity).toBe(250);
        expect(conf.area_sqm).toBe(400);
        expect(conf.price).toBe(45000);
        expect(conf.image_url).toBe('https://cms-prod.bookaddis.com/uploads/hall.jpg');

        const shuttle = buildShuttleApiPayload({
            hotel_id: 'hotel-uuid',
            name: 'Bole Airport Transfer',
            from: 'Bole T2',
            to: 'Hotel Lobby',
            sites: ['Bole Airport', 'Kazanchis'],
            price: '1500',
            currency: 'ETB',
            price_unit: 'per_trip',
            vehicle_type: 'Van',
            vehicle_brand: 'Toyota',
            vehicle_model: 'HiAce',
            plate_number: 'ET-3-A12345',
            capacity: '8',
            driver_license_no: 'AA-DL-9988',
            driver_license_url: 'https://cms-prod.bookaddis.com/uploads/dl.pdf',
            images: ['https://cms-prod.bookaddis.com/uploads/van.jpg'],
            status: 'active',
        });
        expect(shuttle.hotel_id).toBe('hotel-uuid');
        expect(shuttle.vehicle_brand).toBe('Toyota');
        expect(shuttle.vehicle_model).toBe('HiAce');
        expect(shuttle.driver_license_no).toBe('AA-DL-9988');
        expect(shuttle.driver_license_url).toBe('https://cms-prod.bookaddis.com/uploads/dl.pdf');
    });

    it('formats pricing units consistently', () => {
        expect(formatPriceUnit('per_hour')).toBe('per hour');
        expect(formatPriceUnit('per_half_day')).toBe('per half-day');
        expect(formatPriceUnit('per_day')).toBe('per day');
        expect(formatPriceUnit('per_trip')).toBe('per trip');
    });
});
