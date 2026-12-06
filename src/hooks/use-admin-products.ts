'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import {
    cmsList,
    flattenStrapiList,
    getStrapiSingleMediaUrl,
} from '@/lib/admin-cms-client';
import {
    adminProductsFetch,
    type AdminConferenceProduct,
    type AdminHotelOption,
    type AdminShuttleProduct,
} from '@/lib/admin-products-api';

type ProductByKind = {
    conferences: AdminConferenceProduct;
    shuttles: AdminShuttleProduct;
};

export function useAdminProducts<K extends keyof ProductByKind>(kind: K) {
    const { user, loading: authLoading } = useAuth();
    const [items, setItems] = useState<ProductByKind[K][]>([]);
    const [hotels, setHotels] = useState<AdminHotelOption[]>([]);
    const [legacyCmsItems, setLegacyCmsItems] = useState<Record<string, unknown>[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const refetch = useCallback(async () => {
        if (!user) return;
        setLoading(true);
        setError(null);
        try {
            const data = await adminProductsFetch<{
                items?: ProductByKind[K][];
                hotels?: AdminHotelOption[];
            }>(kind);
            const loaded = Array.isArray(data.items) ? data.items : [];
            setItems(loaded);
            setHotels(Array.isArray(data.hotels) ? data.hotels : []);

            // Optional non-blocking check for legacy Strapi CMS rows uploaded prior to Nest unification
            try {
                const cmsJson = await cmsList(kind);
                const cmsRows = flattenStrapiList(cmsJson);
                const existingNames = new Set(
                    loaded.map((item) => item.name.trim().toLowerCase()),
                );
                setLegacyCmsItems(
                    cmsRows.filter((row) => {
                        const n = String(row.name ?? '').trim().toLowerCase();
                        return Boolean(n) && !existingNames.has(n);
                    }),
                );
            } catch {
                setLegacyCmsItems([]);
            }
        } catch (e) {
            setError(
                e instanceof Error
                    ? e.message
                    : `Failed to load ${kind} from BookAddis API`,
            );
            setItems([]);
        } finally {
            setLoading(false);
        }
    }, [kind, user]);

    useEffect(() => {
        if (authLoading) return;
        if (!user) {
            setLoading(false);
            return;
        }
        void refetch();
    }, [authLoading, user, refetch]);

    return {
        items,
        hotels,
        legacyCmsItems,
        loading: loading || authLoading,
        error,
        refetch,
    };
}

export function extractStrapiBannerUrl(row: Record<string, unknown>): string | null {
    return getStrapiSingleMediaUrl(row.banner);
}
