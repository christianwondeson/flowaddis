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
    normalizeProductMediaUrl,
    parseTagList,
    type AdminHotelOption,
    type AdminShuttleProduct,
} from '@/lib/admin-products-api';
import {
    DocumentUploadField,
    HotelAssignmentSelect,
    ProductGalleryField,
    TagChipSelector,
} from './product-form-fields';

export type ShuttleFormValues = {
    id?: string;
    hotel_id: string;
    provider_name: string;
    provider_phone: string;
    name: string;
    from: string;
    to: string;
    sites: string[];
    price: string;
    currency: 'ETB' | 'USD';
    price_unit: 'per_trip' | 'per_hour' | 'per_day';
    vehicle_type: string;
    vehicle_brand: string;
    vehicle_model: string;
    plate_number: string;
    capacity: string;
    schedule: string;
    driver_name: string;
    driver_phone: string;
    driver_license_no: string;
    driver_license_url: string | null;
    insurance_ref: string;
    permit_ref: string;
    images: string[];
    gps_tracked: boolean;
    meet_and_greet: boolean;
    child_seat: boolean;
    notes: string;
    status: 'active' | 'inactive' | 'maintenance';
};

const SITE_PRESETS = [
    "Bole Int'l Airport (T1 & T2)",
    'Bole Medhanialem',
    'Kazanchis / UNECA',
    'African Union (AU) HQ',
    'Meskel Square',
    'Sarbet / Old Airport',
    'Piazza / 4 Kilo',
    'Entoto Park',
    'Bishoftu',
];

const SHUTTLE_PRESETS = [
    {
        label: "Bole T2 Int'l ⇄ Hotel (HiAce)",
        name: "Bole International Airport (T2) ⇄ Hotel Lobby",
        from: "Bole International Airport (ADD) Terminal 2 Arrivals",
        to: "Hotel Lobby",
        sites: ["Bole Int'l Airport (T1 & T2)", 'Bole Medhanialem', 'Kazanchis / UNECA'],
        vehicle_type: "Van",
        vehicle_brand: "Toyota",
        vehicle_model: "HiAce GL",
        plate_number: "ET-3-A12345",
        capacity: "8",
        price: "1500",
        price_unit: 'per_trip' as const,
        currency: "ETB" as const,
        schedule: "24/7 On Demand · Flight Delay Tracking Included",
        driver_name: "Dawit Kebede",
        driver_phone: "+251 911 234 567",
        driver_license_no: "AA-DL-44821",
        meet_and_greet: true,
        gps_tracked: true,
        child_seat: false,
        notes: "Driver holds personalized hotel name board at Terminal 2 exit.",
    },
    {
        label: "Bole T1 Domestic ⇄ Hotel (Sedan)",
        name: "Bole Domestic Airport (T1) ⇄ Hotel Lobby",
        from: "Bole Domestic Terminal (T1) Arrivals",
        to: "Hotel Lobby",
        sites: ["Bole Int'l Airport (T1 & T2)", 'Bole Medhanialem'],
        vehicle_type: "Sedan",
        vehicle_brand: "Toyota",
        vehicle_model: "Corolla Executive",
        plate_number: "ET-3-B54321",
        capacity: "3",
        price: "1000",
        price_unit: 'per_trip' as const,
        currency: "ETB" as const,
        schedule: "06:00 – 22:00 Daily",
        driver_name: "Alemayehu Tadesse",
        driver_phone: "+251 922 345 678",
        driver_license_no: "AA-DL-33109",
        meet_and_greet: true,
        gps_tracked: true,
        child_seat: false,
        notes: "Direct hotel shuttle for domestic flight arrivals.",
    },
    {
        label: "Hotel ⇄ UNECA & AU Summit (Coaster)",
        name: "Hotel ⇄ UNECA & African Union Delegate Link",
        from: "Hotel Main Gate",
        to: "UNECA & AU Conference Centers",
        sites: ['Kazanchis / UNECA', 'African Union (AU) HQ', 'Meskel Square'],
        vehicle_type: "Minibus",
        vehicle_brand: "Toyota",
        vehicle_model: "Coaster 22-Seater",
        plate_number: "ET-3-C98765",
        capacity: "18",
        price: "1200",
        price_unit: 'per_trip' as const,
        currency: "ETB" as const,
        schedule: "Every 45 mins (07:30 – 19:30)",
        driver_name: "Yonas Bekele",
        driver_phone: "+251 933 456 789",
        driver_license_no: "AA-DL-77210",
        meet_and_greet: false,
        gps_tracked: true,
        child_seat: false,
        notes: "Hourly shuttle during UNECA & AU summit hours.",
    },
    {
        label: "Entoto & City VIP Tour (SUV 4x4)",
        name: "Addis City & Entoto Park VIP SUV Transfer",
        from: "Hotel Concierge Desk",
        to: "Entoto Natural Park & Landmarks",
        sites: ['Entoto Park', 'Piazza / 4 Kilo', 'Meskel Square'],
        vehicle_type: "SUV",
        vehicle_brand: "Toyota",
        vehicle_model: "Land Cruiser Prado",
        plate_number: "ET-3-D11223",
        capacity: "4",
        price: "3500",
        price_unit: 'per_trip' as const,
        currency: "ETB" as const,
        schedule: "09:00 & 14:00 (Round-trip + 3h wait)",
        driver_name: "Henok Girma",
        driver_phone: "+251 955 678 901",
        driver_license_no: "AA-DL-88412",
        meet_and_greet: true,
        gps_tracked: true,
        child_seat: true,
        notes: "Includes round-trip and 3 hours wait at Entoto Park.",
    },
];

