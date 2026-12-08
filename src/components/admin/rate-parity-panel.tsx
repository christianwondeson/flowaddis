'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    AlertTriangle,
    ArrowRightLeft,
    BedDouble,
    Building2,
    CheckCircle2,
    Clock,
    ExternalLink,
    Globe,
    Loader2,
    Plus,
    RefreshCw,
    Save,
    Search,
    ShieldCheck,
    Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { auth } from '@/lib/firebase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatCurrency } from '@/lib/currency';
import { usdToEtbDisplay } from '@/lib/etb-usd';
import {
    computeEthiopianHotelTaxBreakdown,
    getOverrideFreshness,
    type RoomRateOverrideRule,
} from '@/lib/hotels/hotel-pricing-normalize';

type RateParityStatus =
    | 'matched'
    | 'rapidapi_higher'
    | 'rapidapi_lower'
    | 'website_unreadable'
    | 'manual_verified'
    | 'unchecked';

interface RateOverrideRow {
    id: string;
    rapidapi_hotel_id: string | null;
    hotel_id: string | null;
    gds_hotel_id?: string | null;
    hotel_name: string;
    official_website_url: string | null;
    verified_nightly_etb: number | null;
    verified_currency: string;
    taxes_included: boolean;
    tax_policy?: string;
    override_search_price: boolean;
    room_overrides?: RoomRateOverrideRule[];
    last_rapidapi_usd: number | null;
    last_rapidapi_etb: number | null;
    last_website_price: number | null;
    last_website_currency: string | null;
    parity_status: RateParityStatus;
    drift_percent: number | null;
    parity_notes: string | null;
    last_checked_at: string | null;
    updated_at: string;
}

interface WebsiteCandidate {
    amount: number;
    currency: string;
    source?: string;
    confidence?: string;
    snippet?: string;
    etb_equivalent?: number;
}

interface RapidApiRoomSummary {
    room_id: string | null;
    room_name: string;
    bed_configuration: string | null;
    mealplan: string | null;
    rapidapi_nightly_usd: number | null;
    rapidapi_nightly_etb: number;
    excluded_taxes_etb: number;
    taxes_included: boolean;
}

interface GdsRoomOffer {
    offer_id: string;
    room_category: string;
    bed_type: string | null;
    description: string | null;
    nightly_base: number;
    nightly_total: number;
    stay_total: number;
    taxes_total: number;
    currency: string;
}

interface ParityCheckResult {
    hotel_name: string;
    rapidapi_hotel_id: string | null;
    hotel_id: string | null;
    gds_hotel_id: string | null;
    check_in: string;
    check_out: string;
    fx_etb_per_usd: number;
    fx_source: string;
    rapidapi_nightly_usd: number | null;
    rapidapi_nightly_etb: number | null;
    rapidapi_error: string | null;
    rapidapi_rooms?: RapidApiRoomSummary[];
    gds?: {
        configured: boolean;
        status: string;
        offers: GdsRoomOffer[];
        message: string | null;
    };
    existing_override?: RateOverrideRow | null;
    direct_db_nightly_etb: number | null;
    website_fetch_status: string;
    website_message: string | null;
    website_candidates: WebsiteCandidate[];
    website_top_etb: number | null;
    recommended_verified_etb: number | null;
    drift_percent: number | null;
    parity_status: RateParityStatus;
}

interface DirectHotelOption {
    id: string;
    name: string;
    city?: string | null;
    status?: string | null;
}

interface SearchHotelOption {
    id: string;
    name: string;
    price?: number;
    nightlyPrice?: number;
    city?: string;
    inventorySource?: string;
    priceSource?: string;
    officialWebsiteUrl?: string | null;
    rateDriftPercent?: number | null;
}

interface EditableRoomDraft {
    key: string;
    room_id: string | null;
    room_name: string;
    bed_type: string | null;
    mealplan: string | null;
    rapidapi_nightly_usd: number | null;
    rapidapi_nightly_etb: number | null;
    excluded_taxes_etb: number;
    base_input: string;
    currency: 'ETB' | 'USD';
    apply_et_vat_service: boolean;
    taxes_included: boolean;
    override_enabled: boolean;
    notes: string;
}

const FLAGSHIP_QUICK_SEARCHES = [
    {
        label: 'Ethiopian Skylight',
        query: 'Ethiopian Skylight Hotel',
        website: 'https://www.ethiopianskylighthotel.com',
    },
    {
        label: 'Best Western',
        query: 'Best Western Plus Addis Ababa',
        website: 'https://www.bestwestern.com',
    },
    {
        label: 'Radisson Blu',
        query: 'Radisson Blu Hotel Addis Ababa',
        website: 'https://www.radissonhotels.com/en-us/hotels/radisson-blu-addis-ababa',
    },
];

function defaultStayDates(): { checkIn: string; checkOut: string } {
    const start = new Date();
    start.setDate(start.getDate() + 1);
    const end = new Date(start);
    end.setDate(start.getDate() + 1);
    return {
        checkIn: start.toISOString().slice(0, 10),
        checkOut: end.toISOString().slice(0, 10),
    };
}

function safeHttpUrl(raw?: string | null): string | null {
    if (!raw) return null;
    try {
        const parsed = new URL(raw.trim());
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            return parsed.toString();
        }
        return null;
    } catch {
        return null;
    }
}

function statusBadgeMeta(status: RateParityStatus): {
    label: string;
    className: string;
} {
    switch (status) {
        case 'matched':
            return {
                label: 'Parity Matched',
                className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
            };
        case 'rapidapi_higher':
            return {
                label: 'RapidAPI Overpriced',
                className: 'bg-rose-50 text-rose-700 border-rose-200',
            };
        case 'rapidapi_lower':
            return {
                label: 'RapidAPI Lower',
                className: 'bg-amber-50 text-amber-800 border-amber-200',
            };
        case 'website_unreadable':
            return {
                label: 'JS Booking Engine',
                className: 'bg-slate-100 text-slate-700 border-slate-200',
            };
        case 'manual_verified':
            return {
                label: 'Manually Verified',
                className: 'bg-blue-50 text-blue-700 border-blue-200',
            };
        default:
            return {
                label: 'Unchecked',
                className: 'bg-gray-50 text-gray-600 border-gray-200',
            };
    }
}

