'use client';

import React, { useEffect, useState } from 'react';
import { Sparkles, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import {
    PLATFORM_HOTEL_VALUE,
    normalizeProductImages,
    parseTagList,
    type AdminConferenceProduct,
    type AdminHotelOption,
} from '@/lib/admin-products-api';
import {
    HotelAssignmentSelect,
    ProductGalleryField,
    TagChipSelector,
} from './product-form-fields';

export type ConferenceFormValues = {
    id?: string;
    hotel_id: string;
    provider_name: string;
    provider_phone: string;
    name: string;
    venue_name: string;
    city: string;
    location: string;
    capacity: string;
    area_sqm: string;
    price: string;
    currency: 'ETB' | 'USD';
    price_unit: 'per_day' | 'per_half_day' | 'per_hour';
    setup_styles: string[];
    features: string[];
    description: string;
    images: string[];
    status: 'active' | 'inactive';
};

const SETUP_STYLE_OPTIONS = [
    'Theater',
    'Classroom',
    'Boardroom',
    'U-Shape',
    'Banquet',
    'Cocktail',
];

const FEATURE_OPTIONS = [
    '4K Projector & Screen',
    'Sound System & Mics',
    'Stage & Podium',
    'High-Speed WiFi',
    'Video Conferencing',
    'Simultaneous Translation',
    'Catering Service',
    'Coffee & Tea Breaks',
    'VIP Breakout Room',
    'Dedicated Parking',
    'Natural Daylight',
    'Air Conditioning',
];

const CONFERENCE_PRESETS = [
    {
        label: 'Grand Ballroom (300+)',
        name: 'Grand Abyssinia Ballroom',
        venue_name: 'Main Pavilion, 1st Floor',
        capacity: '350',
        area_sqm: '480',
        price: '45000',
        price_unit: 'per_day' as const,
        setup_styles: ['Theater', 'Banquet', 'Cocktail'],
        features: [
            '4K Projector & Screen',
            'Sound System & Mics',
            'Stage & Podium',
            'High-Speed WiFi',
            'Catering Service',
            'Dedicated Parking',
        ],
        description:
            'Pillar-free plenary ballroom suited for summits, galas, and international conferences.',
    },
    {
        label: 'Executive Boardroom (20)',
        name: 'Executive Diplomatic Boardroom',
        venue_name: 'Executive Floor',
        capacity: '24',
        area_sqm: '65',
        price: '12000',
        price_unit: 'per_day' as const,
        setup_styles: ['Boardroom'],
        features: [
            '4K Projector & Screen',
            'Video Conferencing',
            'High-Speed WiFi',
            'Coffee & Tea Breaks',
            'Air Conditioning',
        ],
        description:
            'Soundproof executive suite with dual screens and private coffee bar.',
    },
    {
        label: 'Workshop Hall (80)',
        name: 'Addis Summit Breakout Hall',
        venue_name: 'Mezzanine Wing',
        capacity: '80',
        area_sqm: '140',
        price: '18500',
        price_unit: 'per_day' as const,
        setup_styles: ['Classroom', 'U-Shape', 'Theater'],
        features: [
            '4K Projector & Screen',
            'Sound System & Mics',
            'High-Speed WiFi',
            'Natural Daylight',
            'Coffee & Tea Breaks',
        ],
        description:
            'Bright multi-layout seminar room with breakout lounge access.',
    },
];

function buildInitialState(
    initial?: Partial<AdminConferenceProduct> | null,
    defaultHotelId?: string,
): ConferenceFormValues {
    return {
        id: initial?.id,
        hotel_id: initial?.hotel_id || defaultHotelId || PLATFORM_HOTEL_VALUE,
        provider_name: initial?.provider_name || '',
        provider_phone: initial?.provider_phone || '',
        name: initial?.name || '',
        venue_name: initial?.venue_name || '',
        city: initial?.city || initial?.hotel_city || '',
        location: initial?.location || initial?.hotel_location || '',
        capacity: String(initial?.capacity ?? 50),
        area_sqm: initial?.area_sqm ? String(initial.area_sqm) : '',
        price:
            initial?.price !== undefined && initial?.price !== null
                ? String(initial.price)
                : '',
        currency: initial?.currency === 'USD' ? 'USD' : 'ETB',
        price_unit:
            initial?.price_unit === 'per_half_day' ||
            initial?.price_unit === 'per_hour'
                ? initial.price_unit
                : 'per_day',
        setup_styles: parseTagList(initial?.setup_styles),
        features: parseTagList(
            initial?.features?.length
                ? initial.features
                : ['High-Speed WiFi', '4K Projector & Screen', 'Sound System & Mics'],
        ),
        description: initial?.description || '',
        images: normalizeProductImages(initial?.image_url, initial?.images),
        status: initial?.status === 'inactive' ? 'inactive' : 'active',
    };
}

type Props = {
    /** Fixed hotelId for Hotel Admin portal; omit on Super Admin portal to show hotel picker. */
    fixedHotelId?: string;
    /** Available hotels list (Super Admin only). */
    hotels?: AdminHotelOption[];
    initialValue?: Partial<AdminConferenceProduct> | null;
    saving?: boolean;
    onCancel?: () => void;
    onSubmit: (values: ConferenceFormValues) => Promise<void>;
};

export function ConferenceProductEditor({
    fixedHotelId,
    hotels,
    initialValue,
    saving = false,
    onCancel,
    onSubmit,
}: Props) {
    const [form, setForm] = useState<ConferenceFormValues>(() =>
        buildInitialState(initialValue, fixedHotelId),
    );

    useEffect(() => {
        setForm(buildInitialState(initialValue, fixedHotelId));
    }, [initialValue, fixedHotelId]);

    const setField = <K extends keyof ConferenceFormValues>(
        key: K,
        value: ConferenceFormValues[K],
    ) => setForm((prev) => ({ ...prev, [key]: value }));

    const handleHotelChange = (nextHotelId: string) => {
        const picked = hotels?.find((h) => h.id === nextHotelId);
        setForm((prev) => ({
            ...prev,
            hotel_id: nextHotelId,
            city: prev.city || picked?.city || '',
            currency:
                picked?.default_currency === 'USD'
                    ? 'USD'
                    : picked?.default_currency === 'ETB'
                      ? 'ETB'
                      : prev.currency,
        }));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!form.name.trim()) {
            toast.error('Hall name is required');
            return;
        }
        const priceNum = Number(form.price);
        if (form.price.trim() === '' || !Number.isFinite(priceNum) || priceNum < 0) {
            toast.error('Enter a valid price');
            return;
        }
        const capNum = Number(form.capacity);
        if (!Number.isFinite(capNum) || capNum < 1) {
            toast.error('Capacity must be at least 1 guest');
            return;
        }

        await onSubmit({
            ...form,
            name: form.name.trim(),
            venue_name: form.venue_name.trim(),
            city: form.city.trim(),
            location: form.location.trim(),
            description: form.description.trim(),
        });

        if (!initialValue) {
            setForm(buildInitialState(null, fixedHotelId));
        }
    };

    const isEditing = Boolean(initialValue?.id);
    const uploadHotelId =
        fixedHotelId ||
        (form.hotel_id && form.hotel_id !== PLATFORM_HOTEL_VALUE
            ? form.hotel_id
            : undefined);

    return (
        <form
            onSubmit={(e) => void handleSubmit(e)}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm grid gap-4 sm:grid-cols-2"
        >
            {!isEditing ? (
                <div className="sm:col-span-2 space-y-2 bg-slate-50 border border-slate-200 p-3 rounded-xl">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5 uppercase tracking-wider">
                            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                            Quick Hall Templates
                        </span>
                        <span className="text-[11px] text-slate-500">Optional starter</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        {CONFERENCE_PRESETS.map((p) => (
                            <button
                                key={p.label}
                                type="button"
                                onClick={() => {
                                    setForm((prev) => ({
                                        ...prev,
                                        name: p.name,
                                        venue_name: p.venue_name,
                                        capacity: p.capacity,
                                        area_sqm: p.area_sqm,
                                        price: p.price,
                                        price_unit: p.price_unit,
                                        setup_styles: p.setup_styles,
                                        features: p.features,
                                        description: p.description,
                                    }));
                                    toast.info(`Applied template: ${p.label}`);
                                }}
                                className="text-xs px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 font-medium text-slate-700 transition-colors"
                            >
                                {p.label}
                            </button>
                        ))}
                    </div>
                </div>
            ) : null}

            {!fixedHotelId && hotels ? (
                <HotelAssignmentSelect
                    value={form.hotel_id}
                    onChange={handleHotelChange}
                    hotels={hotels}
                    disabled={saving}
                    providerName={form.provider_name}
                    providerPhone={form.provider_phone}
                    onProviderNameChange={(v) => setField('provider_name', v)}
                    onProviderPhoneChange={(v) => setField('provider_phone', v)}
                    providerNamePlaceholder="e.g. Millennium Event Hall / Skyline Conference Center"
                />
            ) : null}

            <div className="space-y-1.5">
                <Label>Hall Name *</Label>
                <Input
                    value={form.name}
                    onChange={(e) => setField('name', e.target.value)}
                    placeholder="Grand Abyssinia Ballroom"
                    required
                />
            </div>

            <div className="space-y-1.5">
                <Label>Wing / Room / Floor Label</Label>
                <Input
                    value={form.venue_name}
                    onChange={(e) => setField('venue_name', e.target.value)}
                    placeholder="2nd Floor, East Wing"
                />
            </div>

            <div className="space-y-1.5">
                <Label>City</Label>
                <Input
                    value={form.city}
                    onChange={(e) => setField('city', e.target.value)}
                    placeholder="Addis Ababa"
                />
            </div>

            <div className="space-y-1.5">
                <Label>District / Street Location</Label>
                <Input
                    value={form.location}
                    onChange={(e) => setField('location', e.target.value)}
                    placeholder="Bole, Kazanchis, or street address"
                />
            </div>

            <div className="space-y-1.5">
                <Label>Capacity (Max Guests) *</Label>
                <Input
                    type="number"
                    min={1}
                    value={form.capacity}
                    onChange={(e) => setField('capacity', e.target.value)}
                    required
                />
            </div>

            <div className="space-y-1.5">
                <Label>Floor Area (m²)</Label>
                <Input
                    type="number"
                    min={1}
                    value={form.area_sqm}
                    onChange={(e) => setField('area_sqm', e.target.value)}
                    placeholder="e.g. 250"
                />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
                <Label>Hire Price &amp; Billing Unit *</Label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <Input
                        type="number"
                        min={0}
                        value={form.price}
                        onChange={(e) => setField('price', e.target.value)}
                        placeholder="25000"
                        required
                    />
                    <select
                        className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                        value={form.currency}
                        onChange={(e) =>
                            setField(
                                'currency',
                                e.target.value === 'USD' ? 'USD' : 'ETB',
                            )
                        }
                    >
                        <option value="ETB">ETB</option>
                        <option value="USD">USD</option>
                    </select>
                    <select
                        className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                        value={form.price_unit}
                        onChange={(e) =>
                            setField(
                                'price_unit',
                                e.target.value as ConferenceFormValues['price_unit'],
                            )
                        }
                    >
                        <option value="per_day">Per full day</option>
                        <option value="per_half_day">Per half-day</option>
                        <option value="per_hour">Per hour</option>
                    </select>
                </div>
            </div>

            <TagChipSelector
                label="Seating / Setup Layouts"
                presets={SETUP_STYLE_OPTIONS}
                selected={form.setup_styles}
                onChange={(next) => setField('setup_styles', next)}
                customPlaceholder="Add custom layout (e.g. Hollow Square)"
            />

            <TagChipSelector
                label="Equipment & Amenities"
                presets={FEATURE_OPTIONS}
                selected={form.features}
                onChange={(next) => setField('features', next)}
                customPlaceholder="Add more equipment/services separated by commas"
            />

            <div className="space-y-1.5 sm:col-span-2">
                <Label>Hall Description</Label>
                <textarea
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[84px]"
                    value={form.description}
                    onChange={(e) => setField('description', e.target.value)}
                    placeholder="Acoustics, daylight access, catering options, parking capacity, and event support..."
                />
            </div>

            <ProductGalleryField
                label="Hall Photo Gallery"
                hotelId={uploadHotelId}
                category="conference"
                images={form.images}
                onChange={(next) => setField('images', next)}
                disabled={saving}
                hint="Upload multiple hall photos (stage, seating layouts, foyer). First image is the cover."
            />

            <div className="space-y-1.5 sm:col-span-2">
                <Label>Listing Visibility</Label>
                <select
                    className="w-full sm:w-64 h-10 rounded-md border border-input bg-background px-3 text-sm block"
                    value={form.status}
                    onChange={(e) =>
                        setField(
                            'status',
                            e.target.value === 'inactive' ? 'inactive' : 'active',
                        )
                    }
                >
                    <option value="active">Active (Visible to guests)</option>
                    <option value="inactive">Inactive (Hidden)</option>
                </select>
            </div>

            <div className="sm:col-span-2 flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100">
                {onCancel ? (
                    <Button
                        type="button"
                        variant="outline"
                        onClick={onCancel}
                        disabled={saving}
                    >
                        Cancel
                    </Button>
                ) : null}
                <Button type="submit" disabled={saving}>
                    {saving ? (
                        <>
                            <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                            Saving…
                        </>
                    ) : isEditing ? (
                        'Save changes'
                    ) : (
                        'Add conference hall'
                    )}
                </Button>
            </div>
        </form>
    );
}
