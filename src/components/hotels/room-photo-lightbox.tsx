"use client";

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

export interface RoomPhotoLightboxProps {
    isOpen: boolean;
    onClose: () => void;
    roomName: string;
    subtitle?: string;
    images: string[];
    initialIndex?: number;
    placeholderImage: string;
    priceLabel?: string;
    onReserve?: () => void;
}

/** Lightbox modal scoped to an individual room type's photos, with optional direct Reserve CTA. */
export const RoomPhotoLightbox: React.FC<RoomPhotoLightboxProps> = ({
    isOpen,
    onClose,
    roomName,
    subtitle,
    images,
    initialIndex = 0,
    placeholderImage,
    priceLabel,
    onReserve,
}) => {
    if (!isOpen) return null;

    const safeImages = images.length > 0 ? images : [placeholderImage];
    return (
        <RoomPhotoLightboxInner
            key={`${roomName}-${initialIndex}-${safeImages.length}`}
            onClose={onClose}
            roomName={roomName}
            subtitle={subtitle}
            safeImages={safeImages}
            initialIndex={initialIndex}
            placeholderImage={placeholderImage}
            priceLabel={priceLabel}
            onReserve={onReserve}
        />
    );
};

interface RoomPhotoLightboxInnerProps {
    onClose: () => void;
    roomName: string;
    subtitle?: string;
    safeImages: string[];
    initialIndex: number;
    placeholderImage: string;
    priceLabel?: string;
    onReserve?: () => void;
}

const RoomPhotoLightboxInner: React.FC<RoomPhotoLightboxInnerProps> = ({
    onClose,
    roomName,
    subtitle,
    safeImages,
    initialIndex,
    placeholderImage,
    priceLabel,
    onReserve,
}) => {
    const [index, setIndex] = useState(() =>
        Math.min(Math.max(0, initialIndex), safeImages.length - 1),
    );
    const touchStartX = useRef<number | null>(null);

    const prev = useCallback(() => {
        setIndex((c) => (c - 1 + safeImages.length) % safeImages.length);
    }, [safeImages.length]);

    const next = useCallback(() => {
        setIndex((c) => (c + 1) % safeImages.length);
    }, [safeImages.length]);

    useEffect(() => {
        const originalOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
            else if (e.key === 'ArrowLeft') prev();
            else if (e.key === 'ArrowRight') next();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => {
            document.body.style.overflow = originalOverflow;
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [onClose, prev, next]);

    const total = safeImages.length;
    const activeIndex = index >= total ? 0 : index;

    return (
        <div
            className="fixed inset-0 z-[10050] bg-black/92 backdrop-blur-sm text-white flex flex-col select-none animate-backdrop-in"
            role="dialog"
            aria-modal="true"
            aria-label={`${roomName} photos`}
            onClick={onClose}
        >
            {/* Header bar */}
            <div
                className="flex items-center justify-between gap-3 px-3.5 sm:px-6 py-3 bg-gradient-to-b from-black/80 to-transparent shrink-0"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="min-w-0">
                    <div className="flex items-center gap-2">
                        <h3 className="text-sm sm:text-base font-bold text-white truncate capitalize">
                            {roomName}
                        </h3>
                        <span className="shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white/15 text-slate-100 tabular-nums">
                            {activeIndex + 1} / {total}
                        </span>
                    </div>
                    {subtitle ? (
                        <p className="text-[11px] sm:text-xs text-slate-300 truncate mt-0.5">
                            {subtitle}
                        </p>
                    ) : null}
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close room photos"
                    className="h-9 w-9 rounded-full bg-white/15 hover:bg-white/25 text-white grid place-items-center shrink-0 transition"
                >
                    <X className="w-5 h-5" />
                </button>
            </div>

            {/* Image viewport */}
            <div
                className="relative flex-1 min-h-0 flex items-center justify-center px-2 sm:px-10 py-2"
                onClick={(e) => e.stopPropagation()}
                onTouchStart={(e) => {
                    touchStartX.current = e.touches[0]?.clientX ?? null;
                }}
                onTouchEnd={(e) => {
                    if (touchStartX.current == null) return;
                    const dx = (e.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
                    if (Math.abs(dx) > 30) {
                        if (dx < 0) next();
                        else prev();
                    }
                    touchStartX.current = null;
                }}
            >
                {total > 1 ? (
                    <button
                        type="button"
                        onClick={prev}
                        aria-label="Previous room photo"
                        className="absolute left-2.5 sm:left-5 z-20 w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-black/55 hover:bg-black/80 border border-white/20 text-white grid place-items-center shadow-lg active:scale-95 transition"
                    >
                        <ChevronLeft className="w-5 h-5" />
                    </button>
                ) : null}

                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                    src={safeImages[activeIndex]}
                    alt={`${roomName} photo ${activeIndex + 1}`}
                    className="max-h-full max-w-full object-contain rounded-lg"
                    onError={(e) => {
                        if (e.currentTarget.src !== placeholderImage) {
                            e.currentTarget.src = placeholderImage;
                        }
                    }}
                />

                {total > 1 ? (
                    <button
                        type="button"
                        onClick={next}
                        aria-label="Next room photo"
                        className="absolute right-2.5 sm:right-5 z-20 w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-black/55 hover:bg-black/80 border border-white/20 text-white grid place-items-center shadow-lg active:scale-95 transition"
                    >
                        <ChevronRight className="w-5 h-5" />
                    </button>
                ) : null}
            </div>

            {/* Bottom thumbnails & optional Reserve bar */}
            <div
                className="px-3.5 sm:px-6 py-3 bg-gradient-to-t from-black/90 via-black/70 to-transparent shrink-0 space-y-2.5"
                style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
                onClick={(e) => e.stopPropagation()}
            >
                {total > 1 ? (
                    <div className="flex gap-2 justify-start sm:justify-center overflow-x-auto max-w-4xl mx-auto py-0.5 scrollbar-hide">
                        {safeImages.map((img, idx) => (
                            <button
                                key={`${img}-${idx}`}
                                type="button"
                                onClick={() => setIndex(idx)}
                                className={`h-12 w-16 sm:h-14 sm:w-20 shrink-0 rounded-lg overflow-hidden border-2 transition ${
                                    idx === activeIndex
                                        ? 'border-teal-400 ring-1 ring-teal-400 opacity-100'
                                        : 'border-white/25 opacity-60 hover:opacity-100'
                                }`}
                            >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                    src={img}
                                    alt=""
                                    className="w-full h-full object-cover"
                                    onError={(e) => {
                                        if (e.currentTarget.src !== placeholderImage) {
                                            e.currentTarget.src = placeholderImage;
                                        }
                                    }}
                                />
                            </button>
                        ))}
                    </div>
                ) : null}

                {onReserve ? (
                    <div className="flex items-center justify-between gap-3 max-w-4xl mx-auto pt-1 border-t border-white/15">
                        <div className="min-w-0">
                            {priceLabel ? (
                                <p className="text-sm sm:text-base font-extrabold text-white tabular-nums truncate">
                                    {priceLabel}
                                </p>
                            ) : null}
                            <p className="text-[11px] text-slate-300 truncate">Total for selected stay</p>
                        </div>
                        <Button
                            type="button"
                            onClick={() => {
                                onClose();
                                onReserve();
                            }}
                            className="h-9 px-4 bg-brand-primary hover:bg-brand-primary/90 text-white text-xs sm:text-sm font-bold rounded-xl shrink-0"
                        >
                            Reserve room
                        </Button>
                    </div>
                ) : null}
            </div>
        </div>
    );
};
