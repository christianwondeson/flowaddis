import { describe, expect, it } from 'vitest';
import {
    normalizeTypedNationalPhone,
    parsePhoneToCountryAndNational,
    splitFullName,
} from './guest-details-utils';

describe('guest-details-utils', () => {
    it('splits full names cleanly for single and multi-word guests', () => {
        expect(splitFullName('  Abebe   Bikila  ')).toEqual({
            fullName: 'Abebe Bikila',
            firstName: 'Abebe',
            lastName: 'Bikila',
        });
        expect(splitFullName('Tirunesh Dibaba Kenene')).toEqual({
            fullName: 'Tirunesh Dibaba Kenene',
            firstName: 'Tirunesh',
            lastName: 'Dibaba Kenene',
        });
        expect(splitFullName('Meseret')).toEqual({
            fullName: 'Meseret',
            firstName: 'Meseret',
            lastName: 'Meseret',
        });
    });

    it('strips duplicated dial code when mobile keyboard autofills +251 into ET field', () => {
        expect(normalizeTypedNationalPhone('+251911234567', 'ET')).toBe('911234567');
        expect(normalizeTypedNationalPhone('251911234567', 'ET')).toBe('911234567');
        expect(normalizeTypedNationalPhone('0911234567', 'ET')).toBe('0911234567');
    });

    it('parses international and local Ethiopian phone numbers without double-prefixing', () => {
        expect(parsePhoneToCountryAndNational('+251911234567')).toEqual({
            countryCode: 'ET',
            nationalNumber: '911234567',
            e164: '+251911234567',
        });
        expect(parsePhoneToCountryAndNational('0911234567')).toEqual({
            countryCode: 'ET',
            nationalNumber: '0911234567',
            e164: '+251911234567',
        });
        expect(parsePhoneToCountryAndNational('+12025550199')).toEqual({
            countryCode: 'US',
            nationalNumber: '2025550199',
            e164: '+12025550199',
        });
    });
});
