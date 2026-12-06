'use client';

import React from 'react';
import { MapPin, Users, CheckCircle, Building2, Layers } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ProductGallerySlider } from '@/components/ui/product-gallery-slider';
import { formatCurrency } from '@/lib/currency';
import { formatPriceUnit } from '@/lib/admin-products-api';
import { useTranslations } from '@/components/providers/locale-provider';

export type ConferenceVenue = {
    id: string;
    hotel_id: string;
    hotel_name: string;
    name: string;
    venue_name?: string | null;
    location: string;
    capacity: number;
    area_sqm?: number | null;
    price: number;
    currency: string;
    price_unit?: string;
    setup_styles?: string[];
    features: string[];
    image?: string | null;
    images?: string[];
    description?: string | null;
};

type Props = {
    venue: ConferenceVenue;
    onBook: (venue: ConferenceVenue) => void;
};

export function VenueCard({ venue, onBook }: Props) {
    const { t } = useTranslations();
    const gallery =
        venue.images && venue.images.length > 0
            ? venue.images
            : venue.image
              ? [venue.image]
              : [];

    return (
        <Card className="overflow-hidden border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md transition-shadow flex flex-col h-full rounded-2xl">
            <div className="relative">
                <ProductGallerySlider
                    images={gallery}
                    alt={venue.name}
                    fallbackIcon={<Building2 className="w-8 h-8" />}
                    className="h-36 sm:h-auto sm:aspect-[16/10]"
                />
                <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-between gap-2 pointer-events-none z-10">
                    <span className="inline-flex items-center gap-1 rounded-full bg-black/65 backdrop-blur-sm text-white px-2.5 py-0.5 text-[10px] font-bold truncate">
                        <Users className="w-3 h-3 text-teal-300 shrink-0" />
                        {t('conferences.venueCapacity', { count: venue.capacity })}
                    </span>
                    {venue.area_sqm ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-black/65 backdrop-blur-sm text-white px-2 py-0.5 text-[10px] font-bold shrink-0">
                            <Layers className="w-3 h-3 text-teal-300 shrink-0" />
                            {venue.area_sqm} m²
                        </span>
                    ) : null}
                </div>
            </div>
            <div className="p-3 sm:p-4 lg:p-5 flex flex-col flex-1 gap-2">
                <div className="min-w-0">
                    <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-wide text-brand-primary truncate">
                        {venue.hotel_name}
                        {venue.venue_name ? ` · ${venue.venue_name}` : ''}
                    </p>
                    <h3 className="text-base sm:text-lg font-extrabold text-brand-dark dark:text-slate-100 mt-0.5 line-clamp-1">
                        {venue.name}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{venue.location}</span>
                    </p>
                </div>

                {venue.setup_styles && venue.setup_styles.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                        {venue.setup_styles.slice(0, 4).map((style) => (
                            <span
                                key={style}
                                className="rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2 py-0.5 text-[10px] font-semibold"
                            >
                                {style}
                            </span>
                        ))}
                    </div>
                ) : null}

                {venue.features.length > 0 ? (
                    <ul className="flex flex-wrap gap-1.5 pt-0.5">
                        {venue.features.slice(0, 3).map((f) => (
                            <li
                                key={f}
                                className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 px-2 py-0.5 text-[10px] sm:text-[11px] font-medium"
                            >
                                <CheckCircle className="w-3 h-3 text-emerald-600 shrink-0" />
                                <span className="truncate max-w-[160px]">{f}</span>
                            </li>
                        ))}
                    </ul>
                ) : null}

                {venue.description ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                        {venue.description}
                    </p>
                ) : null}

                <div className="mt-auto pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-end justify-between gap-2">
                    <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase text-slate-500">
                            {t('conferences.startingFrom')} ·{' '}
                            {formatPriceUnit(venue.price_unit || 'per_day')}
                        </p>
                        <p className="text-base sm:text-lg font-extrabold text-brand-dark dark:text-slate-100 truncate tabular-nums">
                            {formatCurrency(venue.price, venue.currency)}
                        </p>
                    </div>
                    <Button
                        type="button"
                        className="h-9 px-4 w-auto rounded-xl text-xs sm:text-sm font-bold shrink-0"
                        onClick={() => onBook(venue)}
                    >
                        {t('conferences.bookVenue')}
                    </Button>
                </div>
            </div>
        </Card>
    );
}
