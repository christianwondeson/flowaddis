"use client";

import React from 'react';
import { Minus, Plus, Users } from 'lucide-react';
import { Popover } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';

interface GuestSelectorProps {
    adults: number;
    children: number;
    rooms: number;
    onChange: (adults: number, children: number, rooms: number) => void;
    /** When true, renders only the counter content (no Popover/trigger) for use inside a custom popover */
    contentOnly?: boolean;
    /** Matches standard 40px–44px form field heights in compact search editors */
    compact?: boolean;
    /** Optional field label above the trigger */
    label?: string;
}

import { Counter } from '@/components/shared/counter';

export const GuestSelector: React.FC<GuestSelectorProps> = ({
    adults,
    children,
    rooms,
    onChange,
    contentOnly,
    compact = false,
    label,
}) => {
    const update = (type: 'adults' | 'children' | 'rooms', value: number) => {
        if (type === 'adults') onChange(value, children, rooms);
        if (type === 'children') onChange(adults, value, rooms);
        if (type === 'rooms') onChange(adults, children, value);
    };

    const content = (
        <div className="space-y-1 w-64 p-1">
            <Counter
                label="Adults"
                subLabel="Ages 18+"
                value={adults}
                min={1}
                onChange={(v) => update('adults', v)}
            />
            <Counter
                label="Children"
                subLabel="Ages 0-17"
                value={children}
                min={0}
                onChange={(v) => update('children', v)}
            />
            <Counter
                label="Rooms"
                value={rooms}
                min={1}
                onChange={(v) => update('rooms', v)}
            />
        </div>
    );

    if (contentOnly) return content;

    return (
        <Popover
            trigger={
                <div className="w-full cursor-pointer">
                    {label ? (
                        <span className="block text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                            {label}
                        </span>
                    ) : null}
                    <div
                        className={
                            compact
                                ? 'flex items-center gap-2.5 w-full h-10 md:h-11 px-3 bg-gray-50/90 dark:bg-slate-800/90 border border-gray-200 dark:border-slate-600 rounded-xl hover:bg-white dark:hover:bg-slate-800 hover:border-teal-500/60 transition-all group'
                                : 'flex items-center gap-3 w-full px-4 py-3.5 bg-gray-50 dark:bg-slate-800/90 border border-gray-200 dark:border-slate-600 rounded-xl hover:bg-white dark:hover:bg-slate-800 hover:border-brand-primary/50 transition-all group'
                        }
                    >
                        <Users className={`${compact ? 'w-4 h-4 text-teal-600 dark:text-teal-400' : 'w-5 h-5 text-gray-400 dark:text-slate-500 group-hover:text-brand-primary'} shrink-0 transition-colors`} />
                        <span className={`text-gray-900 dark:text-slate-100 truncate ${compact ? 'text-xs sm:text-[13px] font-medium' : 'text-sm font-semibold'}`}>
                            {adults} Adult{adults !== 1 ? 's' : ''}, {children} Child{children !== 1 ? 'ren' : ''}, {rooms} Room{rooms !== 1 ? 's' : ''}
                        </span>
                    </div>
                </div>
            }
            content={content}
        />
    );
};
