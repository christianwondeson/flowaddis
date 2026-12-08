import React from 'react';
import type { Hotel } from '@/types';
import { cn } from '@/lib/utils';

/** Inventory badge for guest hotel cards / detail. */
export function HotelInventoryBadge({
    inventorySource,
    priceSource,
    freshnessStatus,
    className = '',
}: {
    inventorySource?: Hotel['inventory_source'] | string | null;
    priceSource?: Hotel['priceSource'] | string | null;
    freshnessStatus?: Hotel['freshnessStatus'] | string | null;
    className?: string;
}) {
    const source = inventorySource || 'rapidapi';
    const isDirect = source === 'bookaddis_direct' || source === 'pms_synced';
    const isVerifiedOverride = !isDirect && priceSource === 'verified_website';
    const needsRecheck = isVerifiedOverride && freshnessStatus === 'stale';

    const title = isDirect
        ? 'Live BookAddis hotel inventory with instant ETB confirmation'
        : isVerifiedOverride
          ? 'Cross-checked against official hotel tariff / website'
          : 'Dynamic third-party partner estimate converted using live CBE FX';

    return (
        <span
            title={title}
            className={cn(
                'inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide text-white shadow-xs',
                isDirect
                    ? 'bg-teal-600'
                    : isVerifiedOverride
                      ? needsRecheck
                        ? 'bg-amber-600'
                        : 'bg-emerald-600'
                      : 'bg-slate-700/90',
                className,
            )}
        >
            {isDirect
                ? 'BookAddis Direct'
                : isVerifiedOverride
                  ? needsRecheck
                    ? 'Verified (Re-check)'
                    : 'Verified Rate'
                  : 'Partner Est.'}
        </span>
    );
}

export function isBookaddisBookableHotel(
    hotel: Pick<Hotel, 'inventory_source' | 'bookable'> & { id?: string },
): boolean {
    if (
        typeof hotel.id === 'string' &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            hotel.id,
        )
    ) {
        return true;
    }
    if (hotel.bookable === true) return true;
    if (hotel.bookable === false) return false;
    const src = hotel.inventory_source;
    return src === 'bookaddis_direct' || src === 'pms_synced';
}