function buildInitialState(
    initial?: Partial<AdminShuttleProduct> | null,
    defaultHotelId?: string,
): ShuttleFormValues {
    return {
        id: initial?.id,
        hotel_id: initial?.hotel_id || defaultHotelId || PLATFORM_HOTEL_VALUE,
        provider_name: initial?.provider_name || '',
        provider_phone: initial?.provider_phone || '',
        name: initial?.name || '',
        from: initial?.from || '',
        to: initial?.to || '',
        sites: parseTagList(initial?.sites),
        price:
            initial?.price !== undefined && initial?.price !== null
                ? String(initial.price)
                : '',
        currency: initial?.currency === 'USD' ? 'USD' : 'ETB',
        price_unit:
            initial?.price_unit === 'per_hour' || initial?.price_unit === 'per_day'
                ? initial.price_unit
                : 'per_trip',
        vehicle_type: initial?.vehicle_type || 'Van',
        vehicle_brand: initial?.vehicle_brand || '',
        vehicle_model: initial?.vehicle_model || '',
        plate_number: initial?.plate_number || '',
        capacity: String(initial?.capacity ?? 4),
        schedule: initial?.schedule || '',
        driver_name: initial?.driver_name || '',
        driver_phone: initial?.driver_phone || '',
        driver_license_no: initial?.driver_license_no || '',
        driver_license_url: normalizeProductMediaUrl(initial?.driver_license_url),
        insurance_ref: initial?.insurance_ref || '',
        permit_ref: initial?.permit_ref || '',
        images: normalizeProductImages(initial?.image_url, initial?.images),
        gps_tracked: initial?.gps_tracked ?? true,
        meet_and_greet: initial?.meet_and_greet ?? true,
        child_seat: initial?.child_seat ?? false,
        notes: initial?.notes || '',
        status:
            initial?.status === 'inactive' || initial?.status === 'maintenance'
                ? initial.status
                : 'active',
    };
}

type Props = {
    fixedHotelId?: string;
    hotels?: AdminHotelOption[];
    initialValue?: Partial<AdminShuttleProduct> | null;
    saving?: boolean;
    onCancel?: () => void;
    onSubmit: (values: ShuttleFormValues) => Promise<void>;
};

