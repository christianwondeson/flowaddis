import { describe, expect, it } from 'vitest';
import {
    ADMIN_PAGE_SIZE,
    ADMIN_PAGE_SIZE_OPTIONS,
    computePagination,
    mergePageSizeOptions,
} from './admin-pagination';

describe('admin-pagination', () => {
    it('computes clamped page range and indices across page sizes', () => {
        expect(computePagination(1, ADMIN_PAGE_SIZE, 35)).toEqual({
            page: 1,
            pageSize: 10,
            total: 35,
            totalPages: 4,
            from: 1,
            to: 10,
            startIndex: 0,
        });

        // Increasing pageSize from 10 to 50 clamps stale page 4 down to page 1.
        expect(computePagination(4, 50, 35)).toEqual({
            page: 1,
            pageSize: 50,
            total: 35,
            totalPages: 1,
            from: 1,
            to: 35,
            startIndex: 0,
        });

        expect(computePagination(1, 25, 0)).toEqual({
            page: 1,
            pageSize: 25,
            total: 0,
            totalPages: 1,
            from: 0,
            to: 0,
            startIndex: 0,
        });
    });

    it('merges custom page size options cleanly in ascending order', () => {
        expect(mergePageSizeOptions(ADMIN_PAGE_SIZE_OPTIONS, 10)).toEqual([
            10, 25, 50, 100,
        ]);
        expect(mergePageSizeOptions(ADMIN_PAGE_SIZE_OPTIONS, 20)).toEqual([
            10, 20, 25, 50, 100,
        ]);
    });
});
