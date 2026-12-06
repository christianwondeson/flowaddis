"use client";

import React from 'react';
import { Calendar as CalendarIcon, Loader2, MapPin, Pencil, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { LocationInput } from '@/components/search/location-input';
import { GuestSelector } from '@/components/search/guest-selector';
import { Calendar } from '@/components/ui/calendar';
import { Popover } from '@/components/ui/popover';
import { formatDateLocal, parseDateLocal, formatDateEnglishStr } from '@/lib/date-utils';

interface HotelSearchFormProps {
    destination: string;
    checkIn: string;
    checkOut: string;
    guests: { adults: number; children: number; rooms: number };
    isLoading: boolean;
    onDestinationChange: (value: string) => void;
    onCheckInChange: (value: string) => void;
    onCheckOutChange: (value: string) => void;
    onGuestsChange: (value: { adults: number; children: number; rooms: number }) => void;
    onSearch: () => void;
    /** When true on mobile, shows the detailed panel by default */
    initialOpen?: boolean;
    onLocationSelect?: (location: any) => void;
    /** When provided, search runs automatically when user selects a location (easier UX) */
    onLocationSelectAndSearch?: (location: any) => void;
    /** If true, open location dropdown immediately so user picks exact match first */
    locationAutoOpen?: boolean;
    /** `pickLocation=1` flow: clearer mobile copy and keep mobile panel in sync with URL */
    pickLocationMode?: boolean;
}

export const HotelSearchForm: React.FC<HotelSearchFormProps> = ({
    destination,
    checkIn,
    checkOut,
    guests,
    isLoading,
    onDestinationChange,
    onLocationSelect,
    onLocationSelectAndSearch,
    onCheckInChange,
    onCheckOutChange,
    onGuestsChange,
    onSearch,
    initialOpen = false,
    locationAutoOpen = false,
    pickLocationMode = false,
}) => {
    const [mobileOpen, setMobileOpen] = React.useState<boolean>(initialOpen || locationAutoOpen);
    const [isDesktop, setIsDesktop] = React.useState(false);
    const [showCI, setShowCI] = React.useState(false);
    const [showCO, setShowCO] = React.useState(false);
    const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

    const datesSummary = React.useMemo(() => {
        if (checkIn && checkOut) return `${formatDateEnglishStr(checkIn)} - ${formatDateEnglishStr(checkOut)}`;
        if (checkIn) return `${formatDateEnglishStr(checkIn)} - Select`;
        if (checkOut) return `Select - ${formatDateEnglishStr(checkOut)}`;
        return 'Select dates';
    }, [checkIn, checkOut]);

    const guestsSummary = React.useMemo(() => `${guests.adults} adults`, [guests]);

    const handleSearchClick = () => {
        onSearch();
        // Collapse mobile panel after search
        setMobileOpen(false);
        setShowCI(false);
        setShowCO(false);
    };

    // Ensure we only auto-open ONE LocationInput (mobile or desktop) to avoid duplicate portals.
    React.useEffect(() => {
        if (typeof window === 'undefined') return;
        const mq = window.matchMedia('(min-width: 768px)'); // tailwind md breakpoint
        const apply = () => setIsDesktop(mq.matches);
        apply();
        mq.addEventListener?.('change', apply);
        return () => mq.removeEventListener?.('change', apply);
    }, []);

    // Desktop: never keep the (hidden) mobile sheet "open". Mobile + pick URL: keep sheet open after client navigations.
    React.useEffect(() => {
        if (isDesktop) {
            if (mobileOpen) setMobileOpen(false);
        } else if (locationAutoOpen) {
            setMobileOpen(true);
        }
    }, [isDesktop, mobileOpen, locationAutoOpen]);

    // Close mobile calendar dialog on Escape
    React.useEffect(() => {
        if (!showCI && !showCO) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setShowCI(false);
                setShowCO(false);
            }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [showCI, showCO]);

    return (
        <Card className="listing-search p-2.5 sm:p-5 md:p-6 mb-0">
            {/* Mobile compact bar - visual edit cue + compact touch targets */}
            <div className="md:hidden">
                {!mobileOpen && (
                    <button
                        type="button"
                        onClick={() => setMobileOpen(true)}
                        className="group w-full text-left bg-white dark:bg-slate-900 border border-teal-500/45 hover:border-teal-500 rounded-xl px-3 py-2 shadow-xs active:bg-slate-50 dark:active:bg-slate-800 transition-all min-h-[46px]"
                        aria-label="Edit hotel search filters"
                    >
                        <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950/60 flex items-center justify-center shrink-0">
                                <Search className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                            </div>
                            <div className="flex-1 min-w-0">
                                <div className="text-sm font-bold text-gray-900 dark:text-slate-100 truncate">
                                    {pickLocationMode && !destination.trim()
                                        ? 'Choose your destination'
                                        : destination.trim()
                                            ? destination
                                            : 'Destination'}
                                </div>
                                <div className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5 truncate">
                                    {pickLocationMode && !destination.trim() ? (
                                        <span>Tap to search suggestions</span>
                                    ) : (
                                        <>
                                            <span className="truncate">{datesSummary}</span>
                                            <span>·</span>
                                            <span className="shrink-0">{guestsSummary}</span>
                                        </>
                                    )}
                                </div>
                            </div>
                            <span className="edit-glow-cue inline-flex items-center gap-1 rounded-full bg-teal-50 dark:bg-teal-950/80 border border-teal-400/60 px-2.5 py-1 text-[11px] font-bold text-teal-700 dark:text-teal-300 shrink-0 transition-transform group-active:scale-95">
                                <Pencil className="w-3 h-3 shrink-0" />
                                <span>Edit</span>
                            </span>
                        </div>
                    </button>
                )}

                {mobileOpen && (
                    <div className="relative z-[80] animate-panel-reveal">
                        <div className="edit-panel-glow w-full bg-white dark:bg-slate-900 rounded-2xl p-3 border-2 border-teal-500/75 dark:border-teal-400/70">
                            <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-teal-100 dark:border-teal-900/50">
                                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                                    <span className="w-2 h-2 rounded-full bg-teal-500 shadow-[0_0_8px_rgba(13,148,136,0.8)]" />
                                    <Pencil className="w-3 h-3" />
                                    <span>Edit search</span>
                                </div>
                                {!pickLocationMode ? (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setMobileOpen(false);
                                            setShowCI(false);
                                            setShowCO(false);
                                        }}
                                        aria-label="Close search editor"
                                        className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                ) : null}
                            </div>

                            <div className="mb-2.5">
                                <LocationInput
                                    label="Destination"
                                    placeholder="City, area, or hotel"
                                    value={destination}
                                    onChange={onDestinationChange}
                                    onSelectLocation={(loc) => {
                                        onLocationSelect?.(loc);
                                        onLocationSelectAndSearch?.(loc);
                                    }}
                                    api="hotels"
                                    clearable
                                    onClear={() => onDestinationChange('')}
                                    icon={<MapPin className="w-4 h-4 text-teal-600 dark:text-teal-400" />}
                                    autoOpen={locationAutoOpen && !isDesktop && mobileOpen}
                                    className="[&>div]:space-y-0 [&_label]:block [&_label]:text-[10.5px] [&_label]:font-bold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-slate-500 dark:[&_label]:text-slate-400 [&_label]:mb-1 [&_input]:h-10 [&_input]:rounded-xl [&_input]:bg-gray-50/90 dark:[&_input]:bg-slate-800/90 [&_input]:border-gray-200 dark:[&_input]:border-slate-600 [&_input]:text-xs [&_input]:sm:text-[13px] [&_input]:font-medium [&_input]:focus-visible:ring-2 [&_input]:focus-visible:ring-teal-500/20 [&_input]:focus-visible:ring-offset-0 [&_input]:focus-visible:border-teal-500"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-2 mb-2.5">
                                <div className="w-full">
                                    <button type="button" onClick={() => { setShowCI((s) => !s); setShowCO(false); }} className="w-full text-left group">
                                        <span className="block text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                                            Check-in
                                        </span>
                                        <div className="flex items-center gap-2 w-full h-10 px-3 bg-gray-50/90 dark:bg-slate-800/90 border border-gray-200 dark:border-slate-600 rounded-xl group-hover:border-teal-500/60 transition-colors">
                                            <CalendarIcon className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                                            <span className="text-gray-900 dark:text-slate-100 text-xs sm:text-[13px] font-medium truncate">
                                                {checkIn ? formatDateEnglishStr(checkIn) : 'Select date'}
                                            </span>
                                        </div>
                                    </button>
                                </div>
                                <div className="w-full">
                                    <button type="button" onClick={() => { setShowCO((s) => !s); setShowCI(false); }} className="w-full text-left group">
                                        <span className="block text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                                            Check-out
                                        </span>
                                        <div className="flex items-center gap-2 w-full h-10 px-3 bg-gray-50/90 dark:bg-slate-800/90 border border-gray-200 dark:border-slate-600 rounded-xl group-hover:border-teal-500/60 transition-colors">
                                            <CalendarIcon className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                                            <span className="text-gray-900 dark:text-slate-100 text-xs sm:text-[13px] font-medium truncate">
                                                {checkOut ? formatDateEnglishStr(checkOut) : 'Select date'}
                                            </span>
                                        </div>
                                    </button>
                                </div>
                            </div>

                            {(showCI || showCO) && (
                                <div
                                    className="fixed inset-0 z-[10020] bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-3 animate-backdrop-in"
                                    onClick={() => {
                                        setShowCI(false);
                                        setShowCO(false);
                                    }}
                                >
                                    <div
                                        className="w-full max-w-[340px] bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-2xl shadow-2xl p-3.5 max-h-[85dvh] overflow-y-auto animate-sheet-up"
                                        onClick={(e) => e.stopPropagation()}
                                    >
                                        <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-100 dark:border-slate-800">
                                            <span className="text-xs font-bold uppercase tracking-wide text-teal-700 dark:text-teal-300">
                                                {showCI ? 'Select check-in date' : 'Select check-out date'}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setShowCI(false);
                                                    setShowCO(false);
                                                }}
                                                aria-label="Close calendar"
                                                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                                            >
                                                <X className="w-4 h-4" />
                                            </button>
                                        </div>
                                        {showCI ? (
                                            <Calendar
                                                selected={checkIn ? parseDateLocal(checkIn) : undefined}
                                                onSelect={(date) => {
                                                    if (!date) return;
                                                    const nextCi = formatDateLocal(date);
                                                    onCheckInChange(nextCi);
                                                    if (!checkOut || checkOut <= nextCi) {
                                                        onCheckOutChange(formatDateLocal(addDays(date, 1)));
                                                    }
                                                    setShowCI(false);
                                                    setShowCO(true);
                                                }}
                                                minDate={new Date()}
                                            />
                                        ) : (
                                            <Calendar
                                                selected={checkOut ? parseDateLocal(checkOut) : undefined}
                                                onSelect={(date) => {
                                                    if (!date) return;
                                                    onCheckOutChange(formatDateLocal(date));
                                                    setShowCO(false);
                                                }}
                                                minDate={checkIn ? addDays(parseDateLocal(checkIn), 1) : addDays(new Date(), 1)}
                                            />
                                        )}
                                    </div>
                                </div>
                            )}

                            <div className="mb-3">
                                <GuestSelector
                                    label="Guests & rooms"
                                    compact
                                    adults={guests.adults}
                                    children={guests.children}
                                    rooms={guests.rooms}
                                    onChange={(a, c, r) => onGuestsChange({ adults: a, children: c, rooms: r })}
                                />
                            </div>

                            <div className="flex items-center justify-end gap-2">
                                {!pickLocationMode ? (
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                            setMobileOpen(false);
                                            setShowCI(false);
                                            setShowCO(false);
                                        }}
                                        className="h-9 px-3 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300"
                                    >
                                        Cancel
                                    </Button>
                                ) : null}
                                <Button
                                    onClick={handleSearchClick}
                                    disabled={isLoading}
                                    className="h-9 px-5 w-auto rounded-xl flex items-center justify-center gap-1.5 bg-brand-primary hover:bg-teal-700 text-white font-bold text-xs shadow-sm disabled:opacity-75"
                                >
                                    {isLoading ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                        <Search className="w-3.5 h-3.5" />
                                    )}
                                    <span>{isLoading ? 'Updating...' : 'Search'}</span>
                                </Button>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Desktop form — aligned 44px fields + uppercase labels */}
            <div className="hidden md:grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-4">
                    <LocationInput
                        label="Destination"
                        placeholder="e.g. Addis Ababa, Ethiopia"
                        value={destination}
                        onChange={onDestinationChange}
                        onSelectLocation={(loc) => {
                            onLocationSelect?.(loc);
                            onLocationSelectAndSearch?.(loc);
                        }}
                        api="hotels"
                        clearable
                        onClear={() => onDestinationChange('')}
                        icon={<MapPin className="w-4 h-4 text-teal-600 dark:text-teal-400" />}
                        autoOpen={locationAutoOpen && isDesktop}
                        className="[&>div]:space-y-0 [&_label]:block [&_label]:text-[10.5px] [&_label]:font-bold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-slate-500 dark:[&_label]:text-slate-400 [&_label]:mb-1 [&_input]:h-11 [&_input]:rounded-xl [&_input]:bg-gray-50/90 dark:[&_input]:bg-slate-800/90 [&_input]:border-gray-200 dark:[&_input]:border-slate-600 [&_input]:text-sm [&_input]:font-medium [&_input]:focus-visible:ring-2 [&_input]:focus-visible:ring-teal-500/20 [&_input]:focus-visible:ring-offset-0 [&_input]:focus-visible:border-teal-500"
                    />
                </div>
                <div className="md:col-span-4">
                    <div className="grid grid-cols-2 gap-2.5">
                        <Popover
                            trigger={
                                <div className="w-full cursor-pointer group">
                                    <label className="block text-[10.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                                        Check-in
                                    </label>
                                    <div className="flex items-center gap-2.5 w-full h-11 px-3 bg-gray-50/90 dark:bg-slate-800/90 border border-gray-200 dark:border-slate-600 rounded-xl hover:bg-white dark:hover:bg-slate-800 hover:border-teal-500/60 transition-all">
                                        <CalendarIcon className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                                        <span className="text-gray-900 dark:text-slate-100 font-medium text-sm truncate">
                                            {checkIn ? formatDateEnglishStr(checkIn) : 'Select date'}
                                        </span>
                                    </div>
                                </div>
                            }
                            content={
                                <div className="w-full">
                                    <Calendar
                                        selected={checkIn ? parseDateLocal(checkIn) : undefined}
                                        onSelect={(date) => onCheckInChange(formatDateLocal(date))}
                                        minDate={new Date()}
                                    />
                                </div>
                            }
                        />
                        <Popover
                            trigger={
                                <div className="w-full cursor-pointer group">
                                    <label className="block text-[10.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                                        Check-out
                                    </label>
                                    <div className="flex items-center gap-2.5 w-full h-11 px-3 bg-gray-50/90 dark:bg-slate-800/90 border border-gray-200 dark:border-slate-600 rounded-xl hover:bg-white dark:hover:bg-slate-800 hover:border-teal-500/60 transition-all">
                                        <CalendarIcon className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                                        <span className="text-gray-900 dark:text-slate-100 font-medium text-sm truncate">
                                            {checkOut ? formatDateEnglishStr(checkOut) : 'Select date'}
                                        </span>
                                    </div>
                                </div>
                            }
                            content={
                                <div className="w-full">
                                    <Calendar
                                        selected={checkOut ? parseDateLocal(checkOut) : undefined}
                                        onSelect={(date) => onCheckOutChange(formatDateLocal(date))}
                                        minDate={checkIn ? parseDateLocal(checkIn) : new Date()}
                                    />
                                </div>
                            }
                        />
                    </div>
                </div>
                <div className="md:col-span-2">
                    <GuestSelector
                        label="Guests & rooms"
                        compact
                        adults={guests.adults}
                        children={guests.children}
                        rooms={guests.rooms}
                        onChange={(a, c, r) => onGuestsChange({ adults: a, children: c, rooms: r })}
                    />
                </div>
                <div className="md:col-span-2">
                    <Button
                        onClick={handleSearchClick}
                        disabled={isLoading}
                        className="w-full h-11 flex items-center justify-center gap-2 bg-brand-primary hover:bg-teal-700 text-white font-bold text-sm rounded-xl shadow-md shadow-brand-primary/20 transition-all disabled:opacity-75"
                    >
                        {isLoading ? (
                            <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>Updating...</span>
                            </>
                        ) : (
                            <>
                                <Search className="w-4 h-4" />
                                <span>Search</span>
                            </>
                        )}
                    </Button>
                </div>
            </div>
        </Card>
    );
};
