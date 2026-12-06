'use client';

import React, { useState } from 'react';
import { X, Plus, Star, FileText, ExternalLink, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    HotelImageUploader,
    type HotelMediaPhoto,
} from '@/components/hotel-portal/hotel-image-uploader';
import {
    normalizeProductMediaUrl,
    type AdminHotelOption,
    PLATFORM_HOTEL_VALUE,
} from '@/lib/admin-products-api';

export function HotelAssignmentSelect({
    value,
    onChange,
    hotels,
    disabled,
    providerName,
    providerPhone,
    onProviderNameChange,
    onProviderPhoneChange,
    providerNamePlaceholder,
}: {
    value: string;
    onChange: (hotelId: string) => void;
    hotels: AdminHotelOption[];
    disabled?: boolean;
    providerName?: string;
    providerPhone?: string;
    onProviderNameChange?: (v: string) => void;
    onProviderPhoneChange?: (v: string) => void;
    providerNamePlaceholder?: string;
}) {
    const partnerHotels = hotels.filter((h) => !h.is_platform_catalog);
    const platformHotel = hotels.find((h) => h.is_platform_catalog);
    const selectedHotel = partnerHotels.find((h) => h.id === value);
    const isStandalone = !selectedHotel;
    const isDraftHotel =
        selectedHotel && selectedHotel.status !== 'published';

    return (
        <div className="space-y-3 sm:col-span-2">
            <div className="space-y-1.5">
                <Label>Assigned Hotel or Standalone Operator</Label>
                <select
                    className="w-full h-10 rounded-lg border border-input bg-background px-3 text-sm"
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    disabled={disabled}
                >
                    <option value={platformHotel?.id || PLATFORM_HOTEL_VALUE}>
                        Standalone / Independent Operator (Managed by Super Admin — live immediately)
                    </option>
                    {partnerHotels.map((h) => (
                        <option key={h.id} value={h.id}>
                            {h.name}
                            {h.city ? ` (${h.city})` : ''} —{' '}
                            {h.status === 'published'
                                ? 'Live'
                                : `${h.status} (hidden until hotel published)`}
                        </option>
                    ))}
                </select>
                {isDraftHotel ? (
                    <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                        Note: &ldquo;{selectedHotel.name}&rdquo; is currently{' '}
                        <strong>{selectedHotel.status}</strong>. Guests only see items on{' '}
                        <strong>published</strong> hotels (or use Standalone / Independent Operator above for immediate visibility).
                    </p>
                ) : null}
            </div>

            {onProviderNameChange && onProviderPhoneChange ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <div className="space-y-1">
                        <Label className="text-xs">
                            {isStandalone
                                ? 'Owner / Fleet / Venue Operator Name'
                                : 'Custom Display Brand / Operator (optional)'}
                        </Label>
                        <Input
                            value={providerName || ''}
                            onChange={(e) => onProviderNameChange(e.target.value)}
                            placeholder={
                                providerNamePlaceholder ||
                                'e.g. Abyssinia Executive Fleet / Millennium Hall'
                            }
                            disabled={disabled}
                            className="bg-white h-9 text-sm"
                        />
                    </div>
                    <div className="space-y-1">
                        <Label className="text-xs">
                            Operator Contact Phone (Super Admin internal)
                        </Label>
                        <Input
                            value={providerPhone || ''}
                            onChange={(e) => onProviderPhoneChange(e.target.value)}
                            placeholder="+251 911 ..."
                            disabled={disabled}
                            className="bg-white h-9 text-sm"
                        />
                    </div>
                </div>
            ) : null}
        </div>
    );
}

export function TagChipSelector({
    label,
    presets,
    selected,
    onChange,
    customPlaceholder,
}: {
    label: string;
    presets: string[];
    selected: string[];
    onChange: (next: string[]) => void;
    customPlaceholder?: string;
}) {
    const [custom, setCustom] = useState('');

    const toggle = (item: string) => {
        const exists = selected.some(
            (x) => x.toLowerCase() === item.toLowerCase(),
        );
        if (exists) {
            onChange(
                selected.filter((x) => x.toLowerCase() !== item.toLowerCase()),
            );
        } else {
            onChange([...selected, item]);
        }
    };

    const addCustom = () => {
        const parts = custom
            .split(',')
            .map((p) => p.trim())
            .filter(Boolean);
        if (parts.length === 0) return;
        const next = [...selected];
        for (const p of parts) {
            if (!next.some((x) => x.toLowerCase() === p.toLowerCase())) {
                next.push(p);
            }
        }
        onChange(next);
        setCustom('');
    };

    const customExtras = selected.filter(
        (s) => !presets.some((p) => p.toLowerCase() === s.toLowerCase()),
    );

    return (
        <div className="space-y-2 sm:col-span-2">
            <Label>{label}</Label>
            <div className="flex flex-wrap gap-1.5">
                {presets.map((p) => {
                    const active = selected.some(
                        (s) => s.toLowerCase() === p.toLowerCase(),
                    );
                    return (
                        <button
                            key={p}
                            type="button"
                            onClick={() => toggle(p)}
                            className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${
                                active
                                    ? 'bg-brand-primary text-white border-brand-primary font-semibold'
                                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                        >
                            {active ? '✓ ' : '+ '}
                            {p}
                        </button>
                    );
                })}
                {customExtras.map((extra) => (
                    <span
                        key={extra}
                        className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-teal-50 text-teal-800 border border-teal-200 font-semibold"
                    >
                        {extra}
                        <button
                            type="button"
                            onClick={() => toggle(extra)}
                            aria-label={`Remove ${extra}`}
                            className="hover:text-red-600"
                        >
                            <X className="w-3 h-3" />
                        </button>
                    </span>
                ))}
            </div>
            {customPlaceholder ? (
                <div className="flex gap-2 pt-0.5">
                    <Input
                        value={custom}
                        onChange={(e) => setCustom(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                addCustom();
                            }
                        }}
                        placeholder={customPlaceholder}
                        className="h-9 text-xs"
                    />
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={addCustom}
                        className="h-9 shrink-0"
                    >
                        <Plus className="w-3.5 h-3.5 mr-1" />
                        Add
                    </Button>
                </div>
            ) : null}
        </div>
    );
}

