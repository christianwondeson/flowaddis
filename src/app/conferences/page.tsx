'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Briefcase, Calendar as CalendarIcon, Pencil, X } from 'lucide-react';
import { ServicePageWrapper } from '@/components/layout/service-page-wrapper';
import {
    VenueCard,
    type ConferenceVenue,
} from '@/components/conferences/venue-card';
import { AdContainer } from '@/components/ads/ad-container';
import {
    CONFERENCE_ADS_LEFT,
    CONFERENCE_ADS_RIGHT,
} from '@/lib/ads/service-ads';
import { useTranslations } from '@/components/providers/locale-provider';
import { BookingModal } from '@/components/booking/booking-modal';
import { AdminLoader } from '@/components/ui/admin-loader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DateField } from '@/components/ui/date-field';
import { formatAdminDate } from '@/lib/admin-date-format';
import { formatDateLocal } from '@/lib/date-utils';
import { normalizeProductImages } from '@/lib/admin-products-api';

type ApiItem = {
    id: string;
    hotel_id: string;
    hotel_name: string;
    hotel_city?: string | null;
    hotel_location?: string | null;
    venue_name?: string | null;
    city?: string | null;
    location?: string | null;
    name: string;
    capacity: number;
    area_sqm?: number | null;
    price: number;
    currency: string;
    price_unit?: string;
    setup_styles?: string[];
    image_url?: string | null;
    images?: string[];
    features?: string[];
    description?: string | null;
};