export function ShuttleProductEditor({
    fixedHotelId,
    hotels,
    initialValue,
    saving = false,
    onCancel,
    onSubmit,
}: Props) {
    const [form, setForm] = useState<ShuttleFormValues>(() =>
        buildInitialState(initialValue, fixedHotelId),
    );

    useEffect(() => {
        setForm(buildInitialState(initialValue, fixedHotelId));
    }, [initialValue, fixedHotelId]);

    const setField = <K extends keyof ShuttleFormValues>(
        key: K,
        value: ShuttleFormValues[K],
    ) => setForm((prev) => ({ ...prev, [key]: value }));

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!form.name.trim() || !form.from.trim() || !form.to.trim()) {
            toast.error('Route name, From, and To locations are required');
            return;
        }
        if (form.plate_number.replace(/\s/g, '').length < 3) {
            toast.error('Vehicle plate number is required (e.g. ET-3-A12345)');
            return;
        }
        const priceNum = Number(form.price);
        if (form.price.trim() === '' || !Number.isFinite(priceNum) || priceNum < 0) {
            toast.error('Enter a valid price');
            return;
        }
        if (!form.driver_license_no.trim() && !form.driver_license_url) {
            toast.error("Provide driver's license number or upload license document");
            return;
        }

        await onSubmit({
            ...form,
            name: form.name.trim(),
            from: form.from.trim(),
            to: form.to.trim(),
            vehicle_brand: form.vehicle_brand.trim(),
            vehicle_model: form.vehicle_model.trim(),
            plate_number: form.plate_number.trim().toUpperCase(),
            driver_name: form.driver_name.trim(),
            driver_phone: form.driver_phone.trim(),
            driver_license_no: form.driver_license_no.trim(),
            schedule: form.schedule.trim(),
            insurance_ref: form.insurance_ref.trim(),
            permit_ref: form.permit_ref.trim(),
            notes: form.notes.trim(),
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
                            Ethiopian Hotel Shuttle Presets
                        </span>
                        <span className="text-[11px] text-slate-500">1-click autofill</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        {SHUTTLE_PRESETS.map((p) => (
                            <button
                                key={p.label}
                                type="button"
                                onClick={() => {
                                    setForm((prev) => ({
                                        ...prev,
                                        name: p.name,
                                        from: p.from,
                                        to: p.to,
                                        sites: p.sites,
                                        vehicle_type: p.vehicle_type,
                                        vehicle_brand: p.vehicle_brand,
                                        vehicle_model: p.vehicle_model,
                                        plate_number: p.plate_number,
                                        capacity: p.capacity,
                                        price: p.price,
                                        price_unit: p.price_unit,
                                        currency: p.currency,
                                        schedule: p.schedule,
                                        driver_name: p.driver_name,
                                        driver_phone: p.driver_phone,
                                        driver_license_no: p.driver_license_no,
                                        meet_and_greet: p.meet_and_greet,
                                        gps_tracked: p.gps_tracked,
                                        child_seat: p.child_seat,
                                        notes: p.notes,
                                    }));
                                    toast.info(`Filled preset: ${p.label}`);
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
                    onChange={(next) => setField('hotel_id', next)}
                    hotels={hotels}
                    disabled={saving}
                    providerName={form.provider_name}
                    providerPhone={form.provider_phone}
                    onProviderNameChange={(v) => setField('provider_name', v)}
                    onProviderPhoneChange={(v) => setField('provider_phone', v)}
                    providerNamePlaceholder="e.g. Addis Express Car Rental / Executive Fleet"
                />
            ) : null}

            <div className="space-y-1.5 sm:col-span-2">
                <Label>Route / Transfer Name *</Label>
                <Input
                    value={form.name}
                    onChange={(e) => setField('name', e.target.value)}
                    placeholder="Bole Airport (T2) ⇄ Hotel Private Transfer"
                    required
                />
            </div>

            <div className="space-y-1.5">
                <Label>Pickup From *</Label>
                <Input
                    value={form.from}
                    onChange={(e) => setField('from', e.target.value)}
                    placeholder="Bole International Airport (ADD)"
                    required
                />
            </div>

            <div className="space-y-1.5">
                <Label>Drop-off To *</Label>
                <Input
                    value={form.to}
                    onChange={(e) => setField('to', e.target.value)}
                    placeholder="Hotel Lobby / Kazanchis"
                    required
                />
            </div>

            <TagChipSelector
                label="Covered Sites & Pickup Areas"
                presets={SITE_PRESETS}
                selected={form.sites}
                onChange={(next) => setField('sites', next)}
                customPlaceholder="Add site or neighborhood (e.g. Summit, CMC, Gerji)"
            />

            <div className="space-y-1.5">
                <Label>Vehicle Type</Label>
                <select
                    className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                    value={form.vehicle_type}
                    onChange={(e) => setField('vehicle_type', e.target.value)}
                >
                    <option value="Sedan">Sedan</option>
                    <option value="Van">Van / HiAce</option>
                    <option value="Minibus">Minibus / Coaster</option>
                    <option value="SUV">SUV / 4x4</option>
                    <option value="Bus">Coach Bus</option>
                </select>
            </div>

            <div className="space-y-1.5">
                <Label>Plate Number *</Label>
                <Input
                    value={form.plate_number}
                    onChange={(e) => setField('plate_number', e.target.value)}
                    placeholder="ET-3-A12345"
                    required
                />
            </div>

            <div className="space-y-1.5">
                <Label>Vehicle Brand</Label>
                <Input
                    value={form.vehicle_brand}
                    onChange={(e) => setField('vehicle_brand', e.target.value)}
                    placeholder="Toyota, Hyundai, Mercedes-Benz..."
                />
            </div>

            <div className="space-y-1.5">
                <Label>Vehicle Model</Label>
                <Input
                    value={form.vehicle_model}
                    onChange={(e) => setField('vehicle_model', e.target.value)}
                    placeholder="HiAce, Coaster, Corolla, Prado..."
                />
            </div>

            <div className="space-y-1.5">
                <Label>Passenger Capacity *</Label>
                <Input
                    type="number"
                    min={1}
                    value={form.capacity}
                    onChange={(e) => setField('capacity', e.target.value)}
                    required
                />
            </div>

            <div className="space-y-1.5">
                <Label>Schedule / Operating Hours</Label>
                <Input
                    value={form.schedule}
                    onChange={(e) => setField('schedule', e.target.value)}
                    placeholder="24/7 On Demand · Every 45 mins"
                />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
                <Label>Fare Price &amp; Billing Unit *</Label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <Input
                        type="number"
                        min={0}
                        value={form.price}
                        onChange={(e) => setField('price', e.target.value)}
                        placeholder="1500"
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
                                e.target.value as ShuttleFormValues['price_unit'],
                            )
                        }
                    >
                        <option value="per_trip">Per trip</option>
                        <option value="per_hour">Per hour</option>
                        <option value="per_day">Per day</option>
                    </select>
                </div>
            </div>

            <div className="space-y-1.5">
                <Label>Driver Name</Label>
                <Input
                    value={form.driver_name}
                    onChange={(e) => setField('driver_name', e.target.value)}
                    placeholder="Dawit Kebede"
                />
            </div>

            <div className="space-y-1.5">
                <Label>Driver Phone</Label>
                <Input
                    value={form.driver_phone}
                    onChange={(e) => setField('driver_phone', e.target.value)}
                    placeholder="+251 911 234 567"
                />
            </div>

            <div className="space-y-1.5">
                <Label>Driver&apos;s License Number *</Label>
                <Input
                    value={form.driver_license_no}
                    onChange={(e) =>
                        setField('driver_license_no', e.target.value)
                    }
                    placeholder="AA-DL-123456"
                />
            </div>

            <div className="space-y-1.5">
                <Label>Transport Permit / Insurance Ref</Label>
                <div className="grid grid-cols-2 gap-2">
                    <Input
                        value={form.permit_ref}
                        onChange={(e) => setField('permit_ref', e.target.value)}
                        placeholder="Permit #"
                    />
                    <Input
                        value={form.insurance_ref}
                        onChange={(e) =>
                            setField('insurance_ref', e.target.value)
                        }
                        placeholder="Insurance #"
                    />
                </div>
            </div>

            <DocumentUploadField
                label="Driver's License Copy / Document"
                hotelId={uploadHotelId}
                category="shuttle-license"
                url={form.driver_license_url}
                onChange={(next) => setField('driver_license_url', next)}
                disabled={saving}
            />

            <ProductGalleryField
                label="Vehicle Photo Gallery"
                hotelId={uploadHotelId}
                category="shuttle"
                images={form.images}
                onChange={(next) => setField('images', next)}
                disabled={saving}
                hint="Upload exterior & interior vehicle photos. First image appears on the card."
            />

            <div className="sm:col-span-2 flex flex-wrap gap-4 text-sm pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                        type="checkbox"
                        checked={form.gps_tracked}
                        onChange={(e) =>
                            setField('gps_tracked', e.target.checked)
                        }
                    />
                    GPS tracked
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                        type="checkbox"
                        checked={form.meet_and_greet}
                        onChange={(e) =>
                            setField('meet_and_greet', e.target.checked)
                        }
                    />
                    Airport Meet &amp; greet
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                        type="checkbox"
                        checked={form.child_seat}
                        onChange={(e) =>
                            setField('child_seat', e.target.checked)
                        }
                    />
                    Child seat available
                </label>
            </div>

            <div className="space-y-1.5">
                <Label>Operational Notes</Label>
                <Input
                    value={form.notes}
                    onChange={(e) => setField('notes', e.target.value)}
                    placeholder="Pickup sign text, luggage allowance, wait time..."
                />
            </div>

            <div className="space-y-1.5">
                <Label>Vehicle Status</Label>
                <select
                    className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                    value={form.status}
                    onChange={(e) =>
                        setField(
                            'status',
                            e.target.value === 'inactive' ||
                                e.target.value === 'maintenance'
                                ? e.target.value
                                : 'active',
                        )
                    }
                >
                    <option value="active">Active (Bookable by guests)</option>
                    <option value="maintenance">Maintenance</option>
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
                        'Save shuttle changes'
                    ) : (
                        'Add shuttle'
                    )}
                </Button>
            </div>
        </form>
    );
}
