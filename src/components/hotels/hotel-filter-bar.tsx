"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { SlidersHorizontal, Filter, Map as MapIcon, X } from 'lucide-react';
import { HotelFilters as FilterType, Hotel } from '@/types';
import { HotelFilters } from '@/components/hotels/hotel-filters';
import { buildHotelsMapHref } from '@/lib/hotel-map-url';

interface HotelFilterBarProps {
  filters: FilterType;
  onFilterChange: (filters: FilterType) => void;
  hotels?: Hotel[];
  linkParams?: Record<string, string | number | undefined | null>;
  checkIn?: string;
  checkOut?: string;
  destId?: string;
}

export const HotelFilterBar: React.FC<HotelFilterBarProps> = ({
  filters,
  onFilterChange,
  hotels,
  linkParams,
  checkIn,
  checkOut,
  destId,
}) => {
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isSortOpen, setIsSortOpen] = useState(false);

  useEffect(() => {
    if (!isFilterOpen && !isSortOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFilterOpen(false);
        setIsSortOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isFilterOpen, isSortOpen]);
  const activeFilterCount =
    (filters.stars?.length || 0) +
    (filters.minRating ? 1 : 0) +
    (filters.minPrice ? 1 : 0) +
    (filters.maxPrice ? 1 : 0) +
    (filters.hotelName ? 1 : 0);
  const mapHref = buildHotelsMapHref(linkParams, filters);

  return (
    <div>
      {/* Mobile: compact bounded Sort, Filter, Map pills */}
      <div className="md:hidden flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setIsSortOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold shadow-2xs active:bg-slate-100 dark:active:bg-slate-800 transition-colors shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-teal-600 shrink-0" />
            <span>Sort</span>
          </button>
          <button
            type="button"
            onClick={() => setIsFilterOpen(true)}
            className={`inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-full border text-xs font-semibold shadow-2xs transition-colors shrink-0 ${
              activeFilterCount > 0
                ? 'bg-teal-50 dark:bg-teal-950/60 border-teal-500/60 text-teal-800 dark:text-teal-200'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 active:bg-slate-100 dark:active:bg-slate-800'
            }`}
          >
            <Filter className="w-3.5 h-3.5 text-teal-600 shrink-0" />
            <span>Filter</span>
            {activeFilterCount > 0 ? (
              <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-teal-600 text-white text-[10px] font-bold">
                {activeFilterCount}
              </span>
            ) : null}
          </button>
        </div>
        <Link
          href={mapHref}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold shadow-2xs hover:border-teal-500/60 hover:text-teal-700 active:bg-slate-100 dark:active:bg-slate-800 transition-colors shrink-0"
        >
          <MapIcon className="w-3.5 h-3.5 text-teal-600 shrink-0" />
          <span>Map</span>
        </Link>
      </div>

      {/* Tablet: horizontal filter dropdowns - mockup style */}
      <div className="hidden md:flex lg:hidden flex-wrap items-center gap-2 mt-4">
        <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mr-2">Filters:</span>
        <select
          value={filters.minPrice ? `${filters.minPrice}-${filters.maxPrice || ''}` : ''}
          onChange={(e) => {
            const v = e.target.value;
            if (v) {
              const [min, max] = v.split('-').map(Number);
              onFilterChange({ ...filters, minPrice: min, maxPrice: max || undefined });
            }
          }}
          className="px-3 py-2 rounded-xl border border-gray-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm font-medium text-gray-700 dark:text-slate-200 hover:border-teal-600/50 dark:hover:border-teal-500/50"
        >
          <option value="">Price Range</option>
          <option value="0-50">$0 - $50</option>
          <option value="50-100">$50 - $100</option>
          <option value="100-200">$100 - $200</option>
          <option value="200-500">$200 - $500</option>
        </select>
        <select
          value={(filters.stars || []).join(',')}
          onChange={(e) => {
            const v = e.target.value;
            onFilterChange({ ...filters, stars: v ? v.split(',').map(Number) : [] });
          }}
          className="px-3 py-2 rounded-xl border border-gray-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm font-medium text-gray-700 dark:text-slate-200 hover:border-teal-600/50 dark:hover:border-teal-500/50"
        >
          <option value="">Star Rating</option>
          <option value="5">5 Stars</option>
          <option value="4">4 Stars</option>
          <option value="3">3 Stars</option>
        </select>
        <select
          value={(filters.amenities || [])[0] || ''}
          onChange={(e) => {
            const v = e.target.value;
            onFilterChange({ ...filters, amenities: v ? [v] : [] });
          }}
          className="px-3 py-2 rounded-xl border border-gray-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm font-medium text-gray-700 dark:text-slate-200 hover:border-teal-600/50 dark:hover:border-teal-500/50"
        >
          <option value="">Amenities</option>
          <option value="wifi">Free WiFi</option>
          <option value="pool">Pool</option>
          <option value="spa">Spa</option>
          <option value="airport_shuttle">Airport Shuttle</option>
        </select>
        <select
          value={filters.minRating || ''}
          onChange={(e) => {
            const v = e.target.value;
            onFilterChange({ ...filters, minRating: v ? Number(v) : undefined });
          }}
          className="px-3 py-2 rounded-xl border border-gray-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm font-medium text-gray-700 dark:text-slate-200 hover:border-teal-600/50 dark:hover:border-teal-500/50"
        >
          <option value="">Guest Rating</option>
          <option value="90">9+</option>
          <option value="80">8+</option>
          <option value="70">7+</option>
        </select>
      </div>

      {/* Sort Modal - smooth animated bottom sheet */}
      {isSortOpen && (
        <div
          className="fixed inset-0 z-[10000] bg-black/50 backdrop-blur-xs flex items-end animate-backdrop-in"
          onClick={() => setIsSortOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 w-full rounded-t-2xl p-4 shadow-2xl animate-sheet-up border-t border-gray-100 dark:border-slate-700"
            style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600 mx-auto mb-3" />
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-gray-900 dark:text-slate-100">Sort by</h3>
              <button
                type="button"
                className="h-8 w-8 rounded-full hover:bg-gray-100 dark:hover:bg-slate-800 grid place-items-center transition-colors"
                onClick={() => setIsSortOpen(false)}
                aria-label="Close sort"
              >
                <X className="w-4 h-4 text-gray-500 dark:text-slate-400" />
              </button>
            </div>
            <div className="grid gap-2">
              {[
                { label: 'Lowest Price First', value: 'price' },
                { label: 'Star rating and price', value: 'class_descending' },
                { label: 'Popularity', value: 'popularity' },
              ].map((opt) => {
                const active = filters.sortOrder === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      onFilterChange({ ...filters, sortOrder: opt.value });
                      setIsSortOpen(false);
                    }}
                    className={`w-full text-left px-4 py-3 rounded-xl border text-sm font-bold transition-all active:scale-[0.99] ${active
                      ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400'
                      : 'border-gray-200 dark:border-slate-600 text-gray-700 dark:text-slate-200 hover:border-gray-300 dark:hover:border-slate-500'
                      }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Filter Modal - smooth animated bottom sheet with clean embedded inputs */}
      {isFilterOpen && (
        <div
          className="fixed inset-0 z-[10000] bg-black/50 backdrop-blur-xs flex items-end animate-backdrop-in"
          onClick={() => setIsFilterOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 w-full max-h-[85dvh] rounded-t-2xl shadow-2xl animate-sheet-up border-t border-gray-100 dark:border-slate-700 flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 px-4 pt-2.5 pb-3 border-b border-gray-100 dark:border-slate-800">
              <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600 mx-auto mb-2.5" />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                  <h3 className="text-sm font-bold text-gray-900 dark:text-slate-100">Filters</h3>
                  {activeFilterCount > 0 ? (
                    <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-teal-600 text-white text-[10px] font-bold">
                      {activeFilterCount}
                    </span>
                  ) : null}
                </div>
                <button
                  type="button"
                  className="h-8 w-8 rounded-full hover:bg-gray-100 dark:hover:bg-slate-800 grid place-items-center transition-colors"
                  onClick={() => setIsFilterOpen(false)}
                  aria-label="Close filters"
                >
                  <X className="w-4 h-4 text-gray-500 dark:text-slate-400" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto px-4 py-1 scrollbar-hide">
              <HotelFilters
                embedded
                hotels={hotels}
                filters={filters}
                onFilterChange={onFilterChange}
                showMapPreview={false}
                linkParams={linkParams}
                checkIn={checkIn}
                checkOut={checkOut}
                destId={destId}
              />
            </div>

            <div
              className="shrink-0 px-4 pt-2.5 pb-3 border-t border-gray-100 dark:border-slate-800 bg-white dark:bg-slate-900"
              style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
            >
              <button
                type="button"
                onClick={() => setIsFilterOpen(false)}
                className="w-full h-10 rounded-xl bg-brand-primary hover:bg-teal-700 text-white text-xs font-bold shadow-sm transition-colors active:scale-[0.99]"
              >
                Show results
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