export default function ConferencesPage() {
    const { t } = useTranslations();
    const [items, setItems] = useState<ConferenceVenue[]>([]);
    const [loading, setLoading] = useState(true);
    const [city, setCity] = useState('');
    const [minCapacity, setMinCapacity] = useState('');
    const [booking, setBooking] = useState<ConferenceVenue | null>(null);
    const [eventDate, setEventDate] = useState(() => formatDateLocal(new Date()));
    const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const url = new URL('/api/guest/conferences', window.location.origin);
            if (city.trim()) url.searchParams.set('city', city.trim());
            if (minCapacity.trim()) {
                url.searchParams.set('minCapacity', minCapacity.trim());
            }
            const res = await fetch(url.toString(), { cache: 'no-store' });
            const data = await res.json().catch(() => ({}));
            const rows = (data.items || []) as ApiItem[];
            setItems(
                rows.map((r) => {
                    const images = normalizeProductImages(r.image_url, r.images);
                    const locationParts = [
                        r.location || r.hotel_location,
                        r.city || r.hotel_city,
                    ].filter(Boolean);
                    return {
                        id: r.id,
                        hotel_id: r.hotel_id,
                        hotel_name: r.hotel_name,
                        name: r.name,
                        venue_name: r.venue_name ?? null,
                        location:
                            locationParts.join(', ') || 'Addis Ababa',
                        capacity: r.capacity,
                        area_sqm: r.area_sqm ?? null,
                        price: r.price,
                        currency: r.currency || 'ETB',
                        price_unit: r.price_unit || 'per_day',
                        setup_styles: Array.isArray(r.setup_styles)
                            ? r.setup_styles
                            : [],
                        features: Array.isArray(r.features) ? r.features : [],
                        image: images[0] ?? null,
                        images,
                        description: r.description,
                    };
                }),
            );
        } catch {
            setItems([]);
        } finally {
            setLoading(false);
        }
    }, [city, minCapacity]);

    useEffect(() => {
        void load();
    }, [load]);

    const tomorrow = useMemo(() => {
        const d = new Date();
        d.setDate(d.getDate() + 1);
        return formatDateLocal(d);
    }, []);

    return (
        <ServicePageWrapper
            title={t('conferences.title')}
            description={t('conferences.description')}
            icon={Briefcase}
        >
            <AdContainer
                leftAds={CONFERENCE_ADS_LEFT}
                rightAds={CONFERENCE_ADS_RIGHT}
                clearFixedHeader={false}
            >
                {/* Mobile compact glowing edit bar / collapsible filter */}
                <div className="sm:hidden mb-4">
                    {!mobileFilterOpen ? (
                        <button
                            type="button"
                            onClick={() => setMobileFilterOpen(true)}
                            className="group w-full text-left rounded-xl border border-teal-500/45 hover:border-teal-500 bg-white dark:bg-slate-900 px-3 py-2 shadow-2xs flex items-center justify-between gap-2.5"
                            aria-label="Edit conference filters"
                        >
                            <div className="flex items-center gap-2 min-w-0">
                                <span className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950/60 flex items-center justify-center shrink-0">
                                    <CalendarIcon className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                                </span>
                                <div className="min-w-0">
                                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                                        {city.trim() || 'All cities'} · {eventDate ? formatAdminDate(eventDate) : 'Event date'}
                                    </p>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                        {minCapacity ? `${minCapacity}+ guests` : 'Any capacity'}
                                    </p>
                                </div>
                            </div>
                            <span className="edit-glow-cue inline-flex items-center gap-1 rounded-full bg-teal-50 dark:bg-teal-950/80 border border-teal-400/60 px-2.5 py-1 text-[11px] font-bold text-teal-700 dark:text-teal-300 shrink-0 group-active:scale-95 transition-transform">
                                <Pencil className="w-3 h-3 shrink-0" />
                                <span>Edit</span>
                            </span>
                        </button>
                    ) : (
                        <div className="edit-panel-glow animate-panel-reveal rounded-2xl border-2 border-teal-500/75 dark:border-teal-400/70 bg-white dark:bg-slate-900 p-3 space-y-2.5">
                            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-teal-100 dark:border-teal-900/50">
                                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                                    <span className="w-2 h-2 rounded-full bg-teal-500 shadow-[0_0_8px_rgba(13,148,136,0.8)]" />
                                    <Pencil className="w-3 h-3" />
                                    <span>Edit filters</span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setMobileFilterOpen(false)}
                                    aria-label="Close conference filters"
                                    className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <div className="space-y-1">
                                    <label className="text-[10px] font-bold uppercase tracking-wide text-slate-500">City</label>
                                    <Input
                                        placeholder="e.g. Addis"
                                        value={city}
                                        onChange={(e) => setCity(e.target.value)}
                                        className="h-9 text-xs rounded-xl"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Min capacity</label>
                                    <Input
                                        type="number"
                                        min={1}
                                        placeholder="Guests"
                                        value={minCapacity}
                                        onChange={(e) => setMinCapacity(e.target.value)}
                                        className="h-9 text-xs rounded-xl"
                                    />
                                </div>
                            </div>
                            <DateField
                                label="Event date"
                                value={eventDate}
                                onChange={setEventDate}
                                minDate={new Date()}
                            />
                            <div className="flex justify-end pt-0.5">
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => setMobileFilterOpen(false)}
                                    className="h-8 px-4 rounded-xl text-xs font-bold bg-brand-primary hover:bg-teal-700 text-white"
                                >
                                    Done
                                </Button>
                            </div>
                        </div>
                    )}
                </div>

                {/* Desktop filter grid */}
                <div className="hidden sm:grid mb-6 gap-3 sm:grid-cols-3">
                    <div className="space-y-1.5">
                        <label className="text-sm font-medium">City</label>
                        <Input
                            placeholder="e.g. Addis"
                            value={city}
                            onChange={(e) => setCity(e.target.value)}
                            className="h-11 rounded-xl"
                        />
                    </div>
                    <div className="space-y-1.5">
                        <label className="text-sm font-medium">Min capacity</label>
                        <Input
                            type="number"
                            min={1}
                            placeholder="Guests"
                            value={minCapacity}
                            onChange={(e) => setMinCapacity(e.target.value)}
                            className="h-11 rounded-xl"
                        />
                    </div>
                    <DateField
                        label="Event date"
                        value={eventDate}
                        onChange={setEventDate}
                        minDate={new Date()}
                    />
                </div>

                {loading ? (
                    <AdminLoader label="Loading conference halls…" />
                ) : items.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center">
                        <p className="text-sm text-slate-600 max-w-md mx-auto">
                            No conference halls match your filters.
                        </p>
                    </div>
                ) : (
                    <div className="grid gap-4 sm:gap-6 sm:grid-cols-2 xl:grid-cols-3">
                        {items.map((venue) => (
                            <VenueCard
                                key={`${venue.hotel_id}-${venue.id}`}
                                venue={venue}
                                onBook={setBooking}
                            />
                        ))}
                    </div>
                )}

                <BookingModal
                    isOpen={Boolean(booking)}
                    onClose={() => setBooking(null)}
                    serviceName={
                        booking
                            ? `${booking.hotel_name} · ${booking.name}`
                            : 'Conference'
                    }
                    price={booking?.price || 0}
                    currencyCode={booking?.currency || 'ETB'}
                    type="conference"
                    productId={booking?.id}
                    externalItemId={booking?.hotel_id || ''}
                    inventorySource="bookaddis_direct"
                    isLocal={(booking?.currency || 'ETB').toUpperCase() === 'ETB'}
                    initialCheckIn={eventDate || tomorrow}
                    initialCheckOut={eventDate || tomorrow}
                    preferredPaymentTiming="pay_now"
                />
            </AdContainer>
        </ServicePageWrapper>
    );
}
