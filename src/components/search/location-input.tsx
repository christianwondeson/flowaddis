"use client";

import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { MapPin, Search, Plane, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { LocationSuggestion } from '@/types/api';
import { LOCATION_PRESETS } from '@/data/location-presets';
import { HOTEL_LOCATION_PRESETS } from '@/data/hotel-location-presets';
import axios from 'axios';

interface LocationInputProps {
    value: string;
    onChange: (value: string) => void;
    onSelect?: (name: string, code: string) => void;
    onSelectLocation?: (location: any) => void;
    label?: string;
    placeholder?: string;
    api?: 'flights' | 'hotels';
    icon?: React.ReactNode;
    className?: string;
    dropdownAlign?: 'left' | 'right';
    /** If true, opens dropdown and fetches suggestions on mount (for card→hotels flow). */
    autoOpen?: boolean;
    /** When true, renders a quick clear (×) button inside the input when non-empty. */
    clearable?: boolean;
    onClear?: () => void;
}

export const LocationInput: React.FC<LocationInputProps> = ({
    value,
    onChange,
    onSelect,
    onSelectLocation,
    label = "Destination",
    placeholder = "Where are you going?",
    api = 'flights',
    icon,
    className,
    dropdownAlign = 'left',
    autoOpen = false,
    clearable = false,
    onClear,
}) => {
    const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([]);
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [notFound, setNotFound] = useState(false);
    const [hasInteracted, setHasInteracted] = useState(false);
    const wrapperRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLDivElement>(null);
    const dropdownRef = useRef<HTMLDivElement>(null);
    const [dropdownCoords, setDropdownCoords] = useState<{
        top?: number;
        bottom?: number;
        left: number;
        width: number;
        maxHeight: number;
        placement: 'bottom' | 'top';
    } | null>(null);

    // Card→hotels flow: open suggestions immediately so user can pick the best match
    useEffect(() => {
        if (!autoOpen) return;
        setHasInteracted(true);
        setShowSuggestions(true);
    }, [autoOpen]);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            const target = event.target as Node;
            const inWrapper = wrapperRef.current?.contains(target);
            const inDropdown = dropdownRef.current?.contains(target);
            if (!inWrapper && !inDropdown) {
                setShowSuggestions(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    useEffect(() => {
        const updatePosition = () => {
            if (!showSuggestions || !inputRef.current) return;
            const rect = inputRef.current.getBoundingClientRect();
            const vv = typeof window !== 'undefined' ? window.visualViewport : null;
            const vw = vv?.width || (typeof window !== 'undefined' ? window.innerWidth : 1024);
            const vh = vv?.height || (typeof window !== 'undefined' ? window.innerHeight : 768);
            const vpTop = vv?.offsetTop || 0;
            const vpLeft = vv?.offsetLeft || 0;

            const actualWidth =
                vw < 640
                    ? Math.min(Math.max(rect.width, 260), vw - 16)
                    : Math.min(Math.max(rect.width, 340), vw - 16);
            const preferredLeft = dropdownAlign === 'right' ? rect.right - actualWidth : rect.left;
            const clampedLeft = Math.max(vpLeft + 8, Math.min(preferredLeft, vpLeft + vw - actualWidth - 8));

            const spaceBelow = vpTop + vh - rect.bottom - 10;
            const spaceAbove = rect.top - vpTop - 10;
            const placement: 'bottom' | 'top' =
                spaceBelow < 180 && spaceAbove > spaceBelow ? 'top' : 'bottom';
            const available = placement === 'bottom' ? spaceBelow : spaceAbove;
            const maxHeight = Math.max(140, Math.min(340, available));

            if (placement === 'top') {
                const layoutHeight = typeof window !== 'undefined' ? window.innerHeight : vh;
                setDropdownCoords({
                    bottom: Math.max(8, layoutHeight - rect.top + 6),
                    left: clampedLeft,
                    width: actualWidth,
                    maxHeight,
                    placement,
                });
            } else {
                setDropdownCoords({
                    top: Math.max(8, rect.bottom + 6),
                    left: clampedLeft,
                    width: actualWidth,
                    maxHeight,
                    placement,
                });
            }
        };
        if (showSuggestions) {
            updatePosition();
            window.addEventListener('scroll', updatePosition, true);
            window.addEventListener('resize', updatePosition);
            window.visualViewport?.addEventListener('resize', updatePosition);
            window.visualViewport?.addEventListener('scroll', updatePosition);
        }
        return () => {
            window.removeEventListener('scroll', updatePosition, true);
            window.removeEventListener('resize', updatePosition);
            window.visualViewport?.removeEventListener('resize', updatePosition);
            window.visualViewport?.removeEventListener('scroll', updatePosition);
        };
    }, [showSuggestions, dropdownAlign]);

    useEffect(() => {
        const fetchSuggestions = async () => {
            const trimmedValue = value.trim();

            // Reset not found when user types
            setNotFound(false);

            // If user hasn't interacted yet, keep dropdown hidden
            if (!hasInteracted) {
                setShowSuggestions(false);
                return;
            }

            // Show nothing for very short queries
            if (trimmedValue.length < 2) {
                setSuggestions([]);
                setShowSuggestions(false);
                return;
            }

            setIsLoading(true);
            setShowSuggestions(true);
            try {
                const endpoint = api === 'hotels' ? '/api/hotels/locations' : '/api/flights/locations';
                const response = await axios.get(`${endpoint}?name=${encodeURIComponent(trimmedValue)}`);

                if (Array.isArray(response.data) && response.data.length > 0) {
                    setSuggestions(response.data);
                    setShowSuggestions(true);
                    setNotFound(false);
                } else {
                    // API returned empty array - location not found
                    setSuggestions([]);
                    setNotFound(true);
                    setShowSuggestions(true);
                }
            } catch (error) {
                console.error('Error fetching suggestions:', error);
                // On error, also show not found
                setSuggestions([]);
                setNotFound(true);
                setShowSuggestions(true);
            } finally {
                setIsLoading(false);
            }
        };

        const debounce = setTimeout(fetchSuggestions, 300);
        return () => clearTimeout(debounce);
    }, [value, api, hasInteracted]);

    const handleSelect = (suggestion: LocationSuggestion) => {
        const name = suggestion.name ?? '';
        const code = suggestion.id ?? suggestion.code ?? suggestion.dest_id ?? suggestion.short_code ?? suggestion.iata_code ?? '';

        onChange(name);
        if (onSelect) {
            onSelect(name, code);
        }
        if (onSelectLocation) {
            onSelectLocation(suggestion);
        }
        setShowSuggestions(false);
    };

    const showDropdown = showSuggestions && (suggestions.length > 0 || notFound || isLoading);
    const dropdownContent = showDropdown && dropdownCoords && (
        <div
            ref={dropdownRef}
            className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-gray-200 dark:border-slate-600 overflow-y-auto scrollbar-hide animate-in fade-in zoom-in-95 duration-200"
            style={{
                position: 'fixed',
                ...(dropdownCoords.placement === 'top'
                    ? { bottom: dropdownCoords.bottom }
                    : { top: dropdownCoords.top }),
                left: dropdownCoords.left,
                width: dropdownCoords.width,
                maxHeight: dropdownCoords.maxHeight,
                zIndex: 10050,
            }}
        >
            {isLoading ? (
                <div className="p-4 text-center text-gray-500 dark:text-slate-400">
                    <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-brand-primary mx-auto"></div>
                    <p className="mt-2 text-sm">Searching...</p>
                </div>
            ) : notFound ? (
                <div className="p-5 text-center">
                    <div className="w-10 h-10 rounded-full bg-gray-100 dark:bg-slate-800 flex items-center justify-center mx-auto mb-2.5">
                        <Search className="w-5 h-5 text-gray-400 dark:text-slate-500" />
                    </div>
                    <p className="text-sm font-semibold text-gray-700 dark:text-slate-200">Location not found</p>
                    <p className="text-xs text-gray-500 dark:text-slate-400 mt-1">Please try a different search term</p>
                </div>
            ) : (
                <div className="py-1.5">
                    {suggestions.map((item: LocationSuggestion, idx) => (
                        <button
                            key={`${item.dest_id || item.code || item.short_code || item.iata_code || item.name}-${idx}`}
                            onClick={() => handleSelect(item)}
                            className="w-full text-left px-3 py-2.5 sm:px-4 sm:py-3 hover:bg-gray-50 dark:hover:bg-slate-800 flex items-center gap-2.5 sm:gap-3 transition-colors border-b border-gray-50 dark:border-slate-700 last:border-0 group"
                        >
                            <div className="shrink-0 w-10 h-10 sm:w-11 sm:h-11 rounded-lg sm:rounded-xl overflow-hidden bg-gray-100 dark:bg-slate-800 flex items-center justify-center group-hover:bg-white dark:group-hover:bg-slate-700 transition-colors">
                                {item.photoUri || item.image_url ? (
                                    <img src={item.photoUri || item.image_url} alt="" className="w-full h-full object-cover" />
                                ) : (
                                    <div className="bg-teal-50 dark:bg-teal-950/60 p-2 rounded-full group-hover:bg-teal-100 transition-colors">
                                        {api === 'flights' ? (
                                            <Plane className="w-4 h-4 sm:w-5 sm:h-5 text-brand-primary" />
                                        ) : (
                                            <MapPin className="w-4 h-4 sm:w-5 sm:h-5 text-brand-primary" />
                                        )}
                                    </div>
                                )}
                            </div>
                            <div className="flex-1 min-w-0">
                                <div className="font-bold text-gray-900 dark:text-slate-100 text-xs sm:text-sm line-clamp-1">
                                    {item.name || item.label}
                                    {(item.short_code || item.iata_code) ? ` (${item.short_code || item.iata_code})` : ''}
                                </div>
                                <div className="text-[11px] sm:text-xs text-gray-500 dark:text-slate-400 truncate">
                                    {[item.cityName || item.city_name, item.countryName || item.country].filter(Boolean).join(', ')}
                                    {item.nr_hotels ? ` • ${item.nr_hotels} hotels` : ''}
                                </div>
                            </div>
                            {(item.dest_type || item.type || item.iata_code) && (
                                <span className="shrink-0 text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider px-1.5 sm:px-2 py-0.5 sm:py-1 bg-brand-primary/5 text-brand-primary rounded-md border border-brand-primary/10">
                                    {item.dest_type || item.type || 'AIRPORT'}
                                </span>
                            )}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );

    return (
        <div ref={wrapperRef} className={cn("relative w-full", className)}>
            <div ref={inputRef}>
                <Input
                    label={label}
                    value={value}
                    onChange={(e) => {
                        onChange(e.target.value);
                        if (!hasInteracted) {
                            setHasInteracted(true);
                        }
                    }}
                    placeholder={placeholder}
                    icon={icon || <MapPin className="w-4 h-4 text-teal-600 dark:text-teal-400" />}
                    suffix={
                        clearable && value.trim().length > 0 ? (
                            <button
                                type="button"
                                aria-label="Clear destination"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onChange('');
                                    onClear?.();
                                    setHasInteracted(true);
                                    setSuggestions(api === 'hotels' ? HOTEL_LOCATION_PRESETS : LOCATION_PRESETS);
                                    setShowSuggestions(true);
                                }}
                                className="h-5 w-5 rounded-full hover:bg-slate-200 dark:hover:bg-slate-700 grid place-items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        ) : undefined
                    }
                    onClick={() => {
                        if (!hasInteracted) {
                            setSuggestions(api === 'hotels' ? HOTEL_LOCATION_PRESETS : LOCATION_PRESETS);
                            setShowSuggestions(true);
                            setHasInteracted(true);
                        }
                    }}
                    onFocus={() => {
                        if (hasInteracted && suggestions.length > 0) {
                            setShowSuggestions(true);
                        }
                    }}
                />
            </div>

            {/* Suggestions Dropdown - Rendered in portal to escape overflow/z-index */}
            {showDropdown && dropdownCoords && typeof document !== 'undefined' &&
                createPortal(dropdownContent, document.body)}
        </div>
    );
};
