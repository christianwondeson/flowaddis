"use client";

import React, { useState, Suspense } from 'react';
import { Plane, Calendar as CalendarIcon, Pencil, Search, SlidersHorizontal, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FlightFilters } from '@/components/flights/flight-filters';
// Travelers & Cabin selector
import { TravelerCabinSelector, TravelerState } from '@/components/search/traveler-cabin-selector';
import { Calendar } from '@/components/ui/calendar';
import { Popover } from '@/components/ui/popover';
import { FlightBookingModal } from '@/components/booking/flight-booking-modal';
import { formatCurrency } from '@/lib/currency';
import { useSearchParams } from 'next/navigation';
import { useFlights, useFlightDetail } from '@/hooks/use-flights';
import { toast } from 'sonner';
import { FlightRouteSelect } from '@/components/search/flight-route-select';
import { formatDateLocal, parseDateLocal, formatDateEnglishStr, formatDateEnglish } from '@/lib/date-utils';
import { Preloader } from '@/components/ui/preloader';
import { FlightCardSkeleton } from '@/components/flights/flight-card-skeleton';
import { SeatMap } from '@/components/flights/seat-map';
import { FlightDetails } from '@/components/flights/flight-details';
import { AdContainer } from '@/components/ads/ad-container';
import { FLIGHT_ADS_LEFT, FLIGHT_ADS_RIGHT } from '@/lib/ads/service-ads';
import { useTranslations } from '@/components/providers/locale-provider';

function cabinClassLabel(t: (key: string, vars?: Record<string, string | number>) => string, cls: string) {
    switch (cls) {
        case 'PREMIUM_ECONOMY':
            return t('flightSearch.cabinPremiumEconomy');
        case 'BUSINESS':
            return t('flightSearch.cabinBusiness');
        case 'FIRST':
            return t('flightSearch.cabinFirst');
        case 'ECONOMY':
        default:
            return t('flightSearch.cabinEconomy');
    }
}


const LOCATION_NAME_MAPPING: Record<string, string> = {
    'ADD.AIRPORT': 'Addis Ababa',
    'JFK.AIRPORT': 'New York',
    'DXB.AIRPORT': 'Dubai',
    'LHR.AIRPORT': 'London',
    'FRA.AIRPORT': 'Frankfurt',
    'IST.AIRPORT': 'Istanbul',
    'YYZ.AIRPORT': 'Toronto',
    'DOH.AIRPORT': 'Doha',
    'CDG.AIRPORT': 'Paris',
};

const getLocationName = (id: string) => {
    return LOCATION_NAME_MAPPING[id] || id.split('.')[0];
};

