"use client";

import React from 'react';
import {
    Plane,
    Clock,
    ArrowRight,
    Luggage,
    Backpack,
    Briefcase,
    CheckCircle2,
    ExternalLink,
    Receipt,
} from 'lucide-react';
import { format } from 'date-fns';
import { useTranslations } from '@/components/providers/locale-provider';
import { formatCurrency } from '@/lib/currency';
import {
    formatFlightDurationSeconds,
    sliceIsoWallClockTime,
    type RapidApiBaggagePolicy,
    type RapidApiFlightLeg,
    type RapidApiFlightOfferDetail,
    type RapidApiFlightSegment,
    type RapidApiLuggageRule,
} from '@/lib/flights/booking-com-v1';
import { extractFlightFareSummary } from '@/lib/flights/offer-details';

interface FlightDetailsProps {
    detail: RapidApiFlightOfferDetail & {
        fareSummary?: ReturnType<typeof extractFlightFareSummary>;
        baggageSegments?: RapidApiLuggageRule[][];
        baggagePolicies?: RapidApiBaggagePolicy[];
    };
}

function formatLuggageRule(rule: RapidApiLuggageRule): string {
    const qty = rule.piecePerPax ?? rule.maxPiece ?? 1;
    const type = (rule.luggageType || '').toUpperCase();
    const weight =
        rule.maxWeightPerPiece && rule.massUnit
            ? ` (${rule.maxWeightPerPiece} ${rule.massUnit})`
            : '';
    const s = rule.sizeRestrictions;
    const dims =
        s?.maxLength && s?.maxWidth && s?.maxHeight
            ? ` · ${s.maxLength}×${s.maxWidth}×${s.maxHeight} ${s.sizeUnit || 'CM'}`
            : '';

    if (type === 'CHECKED_IN') {
        return `${qty} checked bag${qty > 1 ? 's' : ''}${weight}`;
    }
    if (type === 'HAND') {
        return `${qty} cabin bag${qty > 1 ? 's' : ''}${weight}${dims}`;
    }
    if (type === 'PERSONAL_ITEM') {
        return `${qty} personal item${qty > 1 ? 's' : ''}`;
    }
    return `${qty} ${type.toLowerCase().replace(/_/g, ' ')}${weight}`;
}

