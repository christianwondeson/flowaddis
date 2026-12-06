"use client";

import React from 'react';
import { Card } from '@/components/ui/card';
import { formatCurrency } from '@/lib/currency';
import { useTranslations } from '@/components/providers/locale-provider';

export interface FlightAirlineOption {
    name: string;
    iataCode?: string;
    logoUrl?: string;
    count?: number;
    minPrice?: {
        amount?: number;
        units?: number;
        currencyCode?: string;
    } | null;
}

interface FlightFiltersProps {
    idPrefix: string;
    stops?: string;
    cabinClass: string;
    selectedAirline?: string;
    airlines?: FlightAirlineOption[];
    currency?: string;
    onChangeStops: (value: string) => void;
    onChangeCabin: (value: string) => void;
    onChangeAirline: (value: string | undefined) => void;
    onClearAll: () => void;
    cabinLabel: (cls: string) => string;
}

export function FlightFilters({
    idPrefix,
    stops,
    cabinClass,
    selectedAirline,
    airlines = [],
    currency = 'USD',
    onChangeStops,
    onChangeCabin,
    onChangeAirline,
    onClearAll,
    cabinLabel,
}: FlightFiltersProps) {
    const { t } = useTranslations();

    return (
        <div className="space-y-3 sm:space-y-4">
            <Card className="listing-panel p-3 sm:p-4 lg:p-5">
                <div className="flex items-center justify-between mb-3">
                    <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm sm:text-base">
                        {t('flightSearch.filtersTitle')}
                    </h3>
                    <button
                        type="button"
                        onClick={onClearAll}
                        className="text-xs font-medium text-brand-primary hover:underline"
                    >
                        {t('flightSearch.clearAll')}
                    </button>
                </div>

                {/* Stops Filter */}
                <div className="space-y-2 mb-4 sm:mb-6">
                    <h4 className="text-xs font-bold text-gray-700 dark:text-slate-300 uppercase tracking-wider">
                        {t('flightSearch.stopsTitle')}
                    </h4>
                    <div className="space-y-2">
                        {[
                            { labelKey: 'flightSearch.stopAll', value: 'all' },
                            { labelKey: 'flightSearch.stopNonstop', value: 'nonstop_flights' },
                            { labelKey: 'flightSearch.stopMaxOne', value: 'maximum_one_stop' },
                        ].map((stop) => (
                            <label key={stop.value} className="flex items-center gap-2.5 cursor-pointer group py-0.5">
                                <input
                                    type="radio"
                                    name={`${idPrefix}-stops`}
                                    checked={stops === stop.value || (!stops && stop.value === 'all')}
                                    onChange={() => onChangeStops(stop.value)}
                                    className="w-4 h-4 text-brand-primary border-gray-300 focus:ring-brand-primary"
                                />
                                <span className="text-sm text-gray-600 dark:text-slate-300 group-hover:text-gray-900 dark:group-hover:text-slate-100 transition-colors">
                                    {t(stop.labelKey)}
                                </span>
                            </label>
                        ))}
                    </div>
                </div>

                {/* Cabin Class Filter */}
                <div className="space-y-3">
                    <h4 className="text-xs font-bold text-gray-700 dark:text-slate-300 uppercase tracking-wider">
                        {t('flightSearch.cabinTitle')}
                    </h4>
                    <div className="space-y-2">
                        {['ECONOMY', 'PREMIUM_ECONOMY', 'BUSINESS', 'FIRST'].map((cls) => (
                            <label key={cls} className="flex items-center gap-2.5 cursor-pointer group py-0.5">
                                <input
                                    type="radio"
                                    name={`${idPrefix}-cabin`}
                                    checked={cabinClass === cls}
                                    onChange={() => onChangeCabin(cls)}
                                    className="w-4 h-4 text-brand-primary border-gray-300 focus:ring-brand-primary"
                                />
                                <span className="text-sm text-gray-600 dark:text-slate-300 group-hover:text-gray-900 dark:group-hover:text-slate-100 transition-colors capitalize">
                                    {cabinLabel(cls)}
                                </span>
                            </label>
                        ))}
                    </div>
                </div>
            </Card>

            {/* Airlines Filter — lives inside the same sticky desktop wrapper so both stick together */}
            {airlines.length > 0 && (
                <Card className="listing-panel p-3 sm:p-4 lg:p-5">
                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <h4 className="text-xs font-bold text-gray-700 dark:text-slate-300 uppercase tracking-wider">
                                {t('flightSearch.airlinesTitle')}
                            </h4>
                            {selectedAirline && (
                                <button
                                    type="button"
                                    onClick={() => onChangeAirline(undefined)}
                                    className="text-xs font-medium text-brand-primary hover:underline"
                                >
                                    {t('flightSearch.clear')}
                                </button>
                            )}
                        </div>
                        <div className="space-y-2 max-h-64 overflow-y-auto custom-scrollbar pr-1">
                            {airlines.map((airline) => {
                                const minAmt = airline.minPrice?.amount ?? airline.minPrice?.units;
                                const minCur = airline.minPrice?.currencyCode || currency;
                                return (
                                    <label key={airline.name} className="flex items-center gap-2.5 cursor-pointer group py-0.5">
                                        <input
                                            type="radio"
                                            name={`${idPrefix}-airlines`}
                                            checked={selectedAirline === airline.name}
                                            onChange={() =>
                                                onChangeAirline(
                                                    airline.name === selectedAirline ? undefined : airline.name,
                                                )
                                            }
                                            className="w-4 h-4 shrink-0 text-brand-primary border-gray-300 focus:ring-brand-primary"
                                        />
                                        <span className="text-sm text-gray-600 dark:text-slate-300 group-hover:text-gray-900 dark:group-hover:text-slate-100 transition-colors flex-1 truncate">
                                            {airline.name}
                                        </span>
                                        {typeof minAmt === 'number' && minAmt > 0 && (
                                            <span className="text-xs text-gray-500 dark:text-slate-400 font-medium tabular-nums shrink-0">
                                                {formatCurrency(minAmt, minCur)}
                                            </span>
                                        )}
                                    </label>
                                );
                            })}
                        </div>
                    </div>
                </Card>
            )}
        </div>
    );
}