export function ProductGalleryField({
    label,
    hotelId,
    category,
    images,
    onChange,
    disabled,
    hint,
}: {
    label: string;
    hotelId?: string;
    category: string;
    images: string[];
    onChange: (next: string[]) => void;
    disabled?: boolean;
    hint?: string;
}) {
    const [manualUrl, setManualUrl] = useState('');

    const appendUrls = (urls: string[]) => {
        const next = [...images];
        for (const raw of urls) {
            const url = normalizeProductMediaUrl(raw);
            if (url && !next.includes(url)) {
                next.push(url);
            }
        }
        onChange(next);
    };

    const setAsCover = (idx: number) => {
        if (idx <= 0 || idx >= images.length) return;
        const chosen = images[idx];
        onChange([chosen, ...images.filter((_, i) => i !== idx)]);
    };

    return (
        <div className="space-y-2 sm:col-span-2">
            <Label>{label}</Label>
            <HotelImageUploader
                hotelId={hotelId}
                category={category}
                label="Upload photos (multi-select)"
                disabled={disabled}
                hint={hint}
                onUploaded={async (photos: HotelMediaPhoto[]) => {
                    appendUrls(photos.map((p) => p.url));
                }}
            />

            <div className="flex gap-2">
                <Input
                    value={manualUrl}
                    onChange={(e) => setManualUrl(e.target.value)}
                    placeholder="Or paste an image URL (https://...)"
                    className="h-9 text-xs"
                    disabled={disabled}
                />
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-9 shrink-0"
                    disabled={disabled || !manualUrl.trim()}
                    onClick={() => {
                        appendUrls([manualUrl.trim()]);
                        setManualUrl('');
                    }}
                >
                    <Plus className="w-3.5 h-3.5 mr-1" />
                    Add URL
                </Button>
            </div>

            {images.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                    {images.map((url, idx) => (
                        <div
                            key={`${url}-${idx}`}
                            className="relative group rounded-xl overflow-hidden border border-slate-200 bg-slate-50 aspect-[16/10]"
                        >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src={url}
                                alt={`Photo ${idx + 1}`}
                                className="w-full h-full object-cover"
                            />
                            {idx === 0 ? (
                                <span className="absolute top-1.5 left-1.5 rounded-full bg-brand-primary text-white text-[10px] font-bold px-2 py-0.5 shadow-xs">
                                    Cover
                                </span>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => setAsCover(idx)}
                                    title="Make cover photo"
                                    className="absolute top-1.5 left-1.5 rounded-full bg-black/65 hover:bg-black text-white text-[10px] font-semibold px-2 py-0.5 inline-flex items-center gap-1"
                                >
                                    <Star className="w-2.5 h-2.5" />
                                    Cover
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() =>
                                    onChange(images.filter((_, i) => i !== idx))
                                }
                                aria-label="Remove photo"
                                className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-red-600/90 hover:bg-red-700 text-white flex items-center justify-center shadow-xs"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    ))}
                </div>
            ) : null}
        </div>
    );
}

export function DocumentUploadField({
    label,
    hotelId,
    category,
    url,
    onChange,
    disabled,
}: {
    label: string;
    hotelId?: string;
    category: string;
    url: string | null;
    onChange: (next: string | null) => void;
    disabled?: boolean;
}) {
    const resolved = normalizeProductMediaUrl(url);
    const isPdf = Boolean(resolved && /\.pdf($|\?)/i.test(resolved));

    return (
        <div className="space-y-2 sm:col-span-2">
            <Label>{label}</Label>
            <HotelImageUploader
                hotelId={hotelId}
                category={category}
                label="Upload driver's license (Image or PDF)"
                accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
                multiple={false}
                disabled={disabled}
                hint="Accepted: JPEG, PNG, WebP or PDF. Stored securely in CMS media."
                onUploaded={async (photos: HotelMediaPhoto[]) => {
                    if (photos[0]?.url) {
                        onChange(normalizeProductMediaUrl(photos[0].url));
                    }
                }}
            />
            <Input
                value={url || ''}
                onChange={(e) => onChange(e.target.value || null)}
                placeholder="Or paste license file URL (https://...)"
                className="h-9 text-xs"
                disabled={disabled}
            />
            {resolved ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                        {isPdf ? (
                            <div className="w-10 h-10 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                                <FileText className="w-5 h-5" />
                            </div>
                        ) : (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                                src={resolved}
                                alt="Driver's license"
                                className="w-16 h-11 rounded-lg object-cover border border-emerald-200 shrink-0"
                            />
                        )}
                        <div className="min-w-0">
                            <p className="text-xs font-bold text-emerald-900">
                                Driver&apos;s license attached
                            </p>
                            <a
                                href={resolved}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[11px] text-emerald-700 underline inline-flex items-center gap-1 truncate max-w-xs"
                            >
                                View document
                                <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                        </div>
                    </div>
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => onChange(null)}
                        className="text-red-600 hover:text-red-700 hover:bg-red-50 shrink-0"
                    >
                        <Trash2 className="w-4 h-4" />
                    </Button>
                </div>
            ) : null}
        </div>
    );
}
