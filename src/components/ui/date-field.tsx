'use client';

import { useState } from 'react';
import { Calendar as CalendarIcon, Clock, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Label } from '@/components/ui/label';
import { Popover } from '@/components/ui/popover';
import { formatAdminDate, formatAdminDateTime } from '@/lib/admin-date-format';
import {
    formatDateLocal,
    formatDateTimeValue,
    parseDateLocal,
    parseDateTimeParts,
} from '@/lib/date-utils';
import { cn } from '@/lib/utils';

type DateFieldProps = {
    id?: string;
    label?: string;
    labelClassName?: string;
    value?: string | null;
    onChange: (isoDate: string) => void;
    /** Minimum selectable date; defaults to today. Pass `null` or `ADMIN_MIN_DATE` to allow past dates. */
    minDate?: Date | null;
    maxDate?: Date | null;
    placeholder?: string;
    clearable?: boolean;
    disabled?: boolean;
    align?: 'left' | 'right' | 'center';
    className?: string;
    triggerClassName?: string;
};

/** App Calendar + Popover — never native `<input type="date">`. */
export function DateField({
    id,
    label,
    labelClassName,
    value,
    onChange,
    minDate,
    maxDate,
    placeholder = 'Select date',
    clearable = false,
    disabled = false,
    align = 'left',
    className,
    triggerClassName,
}: DateFieldProps) {
    const [open, setOpen] = useState(false);
    const normalized = value ? value.trim() : '';

    return (
        <div className={cn(label ? 'space-y-1.5' : undefined, className)}>
            {label ? (
                <Label htmlFor={id} className={labelClassName}>
                    {label}
                </Label>
            ) : null}
            <div className="flex items-center gap-1.5">
                <div className="flex-1 min-w-0">
                    <Popover
                        align={align}
                        isOpen={disabled ? false : open}
                        onOpenChange={(next) => {
                            if (!disabled) setOpen(next);
                        }}
                        trigger={
                            <button
                                id={id}
                                type="button"
                                disabled={disabled}
                                className={cn(
                                    'h-11 w-full inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-left text-sm font-medium text-brand-dark shadow-sm hover:border-brand-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/30 disabled:opacity-50 disabled:cursor-not-allowed',
                                    triggerClassName,
                                )}
                            >
                                <CalendarIcon className="w-4 h-4 text-slate-400 shrink-0" />
                                <span
                                    className={cn(
                                        'truncate',
                                        normalized ? '' : 'text-slate-400 font-normal',
                                    )}
                                >
                                    {normalized
                                        ? formatAdminDate(normalized)
                                        : placeholder}
                                </span>
                            </button>
                        }
                        content={
                            <div className="p-1">
                                <Calendar
                                    selected={
                                        normalized
                                            ? parseDateLocal(normalized)
                                            : undefined
                                    }
                                    minDate={minDate}
                                    maxDate={maxDate}
                                    onSelect={(d) => {
                                        onChange(formatDateLocal(d));
                                        setOpen(false);
                                    }}
                                />
                            </div>
                        }
                    />
                </div>
                {clearable && normalized && !disabled ? (
                    <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="shrink-0 h-10 w-10 rounded-xl"
                        aria-label="Clear date"
                        onClick={() => onChange('')}
                    >
                        <X className="w-4 h-4" />
                    </Button>
                ) : null}
            </div>
        </div>
    );
}

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

type DateTimeFieldProps = {
    id?: string;
    label?: string;
    labelClassName?: string;
    value?: string | null;
    onChange: (dateTimeLocal: string) => void;
    minDate?: Date | null;
    maxDate?: Date | null;
    placeholder?: string;
    disabled?: boolean;
    align?: 'left' | 'right' | 'center';
    className?: string;
    triggerClassName?: string;
};

/** App Calendar + Popover + Hour/Minute controls — never native `<input type="datetime-local">`. */
export function DateTimeField({
    id,
    label,
    labelClassName,
    value,
    onChange,
    minDate,
    maxDate,
    placeholder = 'Select date & time',
    disabled = false,
    align = 'left',
    className,
    triggerClassName,
}: DateTimeFieldProps) {
    const [open, setOpen] = useState(false);
    const parts = parseDateTimeParts(value);
    const activeHour = parts?.hour ?? '09';
    const activeMinute = parts?.minute ?? '00';

    const fallbackDate = () => {
        const base =
            minDate && minDate > new Date() ? minDate : new Date();
        return formatDateLocal(base);
    };

    return (
        <div className={cn(label ? 'space-y-1.5' : undefined, className)}>
            {label ? (
                <Label htmlFor={id} className={labelClassName}>
                    {label}
                </Label>
            ) : null}
            <Popover
                align={align}
                isOpen={disabled ? false : open}
                onOpenChange={(next) => {
                    if (!disabled) setOpen(next);
                }}
                trigger={
                    <button
                        id={id}
                        type="button"
                        disabled={disabled}
                        className={cn(
                            'h-10 w-full inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-left text-sm font-medium text-brand-dark shadow-sm hover:border-brand-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/30 disabled:opacity-50 disabled:cursor-not-allowed',
                            triggerClassName,
                        )}
                    >
                        <CalendarIcon className="w-4 h-4 text-slate-400 shrink-0" />
                        <span
                            className={cn(
                                'truncate',
                                parts ? '' : 'text-slate-400 font-normal',
                            )}
                        >
                            {parts && value
                                ? formatAdminDateTime(value)
                                : placeholder}
                        </span>
                    </button>
                }
                content={
                    <div className="p-1 space-y-2">
                        <Calendar
                            selected={
                                parts?.date ? parseDateLocal(parts.date) : undefined
                            }
                            minDate={minDate}
                            maxDate={maxDate}
                            onSelect={(d) =>
                                onChange(
                                    formatDateTimeValue(
                                        formatDateLocal(d),
                                        activeHour,
                                        activeMinute,
                                    ),
                                )
                            }
                        />
                        <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3 pt-2.5 pb-1">
                            <div className="flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <select
                                    aria-label="Hour"
                                    value={activeHour}
                                    onChange={(e) =>
                                        onChange(
                                            formatDateTimeValue(
                                                parts?.date ?? fallbackDate(),
                                                e.target.value,
                                                activeMinute,
                                            ),
                                        )
                                    }
                                    className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-brand-dark focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
                                >
                                    {HOURS.map((h) => (
                                        <option key={h} value={h}>
                                            {h}
                                        </option>
                                    ))}
                                </select>
                                <span className="text-xs font-bold text-slate-400">
                                    :
                                </span>
                                <select
                                    aria-label="Minute"
                                    value={activeMinute}
                                    onChange={(e) =>
                                        onChange(
                                            formatDateTimeValue(
                                                parts?.date ?? fallbackDate(),
                                                activeHour,
                                                e.target.value,
                                            ),
                                        )
                                    }
                                    className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-brand-dark focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
                                >
                                    {MINUTES.map((m) => (
                                        <option key={m} value={m}>
                                            {m}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <Button
                                type="button"
                                size="sm"
                                className="h-8 rounded-lg px-3 text-xs"
                                onClick={() => setOpen(false)}
                            >
                                Done
                            </Button>
                        </div>
                    </div>
                }
            />
        </div>
    );
}