function mergeRoomDrafts(
    rapidRooms: RapidApiRoomSummary[],
    savedRooms: RoomRateOverrideRule[] | undefined,
): EditableRoomDraft[] {
    const drafts: EditableRoomDraft[] = [];
    const consumedRuleIndices = new Set<number>();

    const findMatchingSaved = (rr: RapidApiRoomSummary): { rule: RoomRateOverrideRule; idx: number } | null => {
        if (!Array.isArray(savedRooms)) return null;
        if (rr.room_id) {
            const i = savedRooms.findIndex((s) => s.room_id === rr.room_id);
            if (i >= 0) return { rule: savedRooms[i], idx: i };
        }
        const lower = rr.room_name.trim().toLowerCase();
        const i = savedRooms.findIndex((s) => s.room_name.trim().toLowerCase() === lower);
        if (i >= 0) return { rule: savedRooms[i], idx: i };
        return null;
    };

    for (let idx = 0; idx < rapidRooms.length; idx++) {
        const rr = rapidRooms[idx];
        const saved = findMatchingSaved(rr);
        if (saved) consumedRuleIndices.add(saved.idx);
        const rule = saved?.rule;
        const baseInput =
            rule?.apply_et_vat_service && rule?.base_nightly_rate
                ? String(rule.base_nightly_rate)
                : rule?.verified_nightly_rate
                  ? String(rule.verified_nightly_rate)
                  : '';

        drafts.push({
            key: rr.room_id || `rr-${idx}`,
            room_id: rr.room_id,
            room_name: rr.room_name,
            bed_type: rule?.bed_type || rr.bed_configuration,
            mealplan: rr.mealplan,
            rapidapi_nightly_usd: rr.rapidapi_nightly_usd,
            rapidapi_nightly_etb: rr.rapidapi_nightly_etb,
            excluded_taxes_etb: rr.excluded_taxes_etb,
            base_input: baseInput,
            currency: rule?.currency === 'USD' ? 'USD' : 'ETB',
            apply_et_vat_service: Boolean(rule?.apply_et_vat_service),
            taxes_included: rule ? Boolean(rule.taxes_included) : true,
            override_enabled: rule ? rule.override_enabled !== false : Boolean(baseInput),
            notes: rule?.notes || '',
        });
    }

    // Preserve any custom/saved rooms that RapidAPI didn't return in the current date slice
    if (Array.isArray(savedRooms)) {
        savedRooms.forEach((s, idx) => {
            if (consumedRuleIndices.has(idx)) return;
            const baseInput =
                s.apply_et_vat_service && s.base_nightly_rate
                    ? String(s.base_nightly_rate)
                    : s.verified_nightly_rate > 0
                      ? String(s.verified_nightly_rate)
                      : '';
            drafts.push({
                key: s.room_id || `saved-${idx}`,
                room_id: s.room_id || null,
                room_name: s.room_name,
                bed_type: s.bed_type || null,
                mealplan: null,
                rapidapi_nightly_usd: null,
                rapidapi_nightly_etb: s.rapidapi_nightly_etb ?? null,
                excluded_taxes_etb: 0,
                base_input: baseInput,
                currency: s.currency === 'USD' ? 'USD' : 'ETB',
                apply_et_vat_service: Boolean(s.apply_et_vat_service),
                taxes_included: Boolean(s.taxes_included),
                override_enabled: s.override_enabled !== false,
                notes: s.notes || '',
            });
        });
    }

    return drafts;
}

