'use client';

import React, { useMemo, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { AdminLoader, EmptyValue } from '@/components/ui/admin-loader';
import {
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Columns3,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
    ADMIN_PAGE_SIZE,
    ADMIN_PAGE_SIZE_OPTIONS,
    computePagination,
    mergePageSizeOptions,
} from '@/lib/admin-pagination';
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export type AdminColumn<T> = {
    id: string;
    header: string;
    className?: string;
    align?: 'left' | 'right' | 'center';
    /** Hide from the default visible set (still toggleable). */
    defaultHidden?: boolean;
    /** Never hide (e.g. guest name). */
    alwaysVisible?: boolean;
    cell: (row: T) => React.ReactNode;
};

type Props<T> = {
    columns: AdminColumn<T>[];
    rows: T[];
    rowKey: (row: T) => string;
    loading?: boolean;
    loadingLabel?: string;
    emptyLabel?: string;
    /** 1-based page */
    page: number;
    pageSize?: number;
    pageSizeOptions?: readonly number[];
    total: number;
    onPageChange: (page: number) => void;
    onPageSizeChange?: (pageSize: number) => void;
    className?: string;
    /** Sticky header like rates calendar */
    stickyHeader?: boolean;
    /** Open detail when a row is clicked (ignored when clicking expand control). */
    onRowClick?: (row: T) => void;
    /** Inline expand panel under the row (Booking.com-style). */
    renderExpanded?: (row: T) => React.ReactNode;
    /** Persist column visibility and entries-per-page under this key (localStorage). */
    columnPrefsKey?: string;
    /** Minimum table width for horizontal scroll on dense grids. */
    minTableWidth?: number;
};

const PREFS_EVENT = 'admin-table-prefs-change';

function subscribeTablePrefs(onStoreChange: () => void): () => void {
    if (typeof window === 'undefined') return () => {};
    window.addEventListener(PREFS_EVENT, onStoreChange);
    window.addEventListener('storage', onStoreChange);
    return () => {
        window.removeEventListener(PREFS_EVENT, onStoreChange);
        window.removeEventListener('storage', onStoreChange);
    };
}

function readStoredPageSize(columnPrefsKey?: string): number | null {
    if (!columnPrefsKey || typeof window === 'undefined') return null;
    try {
        const raw = window.localStorage.getItem(
            `admin-table-page-size:${columnPrefsKey}`,
        );
        const parsed = raw ? Number(raw) : NaN;
        return Number.isFinite(parsed) && parsed > 0
            ? Math.floor(parsed)
            : null;
    } catch {
        return null;
    }
}

function readStoredVisibleRaw(columnPrefsKey?: string): string | null {
    if (!columnPrefsKey || typeof window === 'undefined') return null;
    try {
        return window.localStorage.getItem(`admin-table-cols:${columnPrefsKey}`);
    } catch {
        return null;
    }
}

function parseVisibleIds<T>(
    raw: string | null,
    columns: AdminColumn<T>[],
    defaultVisible: Set<string>,
): Set<string> | null {
    if (!raw) return null;
    try {
        const parsed = JSON.parse(raw) as string[];
        if (!Array.isArray(parsed) || parsed.length === 0) return null;
        const next = new Set(
            parsed.filter((id) => columns.some((c) => c.id === id)),
        );
        for (const c of columns) {
            if (c.alwaysVisible) next.add(c.id);
        }
        return next.size === 0 ? defaultVisible : next;
    } catch {
        return null;
    }
}

/**
 * Shared admin / hotel-portal table: wide layout, sticky header,
 * expandable rows, entries-per-page selector, and column show/hide.
 */
export function AdminDataTable<T>({
    columns,
    rows,
    rowKey,
    loading,
    loadingLabel = 'Loading…',
    emptyLabel = 'No records found',
    page,
    pageSize = ADMIN_PAGE_SIZE,
    pageSizeOptions = ADMIN_PAGE_SIZE_OPTIONS,
    total,
    onPageChange,
    onPageSizeChange,
    className,
    stickyHeader = true,
    onRowClick,
    renderExpanded,
    columnPrefsKey,
    minTableWidth = 1100,
}: Props<T>) {
    const [unkeyedPageSize, setUnkeyedPageSize] = useState<number | null>(null);
    const storedPageSize = useSyncExternalStore(
        subscribeTablePrefs,
        () => readStoredPageSize(columnPrefsKey),
        () => null,
    );

    const effectivePageSize = onPageSizeChange
        ? pageSize
        : (storedPageSize ?? unkeyedPageSize ?? pageSize);
    const sizeOptions = useMemo(
        () => mergePageSizeOptions(pageSizeOptions, effectivePageSize),
        [pageSizeOptions, effectivePageSize],
    );

    const {
        page: safePage,
        totalPages,
        from,
        to,
        startIndex,
    } = computePagination(page, effectivePageSize, total);

    const handlePageSizeChange = (nextSize: number) => {
        if (!Number.isFinite(nextSize) || nextSize <= 0) return;
        const normalized = Math.floor(nextSize);
        if (onPageSizeChange) {
            onPageSizeChange(normalized);
        } else if (columnPrefsKey && typeof window !== 'undefined') {
            try {
                window.localStorage.setItem(
                    `admin-table-page-size:${columnPrefsKey}`,
                    String(normalized),
                );
                window.dispatchEvent(new Event(PREFS_EVENT));
            } catch {
                setUnkeyedPageSize(normalized);
            }
        } else {
            setUnkeyedPageSize(normalized);
        }
        onPageChange(1);
    };

    const defaultVisible = useMemo(() => {
        const ids = new Set<string>();
        for (const c of columns) {
            if (!c.defaultHidden || c.alwaysVisible) ids.add(c.id);
        }
        return ids;
    }, [columns]);

    const [unkeyedVisibleIds, setUnkeyedVisibleIds] = useState<Set<string> | null>(
        null,
    );
    const storedVisibleRaw = useSyncExternalStore(
        subscribeTablePrefs,
        () => readStoredVisibleRaw(columnPrefsKey),
        () => null,
    );
    const visibleIds = useMemo(
        () =>
            parseVisibleIds(storedVisibleRaw, columns, defaultVisible) ??
            unkeyedVisibleIds ??
            defaultVisible,
        [storedVisibleRaw, columns, defaultVisible, unkeyedVisibleIds],
    );
    const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

    const persistVisible = (next: Set<string>) => {
        if (columnPrefsKey && typeof window !== 'undefined') {
            try {
                window.localStorage.setItem(
                    `admin-table-cols:${columnPrefsKey}`,
                    JSON.stringify([...next]),
                );
                window.dispatchEvent(new Event(PREFS_EVENT));
                return;
            } catch {
                /* fall back to local state */
            }
        }
        setUnkeyedVisibleIds(next);
    };

    const toggleColumn = (id: string, on: boolean) => {
        const col = columns.find((c) => c.id === id);
        if (col?.alwaysVisible) return;
        const next = new Set(visibleIds);
        if (on) next.add(id);
        else {
            next.delete(id);
            if (next.size === 0) return;
        }
        persistVisible(next);
    };

    const visibleColumns = columns.filter((c) => visibleIds.has(c.id));
    const colCount = visibleColumns.length + (renderExpanded ? 1 : 0);

    const pageRows = useMemo(() => {
        if (rows.length === total && total > effectivePageSize) {
            return rows.slice(startIndex, startIndex + effectivePageSize);
        }
        return rows;
    }, [rows, startIndex, effectivePageSize, total]);

    const toggleExpand = (id: string) => {
        setExpandedIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    return (
        <div
            className={cn(
                'rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden w-full',
                className,
            )}
        >
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-slate-100 bg-slate-50/60">
                <label className="flex items-center gap-2 text-xs text-slate-600 font-medium">
                    <span>Show</span>
                    <select
                        aria-label="Entries per page"
                        value={effectivePageSize}
                        onChange={(e) =>
                            handlePageSizeChange(Number(e.target.value))
                        }
                        className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-brand-dark shadow-xs focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
                    >
                        {sizeOptions.map((n) => (
                            <option key={n} value={n}>
                                {n}
                            </option>
                        ))}
                    </select>
                    <span>entries</span>
                </label>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="rounded-lg h-8 gap-1.5"
                        >
                            <Columns3 className="w-3.5 h-3.5 text-slate-500" />
                            Columns
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="min-w-[15rem] max-w-sm shadow-lg">
                        <DropdownMenuLabel className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                            Toggle Columns
                        </DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        <div className="max-h-72 overflow-y-auto space-y-0.5">
                            {columns.map((c) => (
                                <DropdownMenuCheckboxItem
                                    key={c.id}
                                    checked={visibleIds.has(c.id)}
                                    disabled={c.alwaysVisible}
                                    onCheckedChange={(checked) =>
                                        toggleColumn(c.id, Boolean(checked))
                                    }
                                >
                                    {c.header}
                                </DropdownMenuCheckboxItem>
                            ))}
                        </div>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>

            <div className="overflow-x-auto max-h-[min(75vh,860px)] overflow-y-auto">
                <table
                    className="w-full text-sm border-collapse"
                    style={{ minWidth: minTableWidth }}
                >
                    <thead
                        className={cn(
                            'bg-slate-50 shadow-[0_1px_0_0_rgba(15,23,42,0.08)]',
                            stickyHeader && 'sticky top-0 z-10',
                        )}
                    >
                        <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500">
                            {renderExpanded ? (
                                <th className="w-10 px-2 py-3" aria-label="Expand" />
                            ) : null}
                            {visibleColumns.map((c) => (
                                <th
                                    key={c.id}
                                    className={cn(
                                        'px-4 py-3 font-bold whitespace-nowrap',
                                        c.align === 'right' && 'text-right',
                                        c.align === 'center' && 'text-center',
                                        c.className,
                                    )}
                                >
                                    {c.header}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {loading ? (
                            <tr>
                                <td colSpan={colCount}>
                                    <AdminLoader label={loadingLabel} />
                                </td>
                            </tr>
                        ) : pageRows.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={colCount}
                                    className="px-4 py-12 text-center text-slate-500"
                                >
                                    {emptyLabel}
                                </td>
                            </tr>
                        ) : (
                            pageRows.map((row) => {
                                const id = rowKey(row);
                                const open = expandedIds.has(id);
                                return (
                                    <React.Fragment key={id}>
                                        <tr
                                            onClick={() => onRowClick?.(row)}
                                            className={cn(
                                                'hover:bg-slate-50/70 transition-colors',
                                                onRowClick && 'cursor-pointer',
                                                open && 'bg-slate-50/80',
                                            )}
                                        >
                                            {renderExpanded ? (
                                                <td className="px-2 py-3 w-10">
                                                    <button
                                                        type="button"
                                                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-brand-dark"
                                                        aria-expanded={open}
                                                        aria-label={
                                                            open
                                                                ? 'Collapse row'
                                                                : 'Expand row'
                                                        }
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            toggleExpand(id);
                                                        }}
                                                    >
                                                        <ChevronDown
                                                            className={cn(
                                                                'w-4 h-4 transition-transform',
                                                                open && 'rotate-180',
                                                            )}
                                                        />
                                                    </button>
                                                </td>
                                            ) : null}
                                            {visibleColumns.map((c) => (
                                                <td
                                                    key={c.id}
                                                    className={cn(
                                                        'px-4 py-3 text-slate-700',
                                                        c.align === 'right' &&
                                                            'text-right',
                                                        c.align === 'center' &&
                                                            'text-center',
                                                        c.className,
                                                    )}
                                                >
                                                    {c.cell(row) ?? <EmptyValue />}
                                                </td>
                                            ))}
                                        </tr>
                                        {renderExpanded && open ? (
                                            <tr className="bg-slate-50/90">
                                                <td
                                                    colSpan={colCount}
                                                    className="px-4 py-4 border-t border-slate-100"
                                                >
                                                    {renderExpanded(row)}
                                                </td>
                                            </tr>
                                        ) : null}
                                    </React.Fragment>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>

            <div className="border-t border-slate-100 px-4 py-3 bg-slate-50/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <p className="text-xs text-slate-500">
                    {total === 0
                        ? 'No rows'
                        : `Showing ${from}–${to} of ${total}`}
                </p>
                <div className="flex items-center gap-2">
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={loading || safePage <= 1}
                        onClick={() => onPageChange(safePage - 1)}
                    >
                        <ChevronLeft className="w-4 h-4" />
                        Prev
                    </Button>
                    <span className="text-xs font-semibold text-brand-dark tabular-nums">
                        Page {safePage} / {totalPages}
                    </span>
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={loading || safePage >= totalPages}
                        onClick={() => onPageChange(safePage + 1)}
                    >
                        Next
                        <ChevronRight className="w-4 h-4" />
                    </Button>
                </div>
            </div>
        </div>
    );
}

export { ADMIN_PAGE_SIZE, ADMIN_PAGE_SIZE_OPTIONS };
