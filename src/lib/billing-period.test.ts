import { describe, expect, it } from 'vitest';
import {
    billingMonthBounds,
    formatCommissionRateLabel,
    formatLocalYmd,
    getBillingMonthOptions,
} from './billing-period';

describe('billing-period helpers', () => {
    it('formats local YYYY-MM-DD without UTC day rollback in UTC+3', () => {
        const novFirstLocal = new Date(2026, 10, 1, 0, 0, 0);
        expect(formatLocalYmd(novFirstLocal)).toBe('2026-11-01');
    });

    it('computes exact month start and end dates for leap and non-leap months', () => {
        expect(billingMonthBounds(new Date(2026, 10, 29))).toEqual({
            key: '2026-11',
            from: '2026-11-01',
            to: '2026-11-30',
        });
        expect(billingMonthBounds(new Date(2024, 1, 15))).toEqual({
            key: '2024-02',
            from: '2024-02-01',
            to: '2024-02-29',
        });
    });

    it('builds current and recent billing month options centered on Nov 29, 2026', () => {
        const ref = new Date(2026, 10, 29);
        const options = getBillingMonthOptions(ref, 3);
        expect(options).toHaveLength(3);
        expect(options[0]).toMatchObject({
            key: '2026-11',
            from: '2026-11-01',
            to: '2026-11-30',
            isCurrentMonth: true,
        });
        expect(options[0].label).toContain('This month');
        expect(options[1]).toMatchObject({
            key: '2026-10',
            from: '2026-10-01',
            to: '2026-10-31',
            isCurrentMonth: false,
        });
        expect(options[1].label).toContain('Last month');
        expect(options[2].key).toBe('2026-09');
    });

    it('formats explicit and default commission rates using resolved backend default (10%)', () => {
        expect(formatCommissionRateLabel(12, 12)).toBe('12%');
        expect(formatCommissionRateLabel(null, 10)).toBe('10% (default)');
        expect(formatCommissionRateLabel(undefined, undefined)).toBe(
            '10% (default)',
        );
    });
});