export function RateParityPanel() {
    const initialDates = useMemo(() => defaultStayDates(), []);

    const [overrides, setOverrides] = useState<RateOverrideRow[]>([]);
    const [loadingOverrides, setLoadingOverrides] = useState(true);
    const [directHotels, setDirectHotels] = useState<DirectHotelOption[]>([]);

    const [hotelSearchQuery, setHotelSearchQuery] = useState('Addis Ababa');
    const [searchResults, setSearchResults] = useState<SearchHotelOption[]>([]);
    const [searchingHotels, setSearchingHotels] = useState(false);

    const [hotelName, setHotelName] = useState('');
    const [rapidapiHotelId, setRapidapiHotelId] = useState('');
    const [directHotelId, setDirectHotelId] = useState('');
    const [gdsHotelId, setGdsHotelId] = useState('');
    const [officialWebsiteUrl, setOfficialWebsiteUrl] = useState('');
    const [checkIn, setCheckIn] = useState(initialDates.checkIn);
    const [checkOut, setCheckOut] = useState(initialDates.checkOut);
    const [seedRapidApiEtb, setSeedRapidApiEtb] = useState('');

    const [verifiedNightlyEtb, setVerifiedNightlyEtb] = useState('');
    const [applyHotelTaxAddOn, setApplyHotelTaxAddOn] = useState(false);
    const [taxesIncluded, setTaxesIncluded] = useState(true);
    const [overrideSearchPrice, setOverrideSearchPrice] = useState(true);
    const [parityNotes, setParityNotes] = useState('');
    const [roomDrafts, setRoomDrafts] = useState<EditableRoomDraft[]>([]);

    const [checking, setChecking] = useState(false);
    const [saving, setSaving] = useState(false);
    const [refreshingStale, setRefreshingStale] = useState(false);
    const [togglingId, setTogglingId] = useState<string | null>(null);
    const [checkResult, setCheckResult] = useState<ParityCheckResult | null>(null);
    const [tableFilter, setTableFilter] = useState('');

    const getAuthHeaders = useCallback(async () => {
        const token = await auth?.currentUser?.getIdToken();
        if (!token) {
            throw new Error('Admin session expired — please sign in again');
        }
        return {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
        };
    }, []);

    const loadData = useCallback(async () => {
        setLoadingOverrides(true);
        try {
            const headers = await getAuthHeaders();
            const [parityRes, hotelsRes] = await Promise.all([
                fetch('/api/admin/rate-parity', { headers, cache: 'no-store' }),
                fetch('/api/admin/hotels', { headers, cache: 'no-store' }),
            ]);

            if (parityRes.ok) {
                const rows = (await parityRes.json()) as RateOverrideRow[];
                setOverrides(Array.isArray(rows) ? rows : []);
            } else {
                const err = (await parityRes.json().catch(() => ({}))) as {
                    error?: string;
                };
                toast.error(err.error || 'Could not load rate parity overrides');
            }

            if (hotelsRes.ok) {
                const rawHotels = (await hotelsRes.json()) as
                    | DirectHotelOption[]
                    | { data?: DirectHotelOption[]; hotels?: DirectHotelOption[] };
                const list = Array.isArray(rawHotels)
                    ? rawHotels
                    : rawHotels?.data || rawHotels?.hotels || [];
                setDirectHotels(Array.isArray(list) ? list : []);
            }
        } catch (err) {
            toast.error(
                err instanceof Error ? err.message : 'Failed to load rate parity workspace',
            );
        } finally {
            setLoadingOverrides(false);
        }
    }, [getAuthHeaders]);

    useEffect(() => {
        void loadData();
    }, [loadData]);

    const handleSearchLiveHotels = async (overrideQuery?: string, presetWebsite?: string) => {
        const q = (overrideQuery ?? hotelSearchQuery).trim() || 'Addis Ababa';
        if (overrideQuery) setHotelSearchQuery(overrideQuery);
        setSearchingHotels(true);
        try {
            const params = new URLSearchParams({
                query: q,
                checkIn,
                checkOut,
                adults: '2',
                rooms: '1',
                pageSize: '20',
            });
            const res = await fetch(`/api/hotels/search?${params.toString()}`, {
                cache: 'no-store',
            });
            if (!res.ok) {
                throw new Error(`Hotel search failed (${res.status})`);
            }
            const payload = (await res.json()) as {
                hotels?: SearchHotelOption[];
            };
            const list = Array.isArray(payload?.hotels) ? payload.hotels : [];
            setSearchResults(list);
            if (presetWebsite && list.length > 0 && !officialWebsiteUrl.trim()) {
                setOfficialWebsiteUrl(presetWebsite);
            }
            if (list.length === 0) {
                toast.info(`No hotels matched "${q}"`);
            }
        } catch (err) {
            toast.error(
                err instanceof Error ? err.message : 'Failed to fetch live hotels',
            );
        } finally {
            setSearchingHotels(false);
        }
    };

    const selectLiveHotel = (hotel: SearchHotelOption) => {
        const existing = overrides.find(
            (ov) => ov.rapidapi_hotel_id === hotel.id || ov.hotel_id === hotel.id,
        );
        const isDirectUuid =
            hotel.inventorySource === 'direct' ||
            /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(hotel.id);

        setHotelName(hotel.name);
        if (isDirectUuid) {
            setDirectHotelId(hotel.id);
            setRapidapiHotelId('');
        } else {
            setRapidapiHotelId(hotel.id);
            setDirectHotelId('');
        }
        setGdsHotelId(existing?.gds_hotel_id || '');
        const liveNightly = Number(hotel.nightlyPrice ?? hotel.price ?? 0);
        setSeedRapidApiEtb(liveNightly > 0 ? String(Math.round(liveNightly)) : '');
        setOfficialWebsiteUrl(
            existing?.official_website_url || hotel.officialWebsiteUrl || officialWebsiteUrl || '',
        );
        setVerifiedNightlyEtb(
            existing?.verified_nightly_etb != null
                ? String(existing.verified_nightly_etb)
                : '',
        );
        setTaxesIncluded(existing?.taxes_included ?? true);
        setApplyHotelTaxAddOn(false);
        setOverrideSearchPrice(existing?.override_search_price ?? true);
        setParityNotes(existing?.parity_notes || '');
        setRoomDrafts(mergeRoomDrafts([], existing?.room_overrides));
        setCheckResult(null);
    };

    const loadOverrideIntoForm = (row: RateOverrideRow) => {
        setHotelName(row.hotel_name);
        setRapidapiHotelId(row.rapidapi_hotel_id || '');
        setDirectHotelId(row.hotel_id || '');
        setGdsHotelId(row.gds_hotel_id || '');
        setOfficialWebsiteUrl(row.official_website_url || '');
        setSeedRapidApiEtb(
            row.last_rapidapi_etb != null ? String(row.last_rapidapi_etb) : '',
        );
        setVerifiedNightlyEtb(
            row.verified_nightly_etb != null ? String(row.verified_nightly_etb) : '',
        );
        setTaxesIncluded(row.taxes_included);
        setApplyHotelTaxAddOn(false);
        setOverrideSearchPrice(row.override_search_price);
        setParityNotes(row.parity_notes || '');
        setRoomDrafts(mergeRoomDrafts([], row.room_overrides));
        setCheckResult(null);
    };

    const handleRunCrossCheck = async (e: React.FormEvent) => {
        e.preventDefault();
        if (
            !rapidapiHotelId.trim() &&
            !directHotelId.trim() &&
            !gdsHotelId.trim() &&
            !officialWebsiteUrl.trim()
        ) {
            toast.error(
                'Provide a RapidAPI Hotel ID, Direct Hotel UUID, GDS ID, or Official Website URL.',
            );
            return;
        }
        setChecking(true);
        try {
            const headers = await getAuthHeaders();
            const parsedSeed = Number.parseFloat(seedRapidApiEtb);
            const parsedVerified = Number.parseFloat(verifiedNightlyEtb);
            const res = await fetch('/api/admin/rate-parity/check', {
                method: 'POST',
                headers,
                body: JSON.stringify({
                    hotel_name: hotelName.trim() || undefined,
                    rapidapi_hotel_id: rapidapiHotelId.trim() || undefined,
                    hotel_id: directHotelId.trim() || undefined,
                    gds_hotel_id: gdsHotelId.trim() || undefined,
                    official_website_url: officialWebsiteUrl.trim() || undefined,
                    checkIn,
                    checkOut,
                    rapidapi_price_etb:
                        Number.isFinite(parsedSeed) && parsedSeed > 0
                            ? parsedSeed
                            : undefined,
                    verified_nightly_etb:
                        Number.isFinite(parsedVerified) && parsedVerified > 0
                            ? parsedVerified
                            : undefined,
                }),
            });
            const data = (await res.json().catch(() => ({}))) as ParityCheckResult & {
                error?: string;
            };
            if (!res.ok) {
                throw new Error(data.error || 'Cross-check failed');
            }
            setCheckResult(data);
            if (!hotelName.trim() && data.hotel_name) {
                setHotelName(data.hotel_name);
            }
            if (!verifiedNightlyEtb.trim() && data.recommended_verified_etb) {
                setVerifiedNightlyEtb(String(Math.round(data.recommended_verified_etb)));
            }
            const existingRules =
                data.existing_override?.room_overrides ??
                overrides.find(
                    (ov) =>
                        (data.rapidapi_hotel_id &&
                            ov.rapidapi_hotel_id === data.rapidapi_hotel_id) ||
                        (data.hotel_id && ov.hotel_id === data.hotel_id),
                )?.room_overrides;
            setRoomDrafts(mergeRoomDrafts(data.rapidapi_rooms || [], existingRules));
            toast.success(
                `Cross-check done (${data.rapidapi_rooms?.length ?? 0} room tiers loaded)`,
            );
        } catch (err) {
            toast.error(
                err instanceof Error ? err.message : 'Cross-check request failed',
            );
        } finally {
            setChecking(false);
        }
    };

    const updateRoomDraft = (key: string, patch: Partial<EditableRoomDraft>) => {
        setRoomDrafts((prev) =>
            prev.map((row) => (row.key === key ? { ...row, ...patch } : row)),
        );
    };

    const addCustomRoomDraft = () => {
        setRoomDrafts((prev) => [
            ...prev,
            {
                key: `custom-${Date.now()}`,
                room_id: null,
                room_name: '',
                bed_type: '',
                mealplan: null,
                rapidapi_nightly_usd: null,
                rapidapi_nightly_etb: null,
                excluded_taxes_etb: 0,
                base_input: '',
                currency: 'ETB',
                apply_et_vat_service: true,
                taxes_included: true,
                override_enabled: true,
                notes: '',
            },
        ]);
    };

    const removeRoomDraft = (key: string) => {
        setRoomDrafts((prev) => prev.filter((r) => r.key !== key));
    };

    const activeFx = checkResult?.fx_etb_per_usd || 162;

    const effectiveHotelTaxPreview = useMemo(() => {
        const raw = Number.parseFloat(verifiedNightlyEtb);
        if (!Number.isFinite(raw) || raw <= 0) return null;
        return computeEthiopianHotelTaxBreakdown(raw, applyHotelTaxAddOn);
    }, [verifiedNightlyEtb, applyHotelTaxAddOn]);

    const handleSaveOverride = async () => {
        const trimmedName = hotelName.trim();
        if (!trimmedName) {
            toast.error('Hotel name is required to save an override');
            return;
        }
        if (!rapidapiHotelId.trim() && !directHotelId.trim()) {
            toast.error('Enter either a RapidAPI Hotel ID or a Direct Hotel UUID');
            return;
        }

        const serializedRoomOverrides: RoomRateOverrideRule[] = [];
        for (const row of roomDrafts) {
            const name = row.room_name.trim();
            if (!name) continue;
            const entered = Number.parseFloat(row.base_input);
            if (!Number.isFinite(entered) || entered <= 0) continue;

            const taxCalc = computeEthiopianHotelTaxBreakdown(
                entered,
                row.apply_et_vat_service,
            );
            const finalEtbForDrift =
                row.currency === 'USD'
                    ? usdToEtbDisplay(taxCalc.allInclusiveAmount, activeFx)
                    : taxCalc.allInclusiveAmount;
            const driftPercent =
                row.rapidapi_nightly_etb && row.rapidapi_nightly_etb > 0
                    ? Math.round(
                          ((row.rapidapi_nightly_etb - finalEtbForDrift) /
                              finalEtbForDrift) *
                              10_000,
                      ) / 100
                    : null;

            serializedRoomOverrides.push({
                room_id: row.room_id || null,
                room_name: name,
                bed_type: row.bed_type || null,
                verified_nightly_rate: taxCalc.allInclusiveAmount,
                base_nightly_rate: row.apply_et_vat_service
                    ? taxCalc.baseAmount
                    : null,
                currency: row.currency,
                taxes_included: row.apply_et_vat_service ? true : row.taxes_included,
                apply_et_vat_service: row.apply_et_vat_service,
                override_enabled: row.override_enabled,
                rapidapi_nightly_etb: row.rapidapi_nightly_etb,
                drift_percent: driftPercent,
                notes: row.notes.trim() || null,
            });
        }

        const finalHotelVerifiedEtb = effectiveHotelTaxPreview?.allInclusiveAmount ?? null;
        const hasActiveRoomOverride = serializedRoomOverrides.some(
            (r) => r.override_enabled && r.verified_nightly_rate > 0,
        );

        if (
            overrideSearchPrice &&
            !hasActiveRoomOverride &&
            (!finalHotelVerifiedEtb || finalHotelVerifiedEtb <= 0)
        ) {
            toast.error(
                'Enter a hotel starting ETB rate or verify at least one bedroom rate before activating override.',
            );
            return;
        }

        setSaving(true);
        try {
            const headers = await getAuthHeaders();
            const topCandidate = checkResult?.website_candidates?.[0];
            const res = await fetch('/api/admin/rate-parity', {
                method: 'PUT',
                headers,
                body: JSON.stringify({
                    rapidapi_hotel_id: rapidapiHotelId.trim() || undefined,
                    hotel_id: directHotelId.trim() || undefined,
                    gds_hotel_id: gdsHotelId.trim() || undefined,
                    hotel_name: trimmedName,
                    official_website_url: officialWebsiteUrl.trim() || undefined,
                    verified_nightly_etb: finalHotelVerifiedEtb,
                    verified_currency: 'ETB',
                    taxes_included: applyHotelTaxAddOn ? true : taxesIncluded,
                    tax_policy: applyHotelTaxAddOn
                        ? 'et_vat_service_added'
                        : taxesIncluded
                          ? 'all_inclusive'
                          : 'taxes_excluded',
                    override_search_price: overrideSearchPrice,
                    room_overrides: serializedRoomOverrides,
                    last_rapidapi_usd: checkResult?.rapidapi_nightly_usd ?? undefined,
                    last_rapidapi_etb:
                        checkResult?.rapidapi_nightly_etb ??
                        (Number.isFinite(Number.parseFloat(seedRapidApiEtb))
                            ? Number.parseFloat(seedRapidApiEtb)
                            : undefined),
                    last_website_price: topCandidate?.amount ?? undefined,
                    last_website_currency:
                        topCandidate?.currency === 'USD' || topCandidate?.currency === 'ETB'
                            ? topCandidate.currency
                            : undefined,
                    parity_status:
                        checkResult?.parity_status ||
                        (finalHotelVerifiedEtb || hasActiveRoomOverride
                            ? 'manual_verified'
                            : 'unchecked'),
                    drift_percent: checkResult?.drift_percent ?? undefined,
                    parity_notes: parityNotes.trim() || null,
                }),
            });

            const data = (await res.json().catch(() => ({}))) as { error?: string };
            if (!res.ok) {
                throw new Error(data.error || 'Could not save verified override');
            }
            toast.success(
                overrideSearchPrice
                    ? `Saved & activated verified rates for ${trimmedName} (${serializedRoomOverrides.length} room tiers)`
                    : `Saved rate parity audit for ${trimmedName}`,
            );
            await loadData();
        } catch (err) {
            toast.error(
                err instanceof Error ? err.message : 'Failed to save override',
            );
        } finally {
            setSaving(false);
        }
    };

    const handleRefreshAllStale = async () => {
        setRefreshingStale(true);
        try {
            const headers = await getAuthHeaders();
            const res = await fetch('/api/admin/rate-parity/refresh-stale', {
                method: 'POST',
                headers,
                body: JSON.stringify({ forceAll: true }),
            });
            const data = (await res.json().catch(() => ({}))) as {
                refreshed?: number;
                flagged_drift?: Array<{ hotel_name: string; drift_percent: number }>;
                error?: string;
            };
            if (!res.ok) {
                throw new Error(data.error || 'Stale refresh failed');
            }
            const alerts = data.flagged_drift?.length ?? 0;
            toast.success(
                `Refreshed ${data.refreshed ?? 0} hotel benchmark(s)${
                    alerts > 0 ? ` — ${alerts} high-drift alert(s) >= 15%` : ''
                }`,
            );
            await loadData();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Refresh failed');
        } finally {
            setRefreshingStale(false);
        }
    };

    const handleToggleActive = async (row: RateOverrideRow) => {
        const hasRooms =
            Array.isArray(row.room_overrides) &&
            row.room_overrides.some((r) => r.override_enabled && r.verified_nightly_rate > 0);
        if (
            !row.override_search_price &&
            !hasRooms &&
            (!row.verified_nightly_etb || row.verified_nightly_etb <= 0)
        ) {
            toast.error('Edit and add a verified ETB rate before enabling price override');
            loadOverrideIntoForm(row);
            return;
        }
        setTogglingId(row.id);
        try {
            const headers = await getAuthHeaders();
            const res = await fetch('/api/admin/rate-parity', {
                method: 'PUT',
                headers,
                body: JSON.stringify({
                    rapidapi_hotel_id: row.rapidapi_hotel_id || undefined,
                    hotel_id: row.hotel_id || undefined,
                    gds_hotel_id: row.gds_hotel_id || undefined,
                    hotel_name: row.hotel_name,
                    official_website_url: row.official_website_url || undefined,
                    verified_nightly_etb: row.verified_nightly_etb,
                    verified_currency: row.verified_currency === 'USD' ? 'USD' : 'ETB',
                    taxes_included: row.taxes_included,
                    tax_policy: row.tax_policy || 'all_inclusive',
                    override_search_price: !row.override_search_price,
                    room_overrides: row.room_overrides || [],
                    parity_status: row.parity_status,
                    drift_percent: row.drift_percent,
                    parity_notes: row.parity_notes,
                }),
            });
            const data = (await res.json().catch(() => ({}))) as { error?: string };
            if (!res.ok) {
                throw new Error(data.error || 'Failed to update override state');
            }
            toast.success(
                !row.override_search_price
                    ? `Enabled price override for ${row.hotel_name}`
                    : `Disabled price override for ${row.hotel_name}`,
            );
            await loadData();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Update failed');
        } finally {
            setTogglingId(null);
        }
    };

    const filteredOverrides = useMemo(() => {
        const needle = tableFilter.trim().toLowerCase();
        if (!needle) return overrides;
        return overrides.filter(
            (ov) =>
                ov.hotel_name.toLowerCase().includes(needle) ||
                (ov.rapidapi_hotel_id || '').toLowerCase().includes(needle) ||
                (ov.hotel_id || '').toLowerCase().includes(needle),
        );
    }, [overrides, tableFilter]);

    return (
        <div className="space-y-6">
            {/* Cross-Check & Calibration Workspace */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="p-6 border-b border-gray-100 bg-slate-50/60 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex items-start gap-3">
                        <div className="p-2 bg-brand-primary/10 rounded-lg">
                            <ArrowRightLeft className="w-5 h-5 text-brand-primary" />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-gray-900">
                                Hotel &amp; Per-Room Rate Parity Studio
                            </h2>
                            <p className="text-sm text-gray-500 mt-0.5 max-w-3xl">
                                Cross-check Booking.com RapidAPI per-bedroom prices against Direct DB,
                                optional Amadeus GDS CRS rates, and official hotel websites — including
                                automatic +10% Service Charge &amp; +15% VAT (+26.5%) Ethiopian billing
                                normalization.
                            </p>
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => void handleRefreshAllStale()}
                            disabled={refreshingStale || loadingOverrides}
                        >
                            <Clock
                                className={`w-4 h-4 mr-1 ${refreshingStale ? 'animate-spin' : ''}`}
                            />
                            {refreshingStale ? 'Checking Drift...' : 'Refresh All Drift Benchmarks'}
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => void loadData()}
                            disabled={loadingOverrides}
                        >
                            <RefreshCw
                                className={`w-4 h-4 mr-1 ${loadingOverrides ? 'animate-spin' : ''}`}
                            />
                            Refresh List
                        </Button>
                    </div>
                </div>

                {/* Live hotel picker + priority flagship shortcuts */}
                <div className="p-6 border-b border-gray-100 bg-slate-50/30 space-y-4">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-gray-600">
                            Priority Addis Hotels:
                        </span>
                        {FLAGSHIP_QUICK_SEARCHES.map((p) => (
                            <button
                                key={p.label}
                                type="button"
                                onClick={() => void handleSearchLiveHotels(p.query, p.website)}
                                className="px-2.5 py-1 rounded-full bg-white border border-gray-200 hover:border-brand-primary hover:text-brand-primary text-xs font-medium text-gray-700 transition"
                            >
                                {p.label}
                            </button>
                        ))}
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label
                                htmlFor="parity-search-query"
                                className="text-xs font-semibold text-gray-700"
                            >
                                Quick Pick from Live Hotel Search (RapidAPI + Direct)
                            </Label>
                            <div className="flex gap-2">
                                <Input
                                    id="parity-search-query"
                                    value={hotelSearchQuery}
                                    onChange={(e) => setHotelSearchQuery(e.target.value)}
                                    placeholder="e.g. Skylight, Best Western, Radisson Blu..."
                                />
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => void handleSearchLiveHotels()}
                                    disabled={searchingHotels}
                                >
                                    {searchingHotels ? (
                                        <Loader2 className="w-4 h-4 animate-spin mr-1" />
                                    ) : (
                                        <Search className="w-4 h-4 mr-1" />
                                    )}
                                    Fetch
                                </Button>
                            </div>
                        </div>

                        <div className="space-y-2">
                            <Label
                                htmlFor="parity-direct-select"
                                className="text-xs font-semibold text-gray-700"
                            >
                                Or Pick a Registered BookAddis Direct Hotel
                            </Label>
                            <select
                                id="parity-direct-select"
                                value={directHotelId}
                                onChange={(e) => {
                                    const id = e.target.value;
                                    setDirectHotelId(id);
                                    const found = directHotels.find((d) => d.id === id);
                                    if (found) {
                                        setHotelName(found.name);
                                        setRapidapiHotelId('');
                                        setCheckResult(null);
                                    }
                                }}
                                className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                            >
                                <option value="">
                                    -- Select Direct Hotel ({directHotels.length}) --
                                </option>
                                {directHotels.map((h) => (
                                    <option key={h.id} value={h.id}>
                                        {h.name} {h.city ? `(${h.city})` : ''} [{h.status || 'draft'}]
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {searchResults.length > 0 ? (
                        <div className="flex flex-wrap gap-2 pt-1">
                            {searchResults.map((h) => {
                                const displayNightly = Number(h.nightlyPrice ?? h.price ?? 0);
                                const selected =
                                    rapidapiHotelId === h.id || directHotelId === h.id;
                                return (
                                    <button
                                        key={h.id}
                                        type="button"
                                        onClick={() => selectLiveHotel(h)}
                                        className={`text-left px-3 py-1.5 rounded-lg border text-xs transition ${
                                            selected
                                                ? 'border-brand-primary bg-brand-primary/10 text-brand-primary font-semibold'
                                                : 'border-gray-200 bg-white hover:border-brand-primary/50 text-gray-700'
                                        }`}
                                    >
                                        <span className="font-medium">{h.name}</span>
                                        {displayNightly > 0 ? (
                                            <span className="ml-1.5 text-gray-500">
                                                · {formatCurrency(displayNightly, 'ETB')}/n
                                            </span>
                                        ) : null}
                                    </button>
                                );
                            })}
                        </div>
                    ) : null}
                </div>

                {/* Cross-check & override editor form */}
                <form onSubmit={(e) => void handleRunCrossCheck(e)} className="p-6 space-y-5">
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="parity-hotel-name">Hotel Name *</Label>
                            <Input
                                id="parity-hotel-name"
                                value={hotelName}
                                onChange={(e) => setHotelName(e.target.value)}
                                placeholder="e.g. Ethiopian Skylight Hotel"
                                required
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="parity-rapidapi-id">RapidAPI Hotel ID</Label>
                            <Input
                                id="parity-rapidapi-id"
                                value={rapidapiHotelId}
                                onChange={(e) => setRapidapiHotelId(e.target.value)}
                                placeholder="e.g. 5512345"
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="parity-direct-id">Direct UUID (optional)</Label>
                            <Input
                                id="parity-direct-id"
                                value={directHotelId}
                                onChange={(e) => setDirectHotelId(e.target.value)}
                                placeholder="xxxxxxxx-xxxx-..."
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="parity-gds-id">GDS Hotel ID (optional)</Label>
                            <Input
                                id="parity-gds-id"
                                value={gdsHotelId}
                                onChange={(e) => setGdsHotelId(e.target.value)}
                                placeholder="e.g. RTADD123"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                        <div className="md:col-span-2 space-y-1.5">
                            <Label htmlFor="parity-website-url">Official Hotel Website URL</Label>
                            <Input
                                id="parity-website-url"
                                type="url"
                                value={officialWebsiteUrl}
                                onChange={(e) => setOfficialWebsiteUrl(e.target.value)}
                                placeholder="https://www.ethiopianskylighthotel.com"
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="parity-checkin">Check-in</Label>
                            <Input
                                id="parity-checkin"
                                type="date"
                                value={checkIn}
                                onChange={(e) => setCheckIn(e.target.value)}
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="parity-checkout">Check-out</Label>
                            <Input
                                id="parity-checkout"
                                type="date"
                                value={checkOut}
                                onChange={(e) => setCheckOut(e.target.value)}
                            />
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                        <Button type="submit" disabled={checking}>
                            {checking ? (
                                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            ) : (
                                <Globe className="w-4 h-4 mr-2" />
                            )}
                            Pull Live Rooms &amp; Cross-Check
                        </Button>
                        <span className="text-xs text-gray-500">
                            Pulls all bedroom tiers from RapidAPI, checks Direct DB, queries official
                            HTML/JSON-LD (SSRF-safe), and queries Amadeus GDS when configured.
                        </span>
                    </div>

                    {/* Side-by-side comparison result */}
                    {checkResult ? (
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="font-semibold text-gray-900 flex items-center gap-2">
                                    <ShieldCheck className="w-4 h-4 text-brand-primary" />
                                    Live Parity Comparison — {checkResult.hotel_name}
                                </div>
                                <div className="flex items-center gap-2">
                                    {typeof checkResult.drift_percent === 'number' ? (
                                        <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-white border border-gray-200">
                                            Drift: {checkResult.drift_percent > 0 ? '+' : ''}
                                            {checkResult.drift_percent.toFixed(2)}%
                                        </span>
                                    ) : null}
                                    <span
                                        className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${
                                            statusBadgeMeta(checkResult.parity_status).className
                                        }`}
                                    >
                                        {statusBadgeMeta(checkResult.parity_status).label}
                                    </span>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                <div className="bg-white rounded-lg border border-gray-200 p-3 space-y-1">
                                    <div className="text-xs text-gray-500 font-medium">
                                        RapidAPI Lowest Nightly
                                    </div>
                                    <div className="text-lg font-bold text-gray-900 tabular-nums">
                                        {checkResult.rapidapi_nightly_etb != null
                                            ? formatCurrency(checkResult.rapidapi_nightly_etb, 'ETB')
                                            : 'Unavailable'}
                                    </div>
                                    <div className="text-xs text-gray-500">
                                        {checkResult.rapidapi_nightly_usd != null
                                            ? `$${checkResult.rapidapi_nightly_usd.toFixed(2)} USD @ ${checkResult.fx_etb_per_usd.toFixed(2)} ETB/USD`
                                            : checkResult.rapidapi_error ||
                                              `FX: ${checkResult.fx_etb_per_usd.toFixed(2)} ETB/USD`}
                                    </div>
                                </div>

                                <div className="bg-white rounded-lg border border-gray-200 p-3 space-y-1">
                                    <div className="text-xs text-gray-500 font-medium">
                                        Direct DB &amp; GDS Status
                                    </div>
                                    <div className="text-lg font-bold text-gray-900 tabular-nums">
                                        {checkResult.direct_db_nightly_etb != null
                                            ? formatCurrency(checkResult.direct_db_nightly_etb, 'ETB')
                                            : checkResult.gds?.offers?.[0]
                                              ? `${checkResult.gds.offers[0].nightly_total} ${checkResult.gds.offers[0].currency}`
                                              : 'Not Linked'}
                                    </div>
                                    <div className="text-xs text-gray-500 line-clamp-2">
                                        {checkResult.gds?.message ||
                                            (checkResult.hotel_id
                                                ? 'Direct DB plan active'
                                                : 'No Direct UUID attached')}
                                    </div>
                                </div>

                                <div className="bg-white rounded-lg border border-gray-200 p-3 space-y-1">
                                    <div className="text-xs text-gray-500 font-medium">
                                        Official Website Check ({checkResult.website_fetch_status})
                                    </div>
                                    <div className="text-lg font-bold text-gray-900 tabular-nums">
                                        {checkResult.website_top_etb != null
                                            ? formatCurrency(checkResult.website_top_etb, 'ETB')
                                            : 'JS / Protected Checkout'}
                                    </div>
                                    <div className="text-xs text-gray-500 line-clamp-2">
                                        {checkResult.website_message ||
                                            `${checkResult.website_candidates.length} hint(s)`}
                                    </div>
                                </div>
                            </div>

                            {checkResult.website_candidates.length > 0 ? (
                                <div className="space-y-1.5">
                                    <div className="text-xs font-semibold text-gray-700">
                                        Detected Website Rate Candidates (click to fill hotel starting rate):
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        {checkResult.website_candidates.map((cand, idx) => {
                                            const etbVal =
                                                typeof cand.etb_equivalent === 'number' &&
                                                cand.etb_equivalent > 0
                                                    ? cand.etb_equivalent
                                                    : cand.currency === 'USD' &&
                                                        checkResult.fx_etb_per_usd > 0
                                                      ? Math.round(
                                                            cand.amount *
                                                                checkResult.fx_etb_per_usd,
                                                        )
                                                      : cand.amount;
                                            return (
                                                <button
                                                    key={`${cand.amount}-${cand.currency}-${idx}`}
                                                    type="button"
                                                    onClick={() =>
                                                        setVerifiedNightlyEtb(
                                                            String(Math.round(etbVal)),
                                                        )
                                                    }
                                                    className="px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-medium transition"
                                                >
                                                    Use{' '}
                                                    {cand.currency === 'USD'
                                                        ? `$${cand.amount} (~${formatCurrency(etbVal, 'ETB')})`
                                                        : formatCurrency(cand.amount, 'ETB')}
                                                    {cand.source ? ` · ${cand.source}` : ''}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            ) : (
                                <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 flex items-start gap-2">
                                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                                    <span>
                                        Global chains (Radisson Blu, Best Western) and hotel booking
                                        engines (Skylight) quote rates inside protected JavaScript
                                        checkout flows. Open the official checkout, check each
                                        bedroom&apos;s nightly quote (base or all-in), and enter them in
                                        the room-by-room table below.
                                    </span>
                                </div>
                            )}
                        </div>
                    ) : null}

                    {/* Per-Room-Type Rate Calibration Matrix */}
                    <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
                        <div className="px-4 py-3 bg-slate-50 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <BedDouble className="w-4 h-4 text-brand-primary" />
                                <div>
                                    <div className="text-sm font-bold text-gray-900">
                                        Per-Bedroom Rate Overrides ({roomDrafts.length})
                                    </div>
                                    <div className="text-xs text-gray-500">
                                        Fixes individual Single / Twin / King / Suite tiers directly on
                                        guest hotel pages. Tick &ldquo;+26.5% ET VAT/Service&rdquo;
                                        when entering a pre-tax hotel quote.
                                    </div>
                                </div>
                            </div>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={addCustomRoomDraft}
                            >
                                <Plus className="w-3.5 h-3.5 mr-1" />
                                Add Custom Bedroom
                            </Button>
                        </div>

                        {roomDrafts.length === 0 ? (
                            <div className="p-5 text-xs text-gray-500 text-center">
                                Click <strong>Pull Live Rooms &amp; Cross-Check</strong> above to
                                auto-populate all bedroom categories for this hotel, or click{' '}
                                <strong>Add Custom Bedroom</strong>.
                            </div>
                        ) : (
                            <div className="divide-y divide-gray-100">
                                {roomDrafts.map((row) => {
                                    const num = Number.parseFloat(row.base_input);
                                    const breakdown =
                                        Number.isFinite(num) && num > 0
                                            ? computeEthiopianHotelTaxBreakdown(
                                                  num,
                                                  row.apply_et_vat_service,
                                              )
                                            : null;
                                    const allInEtb = breakdown
                                        ? row.currency === 'USD'
                                            ? usdToEtbDisplay(
                                                  breakdown.allInclusiveAmount,
                                                  activeFx,
                                              )
                                            : breakdown.allInclusiveAmount
                                        : null;
                                    const roomDrift =
                                        allInEtb &&
                                        row.rapidapi_nightly_etb &&
                                        row.rapidapi_nightly_etb > 0
                                            ? Math.round(
                                                  ((row.rapidapi_nightly_etb - allInEtb) /
                                                      allInEtb) *
                                                      1000,
                                              ) / 10
                                            : null;

                                    return (
                                        <div
                                            key={row.key}
                                            className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center"
                                        >
                                            <div className="lg:col-span-4 space-y-1">
                                                <Input
                                                    value={row.room_name}
                                                    onChange={(e) =>
                                                        updateRoomDraft(row.key, {
                                                            room_name: e.target.value,
                                                        })
                                                    }
                                                    placeholder="Room tier e.g. Executive King Suite"
                                                    className="h-8 text-xs font-semibold"
                                                />
                                                <div className="flex flex-wrap items-center gap-2 text-[11px] text-gray-500">
                                                    {row.bed_type ? <span>{row.bed_type}</span> : null}
                                                    {row.rapidapi_nightly_etb ? (
                                                        <span>
                                                            Partner:{' '}
                                                            {formatCurrency(
                                                                row.rapidapi_nightly_etb,
                                                                'ETB',
                                                            )}
                                                            {row.rapidapi_nightly_usd != null
                                                                ? ` ($${row.rapidapi_nightly_usd})`
                                                                : ''}
                                                            {row.excluded_taxes_etb > 0
                                                                ? ` + ${formatCurrency(row.excluded_taxes_etb, 'ETB')} tax`
                                                                : ''}
                                                        </span>
                                                    ) : (
                                                        <span>Custom room rule</span>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="lg:col-span-3 flex items-center gap-1.5">
                                                <select
                                                    value={row.currency}
                                                    onChange={(e) =>
                                                        updateRoomDraft(row.key, {
                                                            currency:
                                                                e.target.value === 'USD'
                                                                    ? 'USD'
                                                                    : 'ETB',
                                                        })
                                                    }
                                                    className="h-8 rounded-md border border-input bg-background px-2 text-xs font-semibold"
                                                >
                                                    <option value="ETB">ETB</option>
                                                    <option value="USD">USD</option>
                                                </select>
                                                <Input
                                                    type="number"
                                                    min="0"
                                                    step="0.01"
                                                    value={row.base_input}
                                                    onChange={(e) =>
                                                        updateRoomDraft(row.key, {
                                                            base_input: e.target.value,
                                                            override_enabled:
                                                                Number.parseFloat(e.target.value) >
                                                                0
                                                                    ? true
                                                                    : row.override_enabled,
                                                        })
                                                    }
                                                    placeholder="Verified rate"
                                                    className="h-8 text-xs"
                                                />
                                            </div>

                                            <div className="lg:col-span-3 space-y-1">
                                                <label className="inline-flex items-center gap-1.5 text-xs text-gray-700 cursor-pointer">
                                                    <input
                                                        type="checkbox"
                                                        checked={row.apply_et_vat_service}
                                                        onChange={(e) =>
                                                            updateRoomDraft(row.key, {
                                                                apply_et_vat_service:
                                                                    e.target.checked,
                                                                taxes_included: e.target.checked
                                                                    ? true
                                                                    : row.taxes_included,
                                                            })
                                                        }
                                                    />
                                                    <span>Add 10% Svc + 15% VAT (+26.5%)</span>
                                                </label>
                                                {allInEtb ? (
                                                    <div className="text-[11px] font-bold text-emerald-700 tabular-nums">
                                                        Final: {formatCurrency(allInEtb, 'ETB')}/n
                                                        {roomDrift != null ? (
                                                            <span className="ml-1.5 font-normal text-gray-500">
                                                                (Partner drift:{' '}
                                                                {roomDrift > 0 ? '+' : ''}
                                                                {roomDrift}%)
                                                            </span>
                                                        ) : null}
                                                    </div>
                                                ) : null}
                                            </div>

                                            <div className="lg:col-span-2 flex items-center justify-end gap-2">
                                                <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer">
                                                    <input
                                                        type="checkbox"
                                                        checked={row.override_enabled}
                                                        onChange={(e) =>
                                                            updateRoomDraft(row.key, {
                                                                override_enabled: e.target.checked,
                                                            })
                                                        }
                                                    />
                                                    Active
                                                </label>
                                                <button
                                                    type="button"
                                                    onClick={() => removeRoomDraft(row.key)}
                                                    aria-label={`Remove ${row.room_name || 'room'}`}
                                                    className="p-1.5 text-gray-400 hover:text-rose-600"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Hotel-Level Starting Rate & Persistence Controls */}
                    <div className="border-t border-gray-100 pt-5 grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                        <div className="space-y-1.5">
                            <Label htmlFor="verified-nightly-etb">
                                Hotel Starting Nightly (ETB)
                            </Label>
                            <Input
                                id="verified-nightly-etb"
                                type="number"
                                min="0"
                                step="1"
                                value={verifiedNightlyEtb}
                                onChange={(e) => setVerifiedNightlyEtb(e.target.value)}
                                placeholder="Auto from lowest active room or enter manually"
                            />
                            {effectiveHotelTaxPreview && applyHotelTaxAddOn ? (
                                <p className="text-[11px] font-semibold text-emerald-700">
                                    With +10% Svc &amp; +15% VAT:{' '}
                                    {formatCurrency(
                                        effectiveHotelTaxPreview.allInclusiveAmount,
                                        'ETB',
                                    )}
                                    /n
                                </p>
                            ) : null}
                        </div>

                        <div className="md:col-span-2 space-y-1.5">
                            <Label htmlFor="parity-notes">Audit Notes</Label>
                            <Input
                                id="parity-notes"
                                value={parityNotes}
                                onChange={(e) => setParityNotes(e.target.value)}
                                placeholder="e.g. Checked on official checkout incl. 10% service & 15% VAT"
                            />
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="flex flex-wrap items-center gap-5">
                            <label className="inline-flex items-center gap-2 text-xs sm:text-sm text-gray-700 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={applyHotelTaxAddOn}
                                    onChange={(e) => {
                                        setApplyHotelTaxAddOn(e.target.checked);
                                        if (e.target.checked) setTaxesIncluded(true);
                                    }}
                                    className="rounded border-gray-300"
                                />
                                Add 10% Service + 15% VAT to hotel starting rate
                            </label>
                            <label className="inline-flex items-center gap-2 text-xs sm:text-sm text-gray-700 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={taxesIncluded}
                                    disabled={applyHotelTaxAddOn}
                                    onChange={(e) => setTaxesIncluded(e.target.checked)}
                                    className="rounded border-gray-300"
                                />
                                Taxes &amp; service included
                            </label>
                            <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-gray-900 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={overrideSearchPrice}
                                    onChange={(e) => setOverrideSearchPrice(e.target.checked)}
                                    className="rounded border-gray-300"
                                />
                                Activate live price overrides on BookAddis
                            </label>
                        </div>

                        <Button
                            type="button"
                            onClick={() => void handleSaveOverride()}
                            disabled={saving}
                            className="font-semibold"
                        >
                            {saving ? (
                                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            ) : (
                                <Save className="w-4 h-4 mr-2" />
                            )}
                            Save Hotel &amp; Room Overrides
                        </Button>
                    </div>
                </form>
            </div>

            {/* Saved Overrides Table */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="p-5 border-b border-gray-100 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2">
                        <Building2 className="w-5 h-5 text-brand-primary" />
                        <h3 className="font-bold text-gray-900">
                            Saved Verified Rate Overrides ({overrides.length})
                        </h3>
                    </div>
                    <Input
                        value={tableFilter}
                        onChange={(e) => setTableFilter(e.target.value)}
                        placeholder="Filter by hotel name or ID..."
                        className="sm:w-72"
                    />
                </div>

                {loadingOverrides ? (
                    <div className="p-8 text-center text-sm text-gray-500">
                        Loading verified rate overrides...
                    </div>
                ) : filteredOverrides.length === 0 ? (
                    <div className="p-8 text-center text-sm text-gray-500">
                        No verified rate overrides saved yet. Use the cross-check studio above to
                        audit a hotel and lock in accurate per-room ETB pricing.
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                            <thead className="bg-gray-50/70 text-xs uppercase text-gray-500 border-b border-gray-100">
                                <tr>
                                    <th className="px-4 py-3">Hotel</th>
                                    <th className="px-4 py-3">Partner Est.</th>
                                    <th className="px-4 py-3">Verified Rates</th>
                                    <th className="px-4 py-3">Parity &amp; Freshness</th>
                                    <th className="px-4 py-3">Override Active</th>
                                    <th className="px-4 py-3 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {filteredOverrides.map((row) => {
                                    const badge = statusBadgeMeta(row.parity_status);
                                    const freshness = getOverrideFreshness(row.last_checked_at);
                                    const safeSite = safeHttpUrl(row.official_website_url);
                                    const activeRoomsCount = (row.room_overrides || []).filter(
                                        (r) =>
                                            r.override_enabled &&
                                            Number(r.verified_nightly_rate) > 0,
                                    ).length;
                                    return (
                                        <tr key={row.id} className="hover:bg-slate-50/50">
                                            <td className="px-4 py-3">
                                                <div className="font-semibold text-gray-900">
                                                    {row.hotel_name}
                                                </div>
                                                <div className="text-xs text-gray-500">
                                                    {row.rapidapi_hotel_id
                                                        ? `RapidAPI #${row.rapidapi_hotel_id}`
                                                        : `Direct ${row.hotel_id}`}
                                                    {row.gds_hotel_id ? ` · GDS ${row.gds_hotel_id}` : ''}
                                                </div>
                                                {safeSite ? (
                                                    <a
                                                        href={safeSite}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex items-center gap-1 text-xs text-brand-primary hover:underline mt-0.5"
                                                    >
                                                        Official Site
                                                        <ExternalLink className="w-3 h-3" />
                                                    </a>
                                                ) : null}
                                            </td>
                                            <td className="px-4 py-3 tabular-nums text-gray-700">
                                                {row.last_rapidapi_etb != null
                                                    ? formatCurrency(row.last_rapidapi_etb, 'ETB')
                                                    : '—'}
                                                {row.last_rapidapi_usd != null ? (
                                                    <div className="text-xs text-gray-400">
                                                        ${Number(row.last_rapidapi_usd).toFixed(2)} USD
                                                    </div>
                                                ) : null}
                                            </td>
                                            <td className="px-4 py-3 tabular-nums font-bold text-gray-900">
                                                {row.verified_nightly_etb != null
                                                    ? `${formatCurrency(row.verified_nightly_etb, 'ETB')}/n`
                                                    : '—'}
                                                <div className="text-[11px] font-normal text-gray-500">
                                                    {row.taxes_included ? 'Taxes incl.' : 'Taxes excl.'}
                                                    {activeRoomsCount > 0
                                                        ? ` · ${activeRoomsCount} room tier(s)`
                                                        : ''}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3 space-y-1">
                                                <div>
                                                    <span
                                                        className={`inline-flex items-center px-2 py-0.5 rounded-full border text-xs font-medium ${badge.className}`}
                                                    >
                                                        {badge.label}
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-1.5 text-xs text-gray-500 tabular-nums">
                                                    {row.drift_percent != null ? (
                                                        <span>
                                                            {row.drift_percent > 0 ? '+' : ''}
                                                            {Number(row.drift_percent).toFixed(1)}%
                                                        </span>
                                                    ) : null}
                                                    <span
                                                        className={
                                                            freshness.status === 'stale'
                                                                ? 'text-amber-700 font-semibold'
                                                                : ''
                                                        }
                                                    >
                                                        · {freshness.label}
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="px-4 py-3">
                                                <button
                                                    type="button"
                                                    disabled={togglingId === row.id}
                                                    onClick={() => void handleToggleActive(row)}
                                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border transition ${
                                                        row.override_search_price
                                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                                            : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                                                    }`}
                                                >
                                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                                    {row.override_search_price
                                                        ? 'Live Override'
                                                        : 'Audit Only'}
                                                </button>
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => loadOverrideIntoForm(row)}
                                                >
                                                    Edit
                                                </Button>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
