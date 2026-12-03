import { describe, expect, it } from 'vitest';
import {
    formatDateLocal,
    formatDateTimeValue,
    parseDateLocal,
    parseDateTimeParts,
} from './date-utils';

describe('date-utils', () => {
    it('parses YYYY-MM-DD and ISO timestamps to local midnight', () => {
        const plain = parseDateLocal('2026-12-03');
        expect(formatDateLocal(plain)).toBe('2026-12-03');

        const iso = parseDateLocal('2026-11-28T14:35:00.000Z');
        expect(formatDateLocal(iso)).toBe('2026-11-28');
    });

    it('parses datetime-local and ISO timestamps into local date/hour/minute parts', () => {
        expect(parseDateTimeParts('2026-12-04T08:30')).toEqual({
            date: '2026-12-04',
            hour: '08',
            minute: '30',
        });
        expect(parseDateTimeParts('')).toBeNull();
        expect(parseDateTimeParts('not-a-date')).toBeNull();
    });

    it('formats date and padded time into datetime-local strings', () => {
        expect(formatDateTimeValue('2026-12-04', '8', '5')).toBe(
            '2026-12-04T08:05',
        );
        expect(formatDateTimeValue('', '09', '00')).toBe('');
    });
});