export function FlightDetails({ detail }: FlightDetailsProps) {
    const { t } = useTranslations();
    if (!detail) return null;

    const segments: RapidApiFlightSegment[] = detail.segments || [];
    const brandedFare = detail.brandedFareInfo;
    const fare = detail.fareSummary || extractFlightFareSummary(detail);
    const baggageSegments =
        detail.baggageSegments || detail.includedProducts?.segments || [];
    const baggagePolicies: RapidApiBaggagePolicy[] = detail.baggagePolicies || [];

    const formatTime = (dateStr?: string) => sliceIsoWallClockTime(dateStr);

    const formatDate = (dateStr?: string) => {
        if (!dateStr) return '';
        try {
            const isoDay = dateStr.split('T')[0];
            if (isoDay && /^\d{4}-\d{2}-\d{2}$/.test(isoDay)) {
                const [y, m, d] = isoDay.split('-').map(Number);
                return format(new Date(y, m - 1, d), 'EEE, d MMM yyyy');
            }
            return format(new Date(dateStr), 'EEE, d MMM yyyy');
        } catch {
            return dateStr.split('T')[0] || '';
        }
    };

    // Booking.com v1 `totalTime` is reported in seconds (e.g. 28200 = 7h 50m).
    const getDuration = (seconds?: number) => formatFlightDurationSeconds(seconds) || '—';

    const getLayover = (leg1: RapidApiFlightLeg, leg2: RapidApiFlightLeg) => {
        const arrivalStr = leg1?.arrivalTimeTz || leg1?.arrivalTime;
        const departureStr = leg2?.departureTimeTz || leg2?.departureTime;
        if (!arrivalStr || !departureStr) return '—';
        const arrival = new Date(arrivalStr).getTime();
        const departure = new Date(departureStr).getTime();
        const diffSeconds = Math.floor((departure - arrival) / 1000);
        return getDuration(diffSeconds);
    };

    return (
        <div className="space-y-8">
            <div className="space-y-6">
                {segments.map((segment, segIdx) => {
                    const segBaggage: RapidApiLuggageRule[] =
                        baggageSegments[segIdx] ||
                        (detail.includedProducts?.areAllSegmentsIdentical
                            ? baggageSegments[0]
                            : undefined) ||
                        [];
                    const depCity =
                        segment.departureAirport?.cityName ||
                        segment.departureAirport?.city ||
                        segment.departureAirport?.code ||
                        '';
                    const arrCity =
                        segment.arrivalAirport?.cityName ||
                        segment.arrivalAirport?.city ||
                        segment.arrivalAirport?.code ||
                        '';

                    return (
                        <div key={segIdx} className="relative">
                            <div className="flex items-center gap-3 mb-4 sticky top-0 bg-white dark:bg-slate-900 z-10 py-2 border-b border-gray-100 dark:border-slate-700">
                                <div className="w-8 h-8 rounded-full bg-brand-primary/10 dark:bg-brand-primary/20 flex items-center justify-center">
                                    <span className="text-brand-primary font-bold text-xs">{segIdx + 1}</span>
                                </div>
                                <div>
                                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2 flex-wrap">
                                        <span>
                                            {depCity}
                                            {segment.departureAirport?.code
                                                ? ` (${segment.departureAirport.code})`
                                                : ''}
                                        </span>
                                        <ArrowRight className="w-4 h-4 text-gray-400 dark:text-slate-500" />
                                        <span>
                                            {arrCity}
                                            {segment.arrivalAirport?.code
                                                ? ` (${segment.arrivalAirport.code})`
                                                : ''}
                                        </span>
                                    </h3>
                                    <div className="text-xs text-gray-500 dark:text-slate-400">
                                        {formatDate(segment.departureTime)} • {getDuration(segment.totalTime)}
                                    </div>
                                </div>
                            </div>

                            <div className="pl-2 sm:pl-4 space-y-6">
                                {(segment.legs || []).map((leg, legIdx, allLegs) => {
                                    const airline = leg.carriersData?.[0];
                                    const isLastLeg = legIdx === allLegs.length - 1;
                                    const aircraftModel = leg.planeType || leg.flightInfo?.planeType;

                                    return (
                                        <div key={legIdx}>
                                            <div className="bg-gray-50 dark:bg-slate-800/60 rounded-2xl border border-gray-100 dark:border-slate-700 overflow-hidden relative">
                                                <div className="h-1.5 w-full bg-brand-primary/10" />

                                                <div className="p-5">
                                                    <div className="flex items-center justify-between mb-6">
                                                        <div className="flex items-center gap-3">
                                                            <div className="w-10 h-10 bg-white dark:bg-slate-900 rounded-lg p-1 border border-gray-100 dark:border-slate-600 shadow-sm flex items-center justify-center">
                                                                {airline?.logo ? (
                                                                    <img src={airline.logo} alt={airline.name || 'Airline'} className="max-w-full max-h-full object-contain" />
                                                                ) : (
                                                                    <Plane className="w-5 h-5 text-gray-400 dark:text-slate-500" />
                                                                )}
                                                            </div>
                                                            <div>
                                                                <div className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                                                                    {airline?.name || leg.carriers?.[0] || 'Airline'}
                                                                </div>
                                                                <div className="text-xs text-gray-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                                                                    <span>
                                                                        {t('flightSearch.detail.flightLabel', {
                                                                            number: `${airline?.code || ''} ${leg.flightInfo?.flightNumber ?? '—'}`.trim(),
                                                                        })}
                                                                    </span>
                                                                    <span className="w-1 h-1 bg-gray-300 dark:bg-slate-600 rounded-full" />
                                                                    <span>
                                                                        {aircraftModel
                                                                            ? t('flightSearch.detail.airbus', { type: aircraftModel })
                                                                            : t('flightSearch.detail.aircraft')}
                                                                    </span>
                                                                    <span className="w-1 h-1 bg-gray-300 rounded-full" />
                                                                    <span className="text-brand-primary font-medium">{leg.cabinClass}</span>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="flex items-start justify-between gap-4">
                                                        <div className="flex-1">
                                                            <div className="text-2xl font-black text-slate-900 dark:text-slate-100 leading-none mb-1">
                                                                {formatTime(leg.departureTime)}
                                                            </div>
                                                            <div className="text-sm font-bold text-gray-700 dark:text-slate-300 mb-0.5 flex items-center gap-1.5 flex-wrap">
                                                                <span>{leg.departureAirport?.code}</span>
                                                                {leg.departureTerminal && (
                                                                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-gray-200/70 dark:bg-slate-700 text-gray-700 dark:text-slate-200">
                                                                        T{leg.departureTerminal}
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <div className="text-xs text-gray-500 dark:text-slate-400 leading-snug">
                                                                {leg.departureAirport?.name}
                                                            </div>
                                                        </div>

                                                        <div className="flex flex-col items-center justify-center px-4 pt-1 w-24">
                                                            <div className="text-[10px] font-bold text-gray-400 dark:text-slate-500 uppercase tracking-widest mb-1">
                                                                {getDuration(leg.totalTime)}
                                                            </div>
                                                            <div className="w-full h-[2px] bg-gray-200 dark:bg-slate-600 relative">
                                                                <div className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-2 h-2 rounded-full border-2 border-gray-200 dark:border-slate-600 bg-white dark:bg-slate-900" />
                                                                <div className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-gray-300 dark:bg-slate-500" />
                                                                <Plane className="w-4 h-4 text-brand-primary absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rotate-90 bg-gray-50 dark:bg-slate-800" />
                                                            </div>
                                                        </div>

                                                        <div className="flex-1 text-right">
                                                            <div className="text-2xl font-black text-slate-900 dark:text-slate-100 leading-none mb-1">
                                                                {formatTime(leg.arrivalTime)}
                                                            </div>
                                                            <div className="text-sm font-bold text-gray-700 dark:text-slate-300 mb-0.5 flex items-center justify-end gap-1.5 flex-wrap">
                                                                {leg.arrivalTerminal && (
                                                                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-gray-200/70 dark:bg-slate-700 text-gray-700 dark:text-slate-200">
                                                                        T{leg.arrivalTerminal}
                                                                    </span>
                                                                )}
                                                                <span>{leg.arrivalAirport?.code}</span>
                                                            </div>
                                                            <div className="text-xs text-gray-500 dark:text-slate-400 leading-snug">
                                                                {leg.arrivalAirport?.name}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>

                                            {!isLastLeg && allLegs[legIdx + 1] && (
                                                <div className="flex items-center gap-3 py-5 px-4">
                                                    <div className="flex-1 text-center py-2 bg-yellow-50 dark:bg-yellow-950/35 border border-yellow-100 dark:border-yellow-900/50 rounded-xl text-yellow-700 dark:text-yellow-200 text-xs font-bold flex items-center justify-center gap-2">
                                                        <Clock className="w-3.5 h-3.5" />
                                                        {t('flightSearch.detail.layover', {
                                                            duration: getLayover(leg, allLegs[legIdx + 1]),
                                                            city:
                                                                leg.arrivalAirport?.cityName ||
                                                                leg.arrivalAirport?.city ||
                                                                leg.arrivalAirport?.code ||
                                                                '',
                                                        })}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}

                                {segBaggage.length > 0 && (
                                    <div className="rounded-xl border border-slate-200/80 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3.5">
                                        <div className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider mb-2">
                                            {t('flightSearch.detail.baggageAllowance')}
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                            {segBaggage.map((rule, rIdx) => {
                                                const type = (rule.luggageType || '').toUpperCase();
                                                return (
                                                    <span
                                                        key={rIdx}
                                                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200"
                                                    >
                                                        {type === 'CHECKED_IN' ? (
                                                            <Luggage className="w-3.5 h-3.5 text-brand-primary" />
                                                        ) : type === 'PERSONAL_ITEM' ? (
                                                            <Briefcase className="w-3.5 h-3.5 text-brand-primary" />
                                                        ) : (
                                                            <Backpack className="w-3.5 h-3.5 text-brand-primary" />
                                                        )}
                                                        <span>{formatLuggageRule(rule)}</span>
                                                    </span>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>

            {brandedFare && brandedFare.features && brandedFare.features.length > 0 && (
                <div className="bg-white dark:bg-slate-800/60 rounded-2xl border border-gray-100 dark:border-slate-700 shadow-sm p-6">
                    <h4 className="font-bold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
                        <span className="w-1 h-5 bg-brand-primary rounded-full"></span>
                        {t('flightSearch.detail.includedInFare', { fare: brandedFare.fareName || 'Fare' })}
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {brandedFare.features.map((feature, idx) => (
                            <div
                                key={idx}
                                className={`flex items-start gap-3 p-3 rounded-xl border ${
                                    feature.availability === 'INCLUDED'
                                        ? 'bg-green-50/50 dark:bg-green-950/25 border-green-100 dark:border-green-900/40'
                                        : 'bg-gray-50 dark:bg-slate-900/50 border-gray-100 dark:border-slate-600 opacity-60'
                                }`}
                            >
                                <div
                                    className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
                                        feature.availability === 'INCLUDED'
                                            ? 'bg-green-100 dark:bg-green-900/40 text-green-600 dark:text-green-400'
                                            : 'bg-gray-200 dark:bg-slate-700 text-gray-500 dark:text-slate-400'
                                    }`}
                                >
                                    {feature.category === 'BAGGAGE' ? (
                                        feature.code === 'BK03' ? (
                                            <Backpack className="w-4 h-4" />
                                        ) : (
                                            <Luggage className="w-4 h-4" />
                                        )
                                    ) : feature.category === 'SEATS' ? (
                                        <Plane className="w-4 h-4" />
                                    ) : (
                                        <CheckCircle2 className="w-4 h-4" />
                                    )}
                                </div>
                                <div>
                                    <div
                                        className={`text-sm font-bold ${
                                            feature.availability === 'INCLUDED'
                                                ? 'text-slate-900 dark:text-slate-100'
                                                : 'text-gray-500 dark:text-slate-400'
                                        }`}
                                    >
                                        {feature.label}
                                    </div>
                                    <div className="text-[10px] text-gray-500 dark:text-slate-400 font-medium uppercase tracking-wide mt-0.5">
                                        {feature.availability === 'INCLUDED'
                                            ? t('flightSearch.detail.included')
                                            : t('flightSearch.detail.notIncluded')}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {fare.total > 0 && (
                <div className="bg-slate-50/80 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-3">
                    <h4 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2 text-sm">
                        <Receipt className="w-4 h-4 text-brand-primary" />
                        <span>{t('flightSearch.detail.priceBreakdownTitle')}</span>
                    </h4>
                    <div className="space-y-1.5 text-sm">
                        {fare.baseFare > 0 && (
                            <div className="flex justify-between text-slate-600 dark:text-slate-300">
                                <span>{t('flightSearch.detail.baseFare')}</span>
                                <span className="font-medium tabular-nums">
                                    {formatCurrency(fare.baseFare, fare.currencyCode)}
                                </span>
                            </div>
                        )}
                        {fare.tax > 0 && (
                            <div className="flex justify-between text-slate-600 dark:text-slate-300">
                                <span>{t('flightSearch.detail.taxesAndFees')}</span>
                                <span className="font-medium tabular-nums">
                                    {formatCurrency(fare.tax + fare.fee, fare.currencyCode)}
                                </span>
                            </div>
                        )}
                        {fare.discount > 0 && (
                            <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                                <span>{t('flightSearch.detail.discount')}</span>
                                <span className="font-medium tabular-nums">
                                    -{formatCurrency(fare.discount, fare.currencyCode)}
                                </span>
                            </div>
                        )}
                        <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-slate-100">
                            <span>{t('flightSearch.detail.totalPrice')}</span>
                            <span className="text-brand-primary text-base tabular-nums">
                                {formatCurrency(fare.total, fare.currencyCode)}
                            </span>
                        </div>
                    </div>
                </div>
            )}

            {baggagePolicies.length > 0 && (
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                    {baggagePolicies.map((policy, idx) =>
                        policy.url ? (
                            <a
                                key={`${policy.code || idx}`}
                                href={policy.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-brand-primary hover:underline font-medium"
                            >
                                <span>
                                    {t('flightSearch.detail.baggagePolicyLink', {
                                        airline: policy.name || policy.code || 'Airline',
                                    })}
                                </span>
                                <ExternalLink className="w-3 h-3" />
                            </a>
                        ) : null,
                    )}
                </div>
            )}
        </div>
    );
}
