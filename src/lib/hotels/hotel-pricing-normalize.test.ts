import { describe, expect, it } from 'vitest';
import {
    applyVerifiedHotelRateOverride,
    calculateStayNights,
    computeEthiopianHotelTaxBreakdown,
    convertEtbPriceRangeToUsd,
    distributeAdultsAcrossRooms,
    distributeChildrenAcrossRooms,
    extractRapidApiRoomBlockPricing,
    extractRapidApiSearchPricing,
    filterHotelsByEtbPrice,
    getOverrideFreshness,
    matchRoomRateOverride,
} from './hotel-pricing-normalize';

describe('hotel-pricing-normalize', () => {
    it('calculates positive stay nights from YYYY-MM-DD dates', () => {
        expect(calculateStayNights('2026-12-20', '2026-12-23')).toBe(3);
        expect(calculateStayNights('2026-12-20', '2026-12-20')).toBe(1);
        expect(calculateStayNights(undefined, undefined)).toBe(1);
    });

    it('extracts stay vs nightly RapidAPI prices accurately without inventing fake discounts or overriding tax status', () => {
        const parsed = extractRapidApiSearchPricing(
            {
                priceBreakdown: {
                    grossPrice: { value: 300, currency: 'USD' },
                },
            },
            3,
            1,
        );

        expect(parsed).toEqual({
            stayUsd: 300,
            nightlyUsd: 100,
            excludedTaxesUsd: 0,
            originalStayUsd: undefined,
            discountPercentage: undefined,
            priceIncludesTaxes: true,
        });
    });

    it('marks tax-excluded RapidAPI prices honestly and preserves real strikethrough discounts', () => {
        const parsed = extractRapidApiSearchPricing(
            {
                priceBreakdown: {
                    gross_amount_per_night: { value: 120 },
                    strikethrough_amount_per_night: { value: 150 },
                    excludedPrice: { value: 36 },
                },
            },
            2,
            1,
        );

        expect(parsed).toEqual({
            stayUsd: 240,
            nightlyUsd: 120,
            excludedTaxesUsd: 36,
            originalStayUsd: 300,
            discountPercentage: 20,
            priceIncludesTaxes: false,
        });
    });

    it('replaces inaccurate RapidAPI prices with verified official website overrides scaled to stay nights & rooms', () => {
        const overrides = {
            byRapidApiId: {
                'rapid-777': {
                    id: 'ov-1',
                    rapidapi_hotel_id: 'rapid-777',
                    hotel_id: null,
                    hotel_name: 'Skylight Hotel',
                    official_website_url: 'https://www.ethiopianskylighthotel.com',
                    verified_nightly_etb: 18000,
                    verified_currency: 'ETB' as const,
                    taxes_included: true,
                    parity_status: 'rapidapi_higher',
                    drift_percent: 32.5,
                    last_checked_at: '2026-12-07T12:00:00.000Z',
                },
            },
            byHotelId: {},
        };

        const overridden = applyVerifiedHotelRateOverride(
            {
                id: 'rapid-777',
                name: 'Skylight Hotel',
                price: 71550,
                currency: 'ETB',
                originalPrice: 85860,
                discountPercentage: 20,
                inventory_source: 'rapidapi' as const,
            },
            overrides,
            3,
            1,
            162,
        );

        expect(overridden.price).toBe(54000);
        expect(overridden.nightlyPrice).toBe(18000);
        expect(overridden.rapidApiPriceEtb).toBe(71550);
        expect(overridden.priceSource).toBe('verified_website');
        expect(overridden.priceIncludesTaxes).toBe(true);
        expect(overridden.discountPercentage).toBeUndefined();
        expect(overridden.originalPrice).toBeUndefined();
    });

    it('converts ETB price filter thresholds cleanly and filters merged hotels in ETB', () => {
        expect(convertEtbPriceRangeToUsd('8100', '16200', 162)).toEqual({
            minUsd: '50',
            maxUsd: '100',
        });

        const filtered = filterHotelsByEtbPrice(
            [{ price: 5000 }, { price: 12000 }, { price: 25000 }],
            '8000',
            '15000',
        );
        expect(filtered).toEqual([{ price: 12000 }]);
    });

    it('calculates Ethiopian 10% service + 15% VAT tax multiplier accurately', () => {
        expect(computeEthiopianHotelTaxBreakdown(10000, true)).toEqual({
            baseAmount: 10000,
            serviceChargeAmount: 1000,
            vatAmount: 1650,
            allInclusiveAmount: 12650,
        });
    });

    it('matches individual room overrides by exact room_id or unambiguous room name without mixing King vs Twin', () => {
        const roomOverrides = [
            {
                room_id: 'rm-101',
                room_name: 'Standard Twin Room',
                verified_nightly_rate: 17500,
                currency: 'ETB' as const,
                taxes_included: true,
                apply_et_vat_service: true,
                base_nightly_rate: 13834,
                override_enabled: true,
            },
            {
                room_name: 'Deluxe King Room',
                verified_nightly_rate: 150,
                currency: 'USD' as const,
                taxes_included: true,
                override_enabled: true,
            },
        ];

        const matchedTwin = matchRoomRateOverride({
            roomId: 'rm-101',
            roomName: 'Standard Twin Room - Non-refundable',
            roomOverrides,
            nights: 2,
            selectedRoomsCount: 1,
            etbPerUsd: 162,
        });
        expect(matchedTwin?.nightlyEtb).toBe(17500);
        expect(matchedTwin?.stayEtb).toBe(35000);

        const matchedKing = matchRoomRateOverride({
            roomId: 'other-id',
            roomName: 'Deluxe King Room (Breakfast Included)',
            roomOverrides,
            nights: 2,
            selectedRoomsCount: 1,
            etbPerUsd: 162,
        });
        expect(matchedKing?.nightlyEtb).toBe(24300);
        expect(matchedKing?.stayEtb).toBe(48600);

        const noMatchSingle = matchRoomRateOverride({
            roomId: 'other-id',
            roomName: 'Standard Single Room',
            roomOverrides,
            nights: 2,
            selectedRoomsCount: 1,
            etbPerUsd: 162,
        });
        expect(noMatchSingle).toBeNull();
    });

    it('distributes guests across multi-room searches and classifies override freshness', () => {
        expect(distributeAdultsAcrossRooms(4, 2)).toBe('2,2');
        expect(distributeAdultsAcrossRooms(3, 2)).toBe('2,1');
        expect(distributeChildrenAcrossRooms(0, 2)).toBe('0');
        expect(distributeChildrenAcrossRooms(3, 2)).toBe('2,1');

        const now = Date.parse('2026-12-08T12:00:00Z');
        expect(getOverrideFreshness('2026-12-07T12:00:00Z', now).status).toBe('fresh');
        expect(getOverrideFreshness('2026-12-03T12:00:00Z', now).status).toBe('aging');
        expect(getOverrideFreshness('2026-11-25T12:00:00Z', now).status).toBe('stale');
    });

    it('extracts room block price with true currency and excluded charges', () => {
        expect(
            extractRapidApiRoomBlockPricing({
                price_breakdown: { all_inclusive_price: 215.5, currency: 'EUR', excluded_amount: 12.25 },
            }),
        ).toEqual({
            amount: 215.5,
            currency: 'EUR',
            excludedAmount: 12.25,
        });
    });
});
