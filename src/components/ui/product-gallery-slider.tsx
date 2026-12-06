'use client';

import React, { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

type Props = {
    images: string[];
    alt: string;
    fallbackIcon: React.ReactNode;
    className?: string;
    imgClassName?: string;
    autoAdvanceMs?: number;
};

export function ProductGallerySlider({
    images,
    alt,
    fallbackIcon,
    className,
    imgClassName,
    autoAdvanceMs = 4500,
}: Props) {
    const [index, setIndex] = useState(0);
    const [broken, setBroken] = useState<Record<number, boolean>>({});

    const safeIndex = images.length > 0 ? index % images.length : 0;

    useEffect(() => {
        if (images.length <= 1) return;
        const timer = window.setInterval(() => {
            setIndex((prev) => (prev + 1) % images.length);
        }, autoAdvanceMs);
        return () => window.clearInterval(timer);
    }, [images.length, autoAdvanceMs]);

    const currentSrc = images[safeIndex];
    const isBroken = !currentSrc || broken[safeIndex];

    return (
        <div
            className={cn(
                'relative bg-slate-100 dark:bg-slate-800 overflow-hidden',
                className,
            )}
        >
            {!isBroken ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                    src={currentSrc}
                    alt={alt}
                    onError={() =>
                        setBroken((prev) => ({ ...prev, [safeIndex]: true }))
                    }
                    className={cn(
                        'absolute inset-0 w-full h-full object-cover transition-transform duration-500',
                        imgClassName,
                    )}
                />
            ) : (
                <div className="absolute inset-0 flex items-center justify-center text-slate-400">
                    {fallbackIcon}
                </div>
            )}

            {images.length > 1 ? (
                <div className="absolute bottom-2 inset-x-0 flex items-center justify-center gap-1.5 z-10 pointer-events-auto">
                    {images.slice(0, 6).map((_, i) => (
                        <button
                            key={i}
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                setIndex(i);
                            }}
                            aria-label={`View photo ${i + 1}`}
                            className={cn(
                                'h-1.5 rounded-full transition-all',
                                safeIndex === i
                                    ? 'w-4 bg-white shadow-xs'
                                    : 'w-1.5 bg-white/60 hover:bg-white/90',
                            )}
                        />
                    ))}
                </div>
            ) : null}
        </div>
    );
}
