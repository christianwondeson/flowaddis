'use client';

import React, { useMemo } from 'react';
import { AlertCircle } from 'lucide-react';
import {
    COUNTRY_PHONE_CONFIGS,
    getCountryConfig,
    validatePhoneNumber,
} from '@/lib/phone-validation';
import { normalizeTypedNationalPhone } from '@/lib/guest-details-utils';
import { cn } from '@/lib/utils';

export interface GuestPhoneFieldProps {
    countryCode: string;
    nationalNumber: string;
    onChange: (next: {
        countryCode: string;
        nationalNumber: string;
        e164: string;
    }) => void;
    onBlur?: () => void;
    error?: string | null;
    label?: string;
    helperText?: string;
    inputId?: string;
    selectId?: string;
    inputRef?: React.RefObject<HTMLInputElement | null>;
}

export const GuestPhoneField: React.FC<GuestPhoneFieldProps> = ({
    countryCode,
    nationalNumber,
    onChange,
    onBlur,
    error,
    label = 'Phone number *',
    helperText,
    inputId = 'guest-phone',
    selectId = 'guest-phone-country',
    inputRef,
}) => {
    const config = useMemo(() => getCountryConfig(countryCode), [countryCode]);
    const validation = useMemo(
        () => (nationalNumber.trim() ? validatePhoneNumber(nationalNumber, countryCode) : null),
        [nationalNumber, countryCode],
    );

    const buildE164 = (cc: string, nat: string) => {
        const res = validatePhoneNumber(nat, cc);
        return res.normalizedE164 || '';
    };

    return (
        <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
                <label htmlFor={inputId} className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    {label}
                </label>
                {validation?.isValid && validation.carrier ? (
                    <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-200">
                        {validation.carrier}
                    </span>
                ) : null}
            </div>

            <div className="flex gap-2">
                <select
                    id={selectId}
                    aria-label="Country dial code"
                    value={config.code}
                    onChange={(e) => {
                        const nextCode = e.target.value;
                        onChange({
                            countryCode: nextCode,
                            nationalNumber,
                            e164: buildE164(nextCode, nationalNumber),
                        });
                    }}
                    className="h-11 shrink-0 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-brand-dark shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/30 focus-visible:border-brand-primary max-w-[130px] sm:max-w-[165px]"
                >
                    {COUNTRY_PHONE_CONFIGS.map((c) => (
                        <option key={c.code} value={c.code}>
                            {c.flag} {c.dial} ({c.code})
                        </option>
                    ))}
                </select>

                <input
                    ref={inputRef}
                    id={inputId}
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel-national"
                    value={nationalNumber}
                    onChange={(e) => {
                        const cleaned = normalizeTypedNationalPhone(e.target.value, config.code);
                        onChange({
                            countryCode: config.code,
                            nationalNumber: cleaned,
                            e164: buildE164(config.code, cleaned),
                        });
                    }}
                    onBlur={onBlur}
                    placeholder={config.placeholder}
                    required
                    className={cn(
                        'h-11 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-brand-dark shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/30 focus-visible:border-brand-primary',
                        error && 'border-rose-500 focus-visible:ring-rose-500/20 bg-rose-50/20 text-rose-950',
                    )}
                />
            </div>

            {error ? (
                <p className="flex items-center gap-1 text-xs font-semibold text-rose-600 mt-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{error}</span>
                </p>
            ) : helperText ? (
                <p className="text-[11px] text-slate-400 mt-1">{helperText}</p>
            ) : config.code === 'ET' ? (
                <p className="text-[11px] text-slate-400 mt-1">
                    Ethio telecom: <strong>09…</strong> · Safaricom: <strong>07…</strong> (9 digits without leading 0)
                </p>
            ) : null}
        </div>
    );
};
