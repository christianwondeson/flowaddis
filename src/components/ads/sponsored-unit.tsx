'use client';

import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import type { AdConfig, AdTone } from '@/lib/types/ads';
import { cn } from '@/lib/utils';

const TONE: Record<
    AdTone,
    { shell: string; chip: string; cta: string }
> = {
    slate: {
        shell: 'from-white to-slate-50 border-slate-200/80',
        chip: 'bg-slate-100 text-slate-500',
        cta: 'text-slate-700',
    },
    teal: {
        shell: 'from-white to-teal-50/50 border-teal-100/90',
        chip: 'bg-teal-50 text-teal-700',
        cta: 'text-teal-700',
    },
    sand: {
        shell: 'from-white to-amber-50/40 border-amber-100/80',
        chip: 'bg-amber-50 text-amber-800',
        cta: 'text-amber-900',
    },
    sky: {
        shell: 'from-white to-sky-50/50 border-sky-100/90',
        chip: 'bg-sky-50 text-sky-700',
        cta: 'text-sky-800',
    },
};

type Props = {
    ad: AdConfig;
    compact?: boolean;
    className?: string;
};

export function SponsoredUnit({ ad, compact, className }: Props) {
    const tone = TONE[ad.tone || 'slate'];
    const inner = (
        <div
            className={cn(
                'group overflow-hidden rounded-2xl border bg-gradient-to-b shadow-sm transition-shadow hover:shadow-md',
                compact && 'flex items-center gap-3 p-2.5 sm:p-3 rounded-xl',
                tone.shell,
                className,
            )}
        >
            {ad.imageUrl ? (
                <div
                    className={cn(
                        'relative overflow-hidden bg-slate-50/80 dark:bg-slate-800/70 shrink-0',
                        compact
                            ? 'w-20 h-14 sm:w-24 sm:h-16 rounded-lg border border-slate-100 dark:border-slate-700/60'
                            : 'aspect-[4/3]',
                    )}
                >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                        src={ad.imageUrl}
                        alt={ad.altText}
                        className={cn(
                            'absolute inset-0 h-full w-full object-contain transition-transform duration-500 group-hover:scale-[1.02]',
                            compact ? 'p-1.5' : 'p-3',
                        )}
                    />
                </div>
            ) : null}
            <div className={cn(compact ? 'flex-1 min-w-0 space-y-0.5' : 'space-y-1.5 p-3.5')}>
                <div className={cn('flex items-center gap-2', compact && 'justify-between')}>
                    <span
                        className={cn(
                            'inline-flex rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] shrink-0',
                            tone.chip,
                        )}
                    >
                        {ad.sponsor || 'Sponsored'}
                    </span>
                    {compact && ad.cta ? (
                        <span
                            className={cn(
                                'inline-flex items-center gap-0.5 text-[11px] font-bold shrink-0',
                                tone.cta,
                            )}
                        >
                            {ad.cta}
                            <ArrowUpRight className="w-3 h-3 opacity-80" />
                        </span>
                    ) : null}
                </div>
                <p
                    className={cn(
                        'font-semibold text-slate-900 dark:text-slate-100 leading-snug',
                        compact ? 'text-xs sm:text-sm truncate' : 'text-[15px]',
                    )}
                >
                    {ad.title || ad.altText}
                </p>
                {ad.subtitle ? (
                    <p
                        className={cn(
                            'text-xs text-slate-500 dark:text-slate-400 leading-relaxed',
                            compact ? 'line-clamp-1 text-[11px]' : 'line-clamp-2',
                        )}
                    >
                        {ad.subtitle}
                    </p>
                ) : null}
                {!compact && ad.cta ? (
                    <p
                        className={cn(
                            'inline-flex items-center gap-1 text-xs font-semibold pt-0.5',
                            tone.cta,
                        )}
                    >
                        {ad.cta}
                        <ArrowUpRight className="w-3.5 h-3.5 opacity-70" />
                    </p>
                ) : null}
            </div>
        </div>
    );

    if (!ad.linkUrl) return inner;

    const external = Boolean(ad.targetBlank);
    if (external || ad.linkUrl.startsWith('http')) {
        return (
            <a
                href={ad.linkUrl}
                target={external ? '_blank' : undefined}
                rel={external ? 'noopener noreferrer' : undefined}
                className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/30 rounded-2xl"
            >
                {inner}
            </a>
        );
    }

    return (
        <Link
            href={ad.linkUrl}
            className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/30 rounded-2xl"
        >
            {inner}
        </Link>
    );
}
