export const ADMIN_PAGE_SIZE = 10;
export const ADMIN_PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

export type PaginationMeta = {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
    from: number;
    to: number;
    startIndex: number;
};

/** Compute clamped page metadata for client- or server-paginated admin tables. */
export function computePagination(
    page: number,
    pageSize: number,
    total: number,
): PaginationMeta {
    const safeTotal = Math.max(0, total);
    const safePageSize = Math.max(1, pageSize || ADMIN_PAGE_SIZE);
    const totalPages = Math.max(1, Math.ceil(safeTotal / safePageSize));
    const safePage = Math.min(Math.max(1, page || 1), totalPages);
    const startIndex = (safePage - 1) * safePageSize;
    const from = safeTotal === 0 ? 0 : startIndex + 1;
    const to = Math.min(safeTotal, safePage * safePageSize);

    return {
        page: safePage,
        pageSize: safePageSize,
        total: safeTotal,
        totalPages,
        from,
        to,
        startIndex,
    };
}

/** Deduplicate and include active `currentSize` in sorted numeric page-size options. */
export function mergePageSizeOptions(
    options: readonly number[],
    currentSize: number,
): number[] {
    const set = new Set<number>();
    for (const n of options) {
        if (Number.isFinite(n) && n > 0) set.add(Math.floor(n));
    }
    if (Number.isFinite(currentSize) && currentSize > 0) {
        set.add(Math.floor(currentSize));
    }
    return [...set].sort((a, b) => a - b);
}