function FlightsPageContent() {
    const { t } = useTranslations();
    const [isBookingOpen, setIsBookingOpen] = useState(false);
    const [selectedFlight, setSelectedFlight] = useState<any>(null);

    // Initialize from URL for consistency
    const search = useSearchParams();
    const qpFrom = search.get('fromId') || search.get('fromCode') || 'ADD.AIRPORT';
    const qpTo = search.get('toId') || search.get('toCode') || 'JFK.AIRPORT';
    const qpDepart = search.get('departureDate') || search.get('departDate') || formatDateLocal(new Date(Date.now() + 86400000));
    const qpReturn = search.get('returnDate') || '';
    const qpRawFlightType = (search.get('flightType') || '').toUpperCase();
    const qpFlightType: 'ROUNDTRIP' | 'ONEWAY' =
        qpRawFlightType === 'ROUNDTRIP' || (!qpRawFlightType && Boolean(qpReturn)) ? 'ROUNDTRIP' : 'ONEWAY';
    const qpCabin = (search.get('cabinClass') as TravelerState['cabinClass']) || 'ECONOMY';
    const qpAdults = Number(search.get('adults') || '1') || 1;
    const qpChildren = Number(search.get('children') || '0') || 0;
    const qpOrderBy = search.get('orderBy') || 'BEST';
    const qpCurrency = search.get('currency') || 'ETB';

    // Search State (UI strings)
    const [fromCode, setFromCode] = useState(getLocationName(qpFrom));
    const [toCode, setToCode] = useState(getLocationName(qpTo));
    // ID State (Actual identifiers for API)
    const [fromId, setFromId] = useState(qpFrom);
    const [toId, setToId] = useState(qpTo);
    const [departDate, setDepartDate] = useState(qpDepart);
    const [trav, setTrav] = useState<TravelerState>({
        adults: qpAdults,
        children: qpChildren,
        cabinClass: qpCabin,
    });

    const ethiopianAirports = ['ADD.AIRPORT', 'BJR.AIRPORT', 'DIR.AIRPORT', 'GDQ.AIRPORT', 'JIM.AIRPORT', 'MQX.AIRPORT'];
    const isLocal = ethiopianAirports.includes(fromId) && ethiopianAirports.includes(toId);
    const [flightType, setFlightType] = useState<'ROUNDTRIP' | 'ONEWAY'>(qpFlightType);
    const [flightReturnDate, setFlightReturnDate] = useState<string>(
        qpReturn || (qpFlightType === 'ROUNDTRIP' ? formatDateLocal(new Date(parseDateLocal(qpDepart).getTime() + 86400000)) : ''),
    );
    const [hasSearched, setHasSearched] = useState<boolean>(true);
    const [mobileFiltersOpen, setMobileFiltersOpen] = useState<boolean>(false);

    // Query Params State (only update on search click)
    const [searchParams, setSearchParams] = useState({
        fromCode: qpFrom,
        toCode: qpTo,
        departDate: parseDateLocal(qpDepart),
        returnDate: qpReturn ? parseDateLocal(qpReturn) : undefined as Date | undefined,
        flightType: qpFlightType,
        cabinClass: qpCabin,
        adults: qpAdults,
        children: qpChildren,
        orderBy: qpOrderBy,
        page: 0,
        stops: undefined as string | undefined,
        priceRange: undefined as string | undefined,
        airlines: undefined as string | undefined,
        currency: qpCurrency,
    });

    const { data: flightsData, isLoading, isFetching, error, refetch: refetchFlights } = useFlights({
        fromCode: searchParams.fromCode,
        toCode: searchParams.toCode,
        departDate: searchParams.departDate,
        returnDate: searchParams.returnDate,
        flightType: searchParams.flightType,
        cabinClass: searchParams.cabinClass,
        orderBy: searchParams.orderBy,
        adults: searchParams.adults,
        children: searchParams.children,
        page: searchParams.page,
        numberOfStops: searchParams.stops as any,
        airlines: searchParams.airlines,
        currency: searchParams.currency,
    });
    const flights = flightsData?.flights || [];
    const totalFlights = flightsData?.total ?? flights.length;
    const hasNextPage = Boolean(flightsData?.hasNextPage);
    const PAGE_SIZE = 15;
    const estimatedPages = Math.max(1, Math.ceil(totalFlights / PAGE_SIZE));
    const totalPages = Math.max(estimatedPages, searchParams.page + (hasNextPage ? 2 : 1));
    const activeFilterCount =
        (searchParams.stops && searchParams.stops !== 'all' ? 1 : 0) +
        (searchParams.airlines ? 1 : 0);

    // Flight detail state
    const [detailKey, setDetailKey] = useState<string | undefined>(undefined);
    const [isDetailOpen, setIsDetailOpen] = useState(false);
    const [showSeatMap, setShowSeatMap] = useState(false);
    const {
        data: flightDetail,
        isLoading: isDetailLoading,
        error: detailError,
    } = useFlightDetail(detailKey, searchParams.currency);
    const isDetailExpired =
        (detailError as (Error & { code?: string }) | null)?.code === 'FLIGHT_OFFER_EXPIRED';

    const handleSearch = () => {
        if (!fromCode || !toCode || !departDate) {
            toast.error(t('flightSearch.toastFillFields'));
            return;
        }
        let effectiveReturn = flightReturnDate;
        if (flightType === 'ROUNDTRIP' && !effectiveReturn) {
            effectiveReturn = formatDateLocal(new Date(parseDateLocal(departDate).getTime() + 86400000));
            setFlightReturnDate(effectiveReturn);
        }
        setSearchParams({
            fromCode: fromId, // Use ID
            toCode: toId,     // Use ID
            departDate: parseDateLocal(departDate),
            returnDate: flightType === 'ROUNDTRIP' && effectiveReturn ? parseDateLocal(effectiveReturn) : undefined,
            flightType,
            cabinClass: trav.cabinClass,
            adults: trav.adults || 1,
            children: trav.children || 0,
            orderBy: searchParams.orderBy || qpOrderBy,
            page: 0,
            stops: undefined,
            priceRange: undefined,
            airlines: undefined,
            currency: qpCurrency,
        });
        setHasSearched(true);
    };

    const handleFilterChange = (key: string, value: any) => {
        setSearchParams(prev => ({ ...prev, [key]: value, page: 0 }));
    };

    const handleClearAllFilters = () => {
        setSearchParams(prev => ({ ...prev, stops: undefined, airlines: undefined, page: 0 }));
    };

    const handlePageChange = (nextPage: number) => {
        const clamped = Math.max(0, nextPage);
        setSearchParams(prev => ({ ...prev, page: clamped }));
        if (typeof document !== 'undefined') {
            document.getElementById('flight-results-anchor')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    };

    const handleBook = (flight: any) => {
        setSelectedFlight(flight);
        setIsBookingOpen(true);
    };

    const handleViewDetails = (flight: any) => {
        if (!flight?.selectionKey) {
            toast.error(t('flightSearch.toastSelectionKeyMissing'));
            return;
        }
        setDetailKey(flight.selectionKey);
        setSelectedFlight(flight);
        setShowSeatMap(false);
        setIsDetailOpen(true);
    };

    // Helper to map API response to UI format (if needed)
    // Assuming API returns a list of flights, we might need to adapt it
    // For now, using the raw data or fallback
    const displayFlights = flights && flights.length > 0 ? flights : [];

    const adultsPart =
        trav.adults === 1
            ? t('flightSearch.summaryAdultOne')
            : t('flightSearch.summaryAdults', { count: trav.adults });
    const childrenPart =
        trav.children && trav.children > 0
            ? `, ${t('flightSearch.summaryChildren', { count: trav.children })}`
            : '';
    const cabinStr = cabinClassLabel(t, trav.cabinClass || 'ECONOMY');

    return (
        <AdContainer
            leftAds={FLIGHT_ADS_LEFT}
            rightAds={FLIGHT_ADS_RIGHT}
            header={
                <div className="listing-hero">
                    <div className="listing-hero-inner">
                        <h1 className="text-2xl sm:text-3xl md:text-[2.35rem] font-bold mb-1.5 tracking-tight leading-tight">
                            {t('flightSearch.heroTitle')}
                        </h1>
                        <p className="text-teal-50/90 text-sm sm:text-base max-w-2xl">
                            {t('flightSearch.heroSubtitle')}
                        </p>
                    </div>
                </div>
            }
        >
            <div className="min-h-[50vh] pb-4 md:pb-8">
                <div className="w-full">
                    {/* Search Widget */}
                    <Card className="listing-search p-3 sm:p-5 md:p-6 mb-0">
                        {!hasSearched ? (
                            <div className="space-y-4 animate-panel-reveal">
                                <div className="flex items-center gap-4">
                                    <div className="inline-flex rounded-xl bg-gray-100 dark:bg-slate-800 p-1">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setFlightType('ROUNDTRIP');
                                                if (!flightReturnDate && departDate) {
                                                    setFlightReturnDate(formatDateLocal(new Date(parseDateLocal(departDate).getTime() + 86400000)));
                                                }
                                            }}
                                            className={`px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors ${flightType === 'ROUNDTRIP' ? 'bg-white dark:bg-slate-900 text-teal-600 shadow-sm' : 'text-gray-700 dark:text-slate-300 hover:text-teal-600'}`}
                                        >
                                            {t('flightSearch.tripRound')}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setFlightType('ONEWAY')}
                                            className={`px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors ${flightType === 'ONEWAY' ? 'bg-white dark:bg-slate-900 text-teal-600 shadow-sm' : 'text-gray-700 dark:text-slate-300 hover:text-teal-600'}`}
                                        >
                                            {t('flightSearch.tripOneWay')}
                                        </button>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                                        <div className="md:col-span-5">
                                            <FlightRouteSelect
                                                fromCode={fromCode}
                                                toCode={toCode}
                                                onChangeFrom={setFromCode}
                                                onChangeTo={setToCode}
                                                onSelectFrom={(loc) => setFromId(loc.id || loc.code || loc.iata_code)}
                                                onSelectTo={(loc) => setToId(loc.id || loc.code || loc.iata_code)}
                                                onSwap={() => {
                                                    setFromId(toId);
                                                    setToId(fromId);
                                                }}
                                            />
                                        </div>
                                        <div className="md:col-span-3">
                                            <div className="grid grid-cols-2 gap-2">
                                                <Popover
                                                    trigger={
                                                        <div className="w-full cursor-pointer">
                                                            <label className="block text-xs font-bold text-gray-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 ml-1">{t('flightSearch.labelDeparture')}</label>
                                                            <div className="flex items-center gap-2 w-full px-3 py-3 bg-gray-50 dark:bg-slate-800/90 border border-gray-200 dark:border-slate-600 rounded-xl hover:bg-white dark:hover:bg-slate-800 hover:border-brand-primary/50 transition-all group">
                                                                <CalendarIcon className="w-4 h-4 text-gray-400 dark:text-slate-500 group-hover:text-brand-primary transition-colors" />
                                                                <span className="text-gray-900 dark:text-slate-100 font-medium text-xs truncate">{departDate ? formatDateEnglish(parseDateLocal(departDate)) : t('flightSearch.selectDate')}</span>
                                                            </div>
                                                        </div>
                                                    }
                                                    content={
                                                        <div className="w-full">
                                                            <Calendar
                                                                selected={departDate ? parseDateLocal(departDate) : undefined}
                                                                onSelect={(date) => setDepartDate(formatDateLocal(date))}
                                                                minDate={new Date()}
                                                            />
                                                        </div>
                                                    }
                                                />
                                                <Popover
                                                    trigger={
                                                        <div className={`w-full cursor-pointer ${flightType === 'ONEWAY' ? 'opacity-50 pointer-events-none' : ''}`}>
                                                            <label className="block text-xs font-bold text-gray-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 ml-1">{t('flightSearch.labelReturn')}</label>
                                                            <div className="flex items-center gap-2 w-full px-3 py-3 bg-gray-50 dark:bg-slate-800/90 border border-gray-200 dark:border-slate-600 rounded-xl hover:bg-white dark:hover:bg-slate-800 hover:border-brand-primary/50 transition-all group">
                                                                <CalendarIcon className="w-4 h-4 text-gray-400 dark:text-slate-500 group-hover:text-brand-primary transition-colors" />
                                                                <span className="text-gray-900 dark:text-slate-100 font-medium text-xs truncate">{flightReturnDate ? formatDateEnglish(parseDateLocal(flightReturnDate)) : t('flightSearch.selectDate')}</span>
                                                            </div>
                                                        </div>
                                                    }
                                                    content={
                                                        <div className="w-full">
                                                            <Calendar
                                                                selected={flightReturnDate ? parseDateLocal(flightReturnDate) : undefined}
                                                                onSelect={(date) => setFlightReturnDate(formatDateLocal(date))}
                                                                minDate={departDate ? parseDateLocal(departDate) : new Date()}
                                                            />
                                                        </div>
                                                    }
                                                />
                                            </div>
                                        </div>
                                        <div className="md:col-span-2">
                                            <TravelerCabinSelector value={trav} onChange={setTrav} />
                                        </div>
                                        <div className="md:col-span-2 flex justify-end md:block">
                                            <Button
                                                className="w-auto px-6 h-10 md:w-full md:h-[52px] flex items-center justify-center gap-2 bg-brand-primary hover:bg-teal-700 text-white font-semibold text-xs sm:text-sm md:text-base rounded-xl shadow-md shadow-brand-primary/20 transition-all"
                                                onClick={handleSearch}
                                                disabled={isLoading}
                                            >
                                                <Search className="w-4 h-4 shrink-0" /> {isLoading ? t('flightSearch.searching') : t('flightSearch.search')}
                                            </Button>
                                        </div>
                                    </div>
                            </div>
                        ) : (
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 md:gap-3">
                                <div className="flex flex-wrap gap-1.5 sm:gap-2 text-xs sm:text-sm">
                                    <span className="inline-flex items-center px-2.5 py-1 bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-600 rounded-lg font-semibold text-slate-700 dark:text-slate-200">
                                        {flightType === 'ROUNDTRIP' ? t('flightSearch.tripRound') : t('flightSearch.tripOneWay')}
                                    </span>
                                    <span className="inline-flex items-center px-2.5 py-1 bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-600 rounded-lg font-semibold text-slate-700 dark:text-slate-200">
                                        {`${fromCode} → ${toCode}`}
                                    </span>
                                    <span className="inline-flex items-center px-2.5 py-1 bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-600 rounded-lg font-semibold text-slate-700 dark:text-slate-200">
                                        {`${formatDateEnglishStr(departDate)}${flightType === 'ROUNDTRIP' && flightReturnDate ? `  ${formatDateEnglishStr(flightReturnDate)}` : ''}`}
                                    </span>
                                    <span className="inline-flex items-center px-2.5 py-1 bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-600 rounded-lg font-semibold text-slate-700 dark:text-slate-200">
                                        {`${adultsPart}${childrenPart} • ${cabinStr}`}
                                    </span>
                                </div>
                                <div className="flex items-center justify-end gap-2 shrink-0">
                                    <Button
                                        variant="outline"
                                        onClick={() => setHasSearched(false)}
                                        size="sm"
                                        className="edit-glow-cue h-8 px-3 rounded-full text-xs font-bold border-teal-400/60 bg-teal-50/90 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/70 gap-1.5"
                                    >
                                        <Pencil className="w-3 h-3 shrink-0" />
                                        {t('flightSearch.editSearch')}
                                    </Button>
                                </div>
                            </div>
                        )}
                    </Card>

                    {/* Flight Results Layout */}
                    <div id="flight-results-anchor" className="flex flex-col lg:flex-row gap-3.5 lg:gap-6 mt-3 sm:mt-5 scroll-mt-24">
                        {/* Desktop Sticky Filters (Stops + Cabin + Airlines together so nothing overlaps or detaches) */}
                        <aside className="hidden lg:block w-[280px] xl:w-[300px] shrink-0">
                            <div className="sticky top-[calc(4.75rem+env(safe-area-inset-top,0px))] self-start max-h-[calc(100vh-5.25rem-env(safe-area-inset-top,0px))] overflow-y-auto overscroll-contain scrollbar-hide">
                                <FlightFilters
                                    idPrefix="desktop"
                                    stops={searchParams.stops}
                                    cabinClass={searchParams.cabinClass}
                                    selectedAirline={searchParams.airlines}
                                    airlines={flightsData?.aggregation?.airlines || []}
                                    currency={searchParams.currency}
                                    onChangeStops={(val) => handleFilterChange('stops', val)}
                                    onChangeCabin={(val) => handleFilterChange('cabinClass', val)}
                                    onChangeAirline={(val) => handleFilterChange('airlines', val)}
                                    onClearAll={handleClearAllFilters}
                                    cabinLabel={(cls) => cabinClassLabel(t, cls)}
                                />
                            </div>
                        </aside>

                        {/* Main Content */}
                        <div className="w-full min-w-0 flex-1 space-y-4">
                            <div className="listing-toolbar flex-col sm:flex-row sm:items-center gap-3 mb-1">
                                <div className="min-w-0">
                                    <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                                        {isLoading
                                            ? t('flightSearch.resultsSearching')
                                            : t('flightSearch.resultsAvailable', { count: totalFlights })}
                                    </h2>
                                    {!isLoading && displayFlights.length > 0 && (
                                        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                            <span>{t('flightSearch.showingResults', { from: fromCode, to: toCode })}</span>
                                            {Number(flightsData?.fx?.etbPerUsd) > 0 && (
                                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/60 tabular-nums">
                                                    1 USD ≈ {Number(flightsData?.fx?.etbPerUsd).toFixed(2)} ETB
                                                </span>
                                            )}
                                        </p>
                                    )}
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => setMobileFiltersOpen((prev) => !prev)}
                                        className="lg:hidden h-9 px-3 text-xs font-semibold rounded-lg gap-1.5"
                                    >
                                        <SlidersHorizontal className="w-3.5 h-3.5" />
                                        <span>{t('flightSearch.filtersTitle')}</span>
                                        {activeFilterCount > 0 && (
                                            <span className="ml-0.5 inline-flex items-center justify-center px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-brand-primary text-white">
                                                {activeFilterCount}
                                            </span>
                                        )}
                                    </Button>

                                    <div className="flex items-center gap-1.5 flex-wrap">
                                        {(
                                            [
                                                { value: 'BEST', label: t('flightSearch.sortBest') },
                                                { value: 'CHEAPEST', label: t('flightSearch.sortCheapest') },
                                                { value: 'FASTEST', label: t('flightSearch.sortFastest') },
                                            ] as const
                                        ).map((tab) => {
                                            const active = (searchParams.orderBy || 'BEST').toUpperCase() === tab.value;
                                            return (
                                                <button
                                                    key={tab.value}
                                                    type="button"
                                                    onClick={() => handleFilterChange('orderBy', tab.value)}
                                                    className={`h-9 px-3 text-xs sm:text-sm font-semibold rounded-lg border transition-colors ${
                                                        active
                                                            ? 'bg-teal-600 border-teal-600 text-white shadow-sm'
                                                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:border-teal-500 hover:text-teal-700'
                                                    }`}
                                                >
                                                    {tab.label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>

                            {/* Collapsible Inline Mobile Filters (no sticky overlap) */}
                            {mobileFiltersOpen && (
                                <div className="lg:hidden space-y-3 animate-panel-reveal">
                                    <FlightFilters
                                        idPrefix="mobile"
                                        stops={searchParams.stops}
                                        cabinClass={searchParams.cabinClass}
                                        selectedAirline={searchParams.airlines}
                                        airlines={flightsData?.aggregation?.airlines || []}
                                        currency={searchParams.currency}
                                        onChangeStops={(val) => handleFilterChange('stops', val)}
                                        onChangeCabin={(val) => handleFilterChange('cabinClass', val)}
                                        onChangeAirline={(val) => handleFilterChange('airlines', val)}
                                        onClearAll={handleClearAllFilters}
                                        cabinLabel={(cls) => cabinClassLabel(t, cls)}
                                    />
                                    <div className="flex justify-end">
                                        <Button
                                            type="button"
                                            size="sm"
                                            onClick={() => setMobileFiltersOpen(false)}
                                            className="h-9 px-4 text-xs font-semibold bg-brand-primary text-white rounded-lg"
                                        >
                                            {t('flightSearch.done')}
                                        </Button>
                                    </div>
                                </div>
                            )}

                            {(isLoading || isFetching) && displayFlights.length === 0 && (
                                <div className="space-y-4">
                                    <div className="py-6 flex justify-center">
                                        <Preloader label={t('flightSearch.searching')} />
                                    </div>
                                    {[1, 2].map((i) => (
                                        <FlightCardSkeleton key={i} />
                                    ))}
                                </div>
                            )}

                            {error && (
                                <Card className="p-8 text-center border-red-100 dark:border-red-900/50 bg-red-50/50 dark:bg-red-950/25">
                                    <div className="text-red-600 dark:text-red-400 font-medium mb-2">{t('flightSearch.errorTitle')}</div>
                                    <p className="text-sm text-red-500/80 dark:text-red-300/90 mb-4">{t('flightSearch.errorHint')}</p>
                                    <Button variant="outline" size="sm" onClick={handleSearch} className="border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/40">
                                        {t('common.tryAgain')}
                                    </Button>
                                </Card>
                            )}

                            {!isLoading && displayFlights.length === 0 && !error && (
                                <Card className="p-12 text-center border-dashed border-2 border-gray-200 dark:border-slate-600 bg-gray-50/50 dark:bg-slate-800/40">
                                    <div className="w-16 h-16 bg-gray-100 dark:bg-slate-700 rounded-full flex items-center justify-center mx-auto mb-4">
                                        <Plane className="w-8 h-8 text-gray-400 dark:text-slate-500" />
                                    </div>
                                    <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-2">{t('flightSearch.emptyTitle')}</h3>
                                    <p className="text-gray-500 dark:text-slate-400 max-w-xs mx-auto mb-6">
                                        {t('flightSearch.emptyHint')}
                                    </p>
                                    <Button onClick={() => setHasSearched(false)} variant="outline">
                                        {t('flightSearch.changeSearch')}
                                    </Button>
                                </Card>
                            )}

                            {displayFlights.map((flight: any, idx: number) => (
                                <Card key={flight.id || `${flight.flightNumber}-${idx}`} className="listing-panel group overflow-hidden hover:shadow-md hover:border-teal-200/80 dark:hover:border-teal-800 transition-all duration-300">
                                    <div className="flex flex-col md:flex-row">
                                        {/* Main Info */}
                                        <div className="flex-1 p-3 sm:p-5">
                                            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 md:gap-6">
                                                {/* Airline */}
                                                <div className="flex items-center gap-2.5 sm:gap-3 w-full md:w-48">
                                                    <div className="w-10 h-10 md:w-14 md:h-14 shrink-0 bg-slate-50 dark:bg-slate-800 rounded-xl p-1.5 flex items-center justify-center border border-slate-100 dark:border-slate-600 group-hover:border-teal-200 transition-colors overflow-hidden">
                                                        {flight.airlineLogo ? (
                                                            <img src={flight.airlineLogo} alt={flight.airline} className="w-full h-full object-contain" />
                                                        ) : (
                                                            <Plane className="w-5 h-5 md:w-6 md:h-6 text-gray-300 dark:text-slate-600" />
                                                        )}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">{flight.airline || t('flightSearch.airlineFallback')}</h3>
                                                        <div className="flex items-center gap-1.5">
                                                            <span className="text-[11px] sm:text-xs text-gray-500 dark:text-slate-400">{flight.flightNumber}</span>
                                                            <span className="w-1 h-1 bg-gray-300 dark:bg-slate-600 rounded-full"></span>
                                                            <span className="text-[11px] sm:text-xs font-medium text-brand-primary">{flight.cabinClass}</span>
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* Route */}
                                                <div className="flex-1 w-full max-w-md mx-auto space-y-1.5 sm:space-y-2">
                                                    <div className="flex items-center justify-between">
                                                        <div className="text-left">
                                                            <div className="text-lg sm:text-xl md:text-2xl font-bold text-slate-900 dark:text-slate-100">{flight.departureTime}</div>
                                                            <div className="text-[11px] sm:text-xs font-bold text-gray-400 dark:text-slate-500 uppercase tracking-tighter">{fromCode}</div>
                                                        </div>

                                                        <div className="flex-1 px-2.5 sm:px-4 flex flex-col items-center">
                                                            <div className="text-[10px] font-medium text-gray-400 dark:text-slate-500 mb-1 uppercase tracking-widest">{flight.duration}</div>
                                                            <div className="w-full h-[2px] bg-gray-100 dark:bg-slate-700 relative">
                                                                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-brand-primary/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                                                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-card px-1.5 sm:px-2">
                                                                    <Plane className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-brand-primary/40 group-hover:text-brand-primary transition-colors rotate-90" />
                                                                </div>
                                                            </div>
                                                            <div className="text-[10px] font-bold text-brand-secondary mt-1 uppercase tracking-widest">{flight.stops}</div>
                                                        </div>

                                                        <div className="text-right">
                                                            <div className="text-lg sm:text-xl md:text-2xl font-bold text-slate-900 dark:text-slate-100">{flight.arrivalTime}</div>
                                                            <div className="text-[11px] sm:text-xs font-bold text-gray-400 dark:text-slate-500 uppercase tracking-tighter">{toCode}</div>
                                                        </div>
                                                    </div>
                                                    {flight.returnDepartureTime && (
                                                        <div className="flex items-center justify-between pt-1.5 border-t border-dashed border-gray-100 dark:border-slate-700/80 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                                                            <span className="font-semibold text-slate-700 dark:text-slate-200">{flight.returnDepartureTime}</span>
                                                            <span>{flight.returnDuration} • {flight.returnStops}</span>
                                                            <span className="font-semibold text-slate-700 dark:text-slate-200">{flight.returnArrivalTime}</span>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Price & Actions Section */}
                                        <div className="md:w-52 lg:w-56 bg-gray-50/60 dark:bg-slate-800/50 border-t md:border-t-0 md:border-l border-gray-100 dark:border-slate-700 p-3 sm:p-4 md:p-5 flex flex-row md:flex-col items-center justify-between md:justify-center gap-2.5 sm:gap-3">
                                            <div className="text-left md:text-center min-w-0">
                                                <div className="text-[10px] sm:text-[11px] text-gray-500 dark:text-slate-400 mb-0.5">{t('flightSearch.priceFrom')}</div>
                                                <div className="text-base sm:text-lg md:text-xl font-black text-brand-primary tabular-nums whitespace-nowrap">
                                                    {formatCurrency(flight.price?.amount || 0, flight.price?.currency || searchParams.currency || 'ETB')}
                                                </div>
                                                <div className="text-[9px] sm:text-[10px] text-gray-400 dark:text-slate-500 uppercase font-semibold tracking-wider">{t('flightSearch.inclTaxesFees')}</div>
                                            </div>
                                            <div className="flex flex-row md:flex-col items-center gap-1.5 sm:gap-2 shrink-0 md:w-full">
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => handleViewDetails(flight)}
                                                    className="h-8.5 sm:h-9 px-2.5 sm:px-3 text-xs font-semibold rounded-xl md:w-full md:order-2"
                                                >
                                                    {t('flightSearch.viewDetails')}
                                                </Button>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    onClick={() => handleBook(flight)}
                                                    className="h-8.5 sm:h-9 md:h-10 px-3.5 sm:px-4 text-xs sm:text-sm font-bold rounded-xl bg-brand-primary hover:bg-brand-dark text-white shadow-sm md:w-full md:order-1"
                                                >
                                                    {t('flightSearch.select')}
                                                </Button>
                                            </div>
                                        </div>
                                    </div>
                                </Card>
                            ))}

                            {/* Pagination Controls */}
                            {!isLoading && displayFlights.length > 0 && (totalPages > 1 || searchParams.page > 0 || hasNextPage) && (
                                <Card className="listing-panel p-3 sm:p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
                                    <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-medium">
                                        {t('flightSearch.pageOf', { page: searchParams.page + 1, totalPages })}
                                    </div>
                                    <div className="flex items-center gap-1.5 flex-wrap justify-center">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => handlePageChange(searchParams.page - 1)}
                                            disabled={searchParams.page === 0 || isFetching}
                                            className="h-9 px-2.5 text-xs font-semibold rounded-lg gap-1"
                                        >
                                            <ChevronLeft className="w-3.5 h-3.5" />
                                            <span>{t('flightSearch.previous')}</span>
                                        </Button>

                                        {(() => {
                                            const windowStart = Math.max(
                                                0,
                                                Math.min(searchParams.page - 2, totalPages - 5),
                                            );
                                            const windowEnd = Math.min(totalPages, windowStart + 5);
                                            const pages: number[] = [];
                                            for (let p = windowStart; p < windowEnd; p += 1) {
                                                pages.push(p);
                                            }
                                            return pages.map((p) => {
                                                const active = p === searchParams.page;
                                                return (
                                                    <Button
                                                        key={p}
                                                        type="button"
                                                        variant={active ? 'default' : 'outline'}
                                                        size="sm"
                                                        onClick={() => handlePageChange(p)}
                                                        disabled={isFetching}
                                                        className={`h-9 min-w-[36px] px-2.5 text-xs font-semibold rounded-lg ${
                                                            active
                                                                ? 'bg-brand-primary text-white border-brand-primary'
                                                                : ''
                                                        }`}
                                                    >
                                                        {p + 1}
                                                    </Button>
                                                );
                                            });
                                        })()}

                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => handlePageChange(searchParams.page + 1)}
                                            disabled={!hasNextPage || isFetching}
                                            className="h-9 px-2.5 text-xs font-semibold rounded-lg gap-1"
                                        >
                                            <span>{t('flightSearch.next')}</span>
                                            <ChevronRight className="w-3.5 h-3.5" />
                                        </Button>
                                    </div>
                                </Card>
                            )}
                        </div>
                    </div>
                </div>

                <FlightBookingModal
                    isOpen={isBookingOpen}
                    onClose={() => setIsBookingOpen(false)}
                    serviceName={
                        selectedFlight
                            ? t('flightSearch.bookingServiceName', {
                                  airline: selectedFlight.airline || t('flightSearch.airlineFallback'),
                                  from: fromCode,
                                  to: toCode,
                              })
                            : t('flightSearch.bookingDefaultName')
                    }
                    price={selectedFlight?.price?.amount || 0}
                    flightData={selectedFlight}
                    isLocal={isLocal}
                />

                {/* Flight Detail Modal - premium redesign */}
                {isDetailOpen && (
                    <div className="fixed inset-0 z-[10000] flex items-end md:items-center justify-center p-0 md:p-6 bg-slate-900/70 dark:bg-black/70 backdrop-blur-xs animate-backdrop-in">
                        <div className="w-full md:max-w-3xl bg-white dark:bg-slate-900 rounded-t-3xl md:rounded-3xl shadow-2xl border border-gray-100 dark:border-slate-700 max-h-[90vh] overflow-hidden flex flex-col animate-sheet-up">
                            <div className="flex items-center justify-between p-6 border-b border-gray-100 dark:border-slate-700 bg-gray-50/50 dark:bg-slate-800/80">
                                <div className="flex items-center gap-4">
                                    <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-600 p-1 shadow-sm">
                                        <button
                                            onClick={() => setShowSeatMap(false)}
                                            className={`px-4 py-2 text-xs font-bold rounded-lg transition-all ${!showSeatMap ? 'bg-brand-primary text-white shadow-md' : 'text-gray-500 dark:text-slate-400 hover:text-brand-primary'}`}
                                        >
                                            {t('flightSearch.modalJourney')}
                                        </button>
                                        <button
                                            onClick={() => setShowSeatMap(true)}
                                            className={`px-4 py-2 text-xs font-bold rounded-lg transition-all ${showSeatMap ? 'bg-brand-primary text-white shadow-md' : 'text-gray-500 dark:text-slate-400 hover:text-brand-primary'}`}
                                        >
                                            {t('flightSearch.modalSeatMap')}
                                        </button>
                                    </div>
                                </div>
                                <button
                                    onClick={() => setIsDetailOpen(false)}
                                    className="w-10 h-10 flex items-center justify-center rounded-full bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-600 text-gray-400 dark:text-slate-400 hover:text-gray-900 dark:hover:text-slate-100 hover:border-gray-300 dark:hover:border-slate-500 transition-all shadow-sm"
                                >
                                    ✕
                                </button>
                            </div>

                            <div className="p-6 overflow-y-auto custom-scrollbar bg-white dark:bg-slate-900">
                                {isDetailLoading && (
                                    <div className="flex flex-col items-center justify-center py-20 space-y-4">
                                        <div className="w-12 h-12 border-4 border-brand-primary/20 border-t-brand-primary rounded-full animate-spin"></div>
                                        <p className="text-gray-500 dark:text-slate-400 font-medium animate-pulse">{t('flightSearch.fetchingDetail')}</p>
                                    </div>
                                )}

                                {!isDetailLoading && (detailError || !flightDetail) ? (
                                    <div className="text-center py-16">
                                        <div className="w-16 h-16 bg-red-50 dark:bg-red-950/40 rounded-full flex items-center justify-center mx-auto mb-4">
                                            <Plane className="w-8 h-8 text-red-400 rotate-45" />
                                        </div>
                                        <h4 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-2">
                                            {isDetailExpired
                                                ? t('flightSearch.detail.offerExpiredTitle')
                                                : t('flightSearch.detailUnavailableTitle')}
                                        </h4>
                                        <p className="text-gray-500 dark:text-slate-400 max-w-xs mx-auto mb-6 text-sm">
                                            {isDetailExpired
                                                ? t('flightSearch.detail.offerExpiredHint')
                                                : t('flightSearch.detailUnavailableHint')}
                                        </p>
                                        <div className="flex items-center justify-center gap-3">
                                            {isDetailExpired && (
                                                <Button
                                                    onClick={() => {
                                                        setIsDetailOpen(false);
                                                        void refetchFlights();
                                                    }}
                                                    size="sm"
                                                    className="bg-brand-primary hover:bg-brand-dark text-white"
                                                >
                                                    {t('flightSearch.detail.refreshFlights')}
                                                </Button>
                                            )}
                                            <Button onClick={() => setIsDetailOpen(false)} variant="outline" size="sm">
                                                {t('flightSearch.close')}
                                            </Button>
                                        </div>
                                    </div>
                                ) : null}

                                {!isDetailLoading && !detailError && flightDetail && (
                                    <div className="space-y-8">
                                        {showSeatMap ? (
                                            <SeatMap
                                                offerToken={detailKey!}
                                                currencyCode={searchParams.currency || 'ETB'}
                                            />
                                        ) : (
                                            <FlightDetails detail={flightDetail?.detail?.data || flightDetail?.detail} />
                                        )}
                                    </div>
                                )}
                            </div>

                            {!isDetailLoading && !detailError && flightDetail && (
                                <div className="p-6 border-t border-gray-100 dark:border-slate-700 bg-gray-50/50 dark:bg-slate-800/80 flex items-center justify-between">
                                    <div className="text-xs text-gray-500 dark:text-slate-400 max-w-[200px]">
                                        {t('flightSearch.pricesDisclaimer')}
                                    </div>
                                    <Button
                                        onClick={() => {
                                            const latestDetail = flightDetail?.detail;
                                            const updatedFlight =
                                                latestDetail && selectedFlight
                                                    ? {
                                                        ...selectedFlight,
                                                        selectionKey: latestDetail.token || selectedFlight.selectionKey,
                                                        id: latestDetail.token || selectedFlight.id,
                                                        price: latestDetail.fareSummary?.total > 0
                                                            ? {
                                                                amount: latestDetail.fareSummary.total,
                                                                currency: latestDetail.fareSummary.currencyCode,
                                                                amountUsd: latestDetail.fareSummary.totalUsd ?? selectedFlight.price?.amountUsd,
                                                                fxEtbPerUsd: latestDetail.fareSummary.fxEtbPerUsd ?? selectedFlight.price?.fxEtbPerUsd,
                                                                fxSource: latestDetail.fareSummary.fxSource ?? selectedFlight.price?.fxSource,
                                                            }
                                                            : selectedFlight.price,
                                                    }
                                                    : selectedFlight;
                                            setIsDetailOpen(false);
                                            handleBook(updatedFlight);
                                        }}
                                        className="bg-brand-primary hover:bg-brand-dark text-white font-bold rounded-xl px-8 shadow-lg shadow-brand-primary/20"
                                    >
                                        {t('flightSearch.bookNow')}
                                    </Button>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </AdContainer>
    );
}

export default function FlightsPage() {
    return (
        <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><Preloader size="lg" /></div>}>
            <FlightsPageContent />
        </Suspense>
    );
}
