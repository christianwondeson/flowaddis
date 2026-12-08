"use client";

import React from 'react';
import Image from 'next/image';
import { MapPin, Star, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { formatCurrency } from '@/lib/currency';
import { Hotel } from '@/types';
import { HotelInventoryBadge, isBookaddisBookableHotel } from '@/components/hotels/hotel-inventory-badge';
import { optimizeHotelImageUrl } from '@/lib/optimize-image-url';
import { getOverrideFreshness } from '@/lib/hotels/hotel-pricing-normalize';

interface HotelCardProps {
    hotel: Hotel;
    onBook: (hotel: Hotel) => void;
    onHoverStart?: (id: string) => void;
    onHoverEnd?: (id: string) => void;
    variant?: 'horizontal' | 'vertical';
    staySummary?: string;
    /** Highlight card when opened from map deep-link / detail route */
    featured?: boolean;
}

export const HotelCard: React.FC<HotelCardProps> = ({ hotel, onBook, onHoverStart, onHoverEnd, variant = 'horizontal', staySummary, featured }) => {
    const [showFullDescription, setShowFullDescription] = React.useState(false);
    const [imgError, setImgError] = React.useState(false);
    const optimized = optimizeHotelImageUrl(hotel.image, 'card');
    const imgSrc = imgError
        ? 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=800&q=80'
        : optimized || hotel.image;
    const bookable = isBookaddisBookableHotel(hotel);
    const ctaLabel = bookable ? 'Book' : 'See rooms';
    const starCount = Math.min(
        5,
        Math.max(
            0,
            Math.round(hotel.rating > 5 ? hotel.rating / 2 : hotel.rating || 0),
        ),
    );

    React.useEffect(() => {
        setImgError(false);
    }, [hotel.id, hotel.image]);

    if (variant === 'vertical') {
        return (
            <Card
                className="w-full overflow-hidden hover:shadow-lg active:scale-[0.99] transition-all duration-300 border border-gray-100 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer group rounded-2xl"
                onClick={() => onBook(hotel)}
            >
                <div className="relative w-full aspect-[16/10] sm:aspect-[4/3] overflow-hidden">
                    <Image
                        src={imgSrc}
                        alt={hotel.name}
                        fill
                        sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                        className="object-cover transform group-hover:scale-105 transition-transform duration-500"
                        onError={() => setImgError(true)}
                    />
                    <div className="absolute top-2.5 inset-x-2.5 z-10 flex items-center justify-between gap-2 pointer-events-none">
                        <HotelInventoryBadge inventorySource={hotel.inventory_source} priceSource={hotel.priceSource} freshnessStatus={hotel.freshnessStatus} />
                        {hotel.discountPercentage ? (
                            <span className="bg-red-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow-sm ml-auto">
                                -{hotel.discountPercentage}%
                            </span>
                        ) : null}
                    </div>
                </div>
                <div className="p-3 sm:p-4 flex flex-col gap-2">
                    <h3 className="text-sm md:text-base font-bold text-gray-900 dark:text-slate-100 line-clamp-2 group-hover:text-teal-600 transition-colors leading-tight">
                        {hotel.name}
                    </h3>
                    <div className="flex items-center gap-1.5 text-gray-500 dark:text-slate-400 text-xs">
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{hotel.location}</span>
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-1">
                        <div className="flex items-center gap-2">
                            <div className="w-7 h-7 bg-teal-600 text-white rounded-lg flex items-center justify-center font-bold text-xs">
                                {hotel.rating != null ? Number(hotel.rating).toFixed(1) : ' '}
                            </div>
                            <div className="text-xs">
                                <span className="font-semibold text-gray-900 dark:text-slate-100">{hotel.reviewWord || 'Exceptional'}</span>
                                <span className="text-gray-500 dark:text-slate-400 ml-1">· {hotel.reviews} reviews</span>
                            </div>
                        </div>
                        <div className="text-right">
                            <div className="text-[10px] text-gray-500 dark:text-slate-400">From</div>
                            <div className="text-sm font-bold text-gray-900 dark:text-slate-100">
                                {formatCurrency(hotel.nightlyPrice ?? hotel.price, hotel.currency || 'ETB')}<span className="text-xs font-normal text-gray-500 dark:text-slate-400">/night</span>
                            </div>
                        </div>
                    </div>
                    {hotel.badges && hotel.badges.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                            {hotel.badges.slice(0, 2).map((badge, idx) => (
                                <span key={idx} className="px-2 py-0.5 bg-green-50 dark:bg-green-950/40 text-green-700 dark:text-green-300 text-[10px] rounded-md font-medium">
                                    {badge}
                                </span>
                            ))}
                        </div>
                    )}
                </div>
            </Card>
        );
    }

    return (
        <Card
            id={featured ? `map-hotel-${hotel.id}` : undefined}
            className={`overflow-hidden hover:shadow-md transition-all duration-300 border group bg-white dark:bg-slate-900 w-full cursor-pointer ${featured
                ? 'relative border-brand-primary ring-2 ring-brand-primary/40 ring-offset-2 dark:ring-offset-background shadow-lg z-[1]'
                : 'border-gray-200 dark:border-slate-700'
                }`}
            onMouseEnter={() => onHoverStart?.(hotel.id)}
            onMouseLeave={() => onHoverEnd?.(hotel.id)}
            onClick={() => onBook(hotel)}
        >
            {featured && (
                <span className="absolute top-2 left-2 z-20 bg-brand-primary text-white text-[10px] font-extrabold uppercase tracking-wide px-2.5 py-1 rounded-lg shadow-md">
                    Your hotel
                </span>
            )}
            <div className="flex flex-col sm:flex-row h-full">
                {/* Column 1: Image */}
                <div className="w-full sm:w-[220px] md:w-[240px] lg:w-[260px] h-36 sm:h-auto relative overflow-hidden shrink-0">
                    <Image
                        src={imgSrc}
                        alt={hotel.name}
                        fill
                        sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                        className="object-cover transform group-hover:scale-105 transition-transform duration-500"
                        onError={() => setImgError(true)}
                    />
                    <div className="absolute top-2.5 inset-x-2.5 z-10 flex items-center justify-between gap-2 pointer-events-none">
                        <HotelInventoryBadge inventorySource={hotel.inventory_source} priceSource={hotel.priceSource} freshnessStatus={hotel.freshnessStatus} className="sm:hidden" />
                        {hotel.discountPercentage ? (
                            <span className="bg-red-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow-sm ml-auto">
                                -{hotel.discountPercentage}%
                            </span>
                        ) : null}
                    </div>
                </div>

                {/* Column 2: Info (Center) */}
                <div className="flex-1 p-3 sm:p-3.5 flex flex-col min-w-0 sm:border-r border-gray-100 dark:border-slate-700">
                    <div className="flex items-start justify-between gap-2 mb-1">
                        <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap mb-0.5">
                                <h3 className="text-sm md:text-base font-bold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer truncate">
                                    {hotel.name}
                                </h3>
                                <HotelInventoryBadge inventorySource={hotel.inventory_source} priceSource={hotel.priceSource} freshnessStatus={hotel.freshnessStatus} className="hidden sm:inline-flex" />
                                {starCount > 0 ? (
                                    <div className="flex items-center gap-0.5">
                                        {Array.from({ length: starCount }).map((_, i) => (
                                            <Star key={i} className="w-2.5 h-2.5 text-amber-500 fill-amber-500" />
                                        ))}
                                    </div>
                                ) : null}
                            </div>
                            <div className="flex items-center gap-1 text-gray-600 dark:text-slate-400 text-[11px] mb-1">
                                <MapPin className="w-3 h-3 text-gray-400 dark:text-slate-500 shrink-0" />
                                <span className="truncate underline cursor-pointer">{hotel.location}</span>
                                {hotel.distance && <span className="text-gray-400 dark:text-slate-500 whitespace-nowrap">• {hotel.distance}</span>}
                            </div>
                        </div>

                        {/* Mobile compact score pill in top-right (saves empty bottom whitespace) */}
                        <div className="sm:hidden flex items-center gap-1.5 shrink-0">
                            <div className="text-right leading-tight">
                                <div className="text-[10px] font-bold text-slate-700 dark:text-slate-200">{hotel.reviewWord || 'Very good'}</div>
                                <div className="text-[9px] text-slate-500 dark:text-slate-400">{hotel.reviews || 0} reviews</div>
                            </div>
                            <div className="w-7 h-7 bg-brand-dark text-white rounded-t-md rounded-br-md flex items-center justify-center font-bold text-xs">
                                {hotel.rating}
                            </div>
                        </div>
                    </div>

                    <div className="flex-1">
                        {hotel.roomType && (
                            <div className="text-[11px] font-semibold text-gray-900 dark:text-slate-100 mb-1 line-clamp-1">
                                {hotel.roomType}
                            </div>
                        )}

                        {(hotel.paymentPolicy || hotel.cancellationPolicy) && (
                            <div className="space-y-0.5 mb-1.5">
                                {hotel.paymentPolicy && (
                                    <div className="flex items-start gap-1.5 text-[10px] text-gray-700 dark:text-slate-300">
                                        <Check className="w-3 h-3 text-green-600 mt-0.5 shrink-0" />
                                        <span className="line-clamp-1 sm:line-clamp-2">{hotel.paymentPolicy}</span>
                                    </div>
                                )}
                                {hotel.cancellationPolicy && (
                                    <div className="hidden sm:flex items-start gap-1.5 text-[10px] text-gray-700 dark:text-slate-300">
                                        <Check className="w-3 h-3 text-green-600 mt-0.5 shrink-0" />
                                        <span className="line-clamp-2">{hotel.cancellationPolicy}</span>
                                    </div>
                                )}
                            </div>
                        )}

                        {hotel.description && (
                            <div className="hidden sm:block text-[10px] text-gray-700 dark:text-slate-300 leading-normal mb-2">
                                <p className={showFullDescription ? "" : "line-clamp-2"}>
                                    {hotel.description}
                                </p>
                                <button
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setShowFullDescription(!showFullDescription);
                                    }}
                                    className="text-teal-600 font-bold hover:underline mt-0.5"
                                >
                                    {showFullDescription ? "Show less" : "Show more"}
                                </button>
                            </div>
                        )}

                        {/* Promo / Benefit Badges */}
                        {hotel.badges && hotel.badges.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5 mt-1">
                                {hotel.badges.slice(0, 2).map((badge, idx) => (
                                    <span key={idx} className="px-2 py-0.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] rounded-full font-semibold border border-emerald-200/70 dark:border-emerald-900/50">
                                        {badge}
                                    </span>
                                ))}
                            </div>
                        ) : null}
                    </div>

                    {/* Mobile Horizontal Footer: uses full row width + bounded CTA button */}
                    <div className="sm:hidden mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-end justify-between gap-3">
                        <div className="min-w-0">
                            <div className="flex items-baseline gap-1.5 flex-wrap">
                                <span className="text-base font-extrabold text-gray-900 dark:text-slate-100 leading-none tabular-nums">
                                    {formatCurrency(hotel.price, hotel.currency || 'ETB')}
                                </span>
                                {hotel.originalPrice && hotel.originalPrice > hotel.price ? (
                                    <span className="text-[11px] text-red-600 line-through leading-none tabular-nums">
                                        {formatCurrency(hotel.originalPrice, hotel.currency || 'ETB')}
                                    </span>
                                ) : null}
                            </div>
                            <div className="text-[10px] text-gray-500 dark:text-slate-400 mt-1 truncate">
                                {staySummary || '1 night, 2 adults'}
                                {hotel.priceIncludesTaxes
                                    ? ' · incl. taxes'
                                    : hotel.excludedTaxes && hotel.excludedTaxes > 0
                                        ? ` · + ${formatCurrency(hotel.excludedTaxes, hotel.currency || 'ETB')} taxes (Total ${formatCurrency(hotel.price + hotel.excludedTaxes, hotel.currency || 'ETB')})`
                                        : ''}
                            </div>
                            {hotel.priceSource === 'verified_website' && (
                                <div className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5">
                                    Verified official rate
                                    {hotel.lastCheckedAt
                                        ? ` · ${getOverrideFreshness(hotel.lastCheckedAt).label}`
                                        : ''}
                                </div>
                            )}
                        </div>
                        <Button
                            onClick={(e) => { e.stopPropagation(); onBook(hotel); }}
                            className="h-9 px-4 w-auto min-w-[84px] bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold shrink-0 shadow-xs"
                        >
                            {ctaLabel}
                        </Button>
                    </div>
                </div>

                {/* Column 3: Desktop Review & Price (Right) */}
                <div className="hidden sm:flex w-full sm:w-[155px] md:w-[170px] lg:w-[185px] p-3 flex-col justify-between items-end bg-gray-50/30 dark:bg-slate-800/50 shrink-0">
                    <div className="flex items-center gap-2 text-right">
                        <div>
                            <div className="text-[11px] font-bold text-gray-900 dark:text-slate-100 leading-tight">{hotel.reviewWord || 'Exceptional'}</div>
                            <div className="text-[9px] text-gray-500 dark:text-slate-400">{hotel.reviews || 0} reviews</div>
                        </div>
                        <div className="w-6 h-6 bg-brand-dark text-white rounded-t-md rounded-br-md flex items-center justify-center font-bold text-[10px]">
                            {hotel.rating}
                        </div>
                    </div>

                    <div className="text-right w-full mt-2">
                        <div className="text-[9px] text-gray-500 dark:text-slate-400 mb-0.5">Price from</div>
                        <div className="flex flex-col items-end">
                            {hotel.originalPrice && hotel.originalPrice > hotel.price && (
                                <span className="text-[10px] text-red-600 line-through leading-none mb-0.5">
                                    {formatCurrency(hotel.originalPrice, hotel.currency || 'ETB')}
                                </span>
                            )}
                            <div className="text-base font-bold text-gray-900 dark:text-slate-100 leading-none">
                                {formatCurrency(hotel.price, hotel.currency || 'ETB')}
                            </div>
                            <div className="text-[9px] text-gray-500 dark:text-slate-400 mt-1">
                                {staySummary || '1 night, 2 adults'}
                            </div>
                            {hotel.priceSource === 'verified_website' && (
                                <div className="text-[9px] font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5">
                                    Verified official rate
                                    {hotel.lastCheckedAt
                                        ? ` · ${getOverrideFreshness(hotel.lastCheckedAt).label}`
                                        : ''}
                                </div>
                            )}
                            {hotel.priceIncludesTaxes ? (
                                <div className="text-[8px] text-gray-500 dark:text-slate-400 mt-0.5">Includes taxes and fees</div>
                            ) : hotel.excludedTaxes && hotel.excludedTaxes > 0 ? (
                                <div className="text-[8px] text-amber-700 dark:text-amber-300 mt-0.5">
                                    + {formatCurrency(hotel.excludedTaxes, hotel.currency || 'ETB')} taxes · Est. total{' '}
                                    {formatCurrency(hotel.price + hotel.excludedTaxes, hotel.currency || 'ETB')}
                                </div>
                            ) : null}
                        </div>
                        <Button
                            onClick={(e) => { e.stopPropagation(); onBook(hotel); }}
                            className="w-full mt-2 h-8.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition-all"
                        >
                            {ctaLabel}
                        </Button>
                    </div>
                </div>
            </div>
        </Card>
    );
};
