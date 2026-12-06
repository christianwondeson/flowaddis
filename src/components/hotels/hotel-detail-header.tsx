"use client";

import React, { useMemo } from 'react';
import { Star, MapPin, Share2, Heart, ArrowLeft, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import { useTripStore } from '@/store/trip-store';
import { Popover } from '@/components/ui/popover';
import Link from 'next/link';
import { useTranslations } from '@/components/providers/locale-provider';

interface HotelDetailHeaderProps {
    hotel: any;
    activeTab: string;
    onTabChange: (tab: string) => void;
    onBook?: (price?: number, name?: string, id?: string) => void;
    /** Pre-built `/hotels/map?...` URL (destination + dates from list context). */
    detailMapHref: string;
    /** Explicit back target (search list)  prefer over router.back() from reserve. */
    backHref?: string;
}

export const HotelDetailHeader: React.FC<HotelDetailHeaderProps> = ({ hotel, activeTab, onTabChange, onBook, detailMapHref, backHref }) => {
    const { t } = useTranslations();
    const router = useRouter();
    const { addToTrip, currentTrip, removeFromTrip } = useTripStore();
    const [savedHotelId, setSavedHotelId] = React.useState<string | null>(null);
    const [copiedShare, setCopiedShare] = React.useState(false);

    const inTrip = useMemo(() => currentTrip.some((i) => i.type === 'hotel' && (i.details?.id === hotel?.id || i.details?.serviceName === hotel?.name)), [currentTrip, hotel?.id, hotel?.name]);

    const rawStars = Number(hotel?.star_rating);
    const starCount = Number.isFinite(rawStars) && rawStars > 0 ? Math.min(5, Math.max(1, Math.round(rawStars))) : 4;

    const handleShare = async () => {
        if (typeof window === 'undefined') return;
        const shareUrl = window.location.href;
        const shareTitle = hotel?.name || 'BookAddis Hotel';
        try {
            if (navigator.share) {
                await navigator.share({ title: shareTitle, url: shareUrl });
                return;
            }
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(shareUrl);
                setCopiedShare(true);
                window.setTimeout(() => setCopiedShare(false), 2000);
            }
        } catch {
            // User cancelled native share sheet or clipboard unavailable
        }
    };

    const handleBack = () => {
        if (backHref) {
            router.push(backHref);
            return;
        }
        // Avoid bouncing to /reserve when history stack is reserve → detail
        if (typeof window !== 'undefined' && window.history.length > 1) {
            router.back();
            return;
        }
        router.push('/hotels');
    };

    const handleHeartClick = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (inTrip) {
            const tripItem = currentTrip.find(item => item.type === 'hotel' && (item.details?.id === hotel.id || item.details?.serviceName === hotel.name));
            if (tripItem) removeFromTrip(tripItem.id);
            setSavedHotelId(null);
        } else {
            addToTrip({
                type: 'hotel',
                price: hotel.price || 0,
                details: hotel,
            });
            setSavedHotelId(hotel.id || 'current');
            setTimeout(() => setSavedHotelId(null), 3000);
        }
    };

    const tabs = [
        { id: 'overview', label: t('hotelDetail.tabs.overview'), icon: 'home' },
        { id: 'pricing', label: 'Rooms', icon: 'dollar' },
        { id: 'facilities', label: t('hotelDetail.tabs.facilities'), icon: 'grid' },
        { id: 'rules', label: t('hotelDetail.tabs.rules'), icon: 'book' },
        { id: 'reviews', label: t('hotelDetail.tabs.reviews'), icon: 'star' },
    ];

    const getTabIcon = (iconName: string) => {
        switch (iconName) {
            case 'home':
                return <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>;
            case 'dollar':
                return <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>;
            case 'grid':
                return <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" /></svg>;
            case 'book':
                return <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" /></svg>;
            case 'star':
                return <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" /></svg>;
            default:
                return null;
        }
    };

    return (
        <div className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-700">
            <div className="container mx-auto px-3 sm:px-4">
                {/* Unified utility bar: mobile merges Back + Save + Share in one row; desktop keeps compact Back */}
                <div className="flex items-center justify-between gap-2 py-1.5 sm:py-2 border-b border-gray-100 dark:border-slate-800">
                    <button
                        type="button"
                        onClick={handleBack}
                        className="inline-flex items-center gap-1.5 h-8 px-2 -ml-2 rounded-lg text-xs font-bold text-gray-600 dark:text-slate-300 hover:text-brand-primary hover:bg-muted/60 transition-colors"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>{t('hotelDetail.back')}</span>
                    </button>

                    {/* Mobile quick actions (hidden on md+ where full action rail sits beside title) */}
                    <div className="flex md:hidden items-center gap-1">
                        <Popover
                            isOpen={!!savedHotelId}
                            onOpenChange={(open) => !open && setSavedHotelId(null)}
                            trigger={
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={handleHeartClick}
                                    className={`h-8 w-8 rounded-full ${inTrip ? 'text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40' : 'text-brand-primary hover:bg-brand-primary/10'}`}
                                    aria-label={inTrip ? t('hotelDetail.ariaRemoveFromTrip') : t('hotelDetail.ariaAddToTrip')}
                                    title={inTrip ? t('hotelDetail.ariaRemoveFromTrip') : t('hotelDetail.ariaAddToTrip')}
                                >
                                    <Heart className={`w-4 h-4 ${inTrip ? 'fill-current' : ''}`} />
                                </Button>
                            }
                            content={<SavedToTripPopover hotel={hotel} isOpen={!!savedHotelId} onClose={() => setSavedHotelId(null)} />}
                            placement="bottom"
                            align="right"
                        />
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={handleShare}
                            className="h-8 w-8 rounded-full text-brand-primary hover:bg-brand-primary/10"
                            aria-label="Share property"
                            title={copiedShare ? 'Link copied' : 'Share'}
                        >
                            {copiedShare ? <Check className="w-4 h-4 text-emerald-600" /> : <Share2 className="w-4 h-4" />}
                        </Button>
                    </div>
                </div>

                {/* Header Info */}
                <div className="py-2.5 md:py-4">
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-2 md:gap-4">
                        <div className="flex-1 min-w-0">
                            <div className="flex items-center flex-wrap gap-1.5 mb-1">
                                <div className="flex items-center gap-0.5">
                                    {Array.from({ length: starCount }).map((_, i) => (
                                        <Star key={i} className="w-3 h-3 text-yellow-500 fill-yellow-500" />
                                    ))}
                                </div>
                                <span className="bg-green-50 dark:bg-green-950/40 text-green-700 dark:text-green-300 text-[10px] font-bold px-1.5 py-0.5 rounded-sm border border-green-100 dark:border-green-900/50 inline-flex items-center gap-1">
                                    <span className="w-1.5 h-1.5 bg-green-600 rounded-full" />
                                    {t('hotelDetail.freeTaxiBadge')}
                                </span>
                            </div>
                            <h1 className="text-lg sm:text-xl md:text-2xl font-bold text-brand-dark dark:text-foreground mb-0.5 leading-snug">
                                {hotel.name}
                            </h1>
                            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs sm:text-sm text-gray-500 dark:text-slate-400">
                                <span className="inline-flex items-center gap-1">
                                    <MapPin className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                                    <span>{hotel.location}</span>
                                </span>
                                <span className="text-gray-300 dark:text-slate-600">·</span>
                                <button
                                    type="button"
                                    onClick={() => {
                                        router.push(detailMapHref);
                                    }}
                                    className="text-brand-primary font-bold hover:underline"
                                >
                                    {t('hotelDetail.locationShowMap')}
                                </button>
                            </div>
                            {(hotel.rating || hotel.reviews) && (
                                <div className="mt-1.5 flex items-center gap-2">
                                    <div className="w-6 h-6 sm:w-7 sm:h-7 bg-brand-dark text-white rounded-md flex items-center justify-center text-[11px] sm:text-xs font-bold">
                                        {Math.round(hotel.rating || 0)}
                                    </div>
                                    <div className="text-xs sm:text-sm">
                                        <span className="font-bold text-brand-dark dark:text-foreground">{hotel.reviewWord || t('hotelDetail.reviewFallback')}</span>
                                        {hotel.reviews ? (
                                            <span className="text-gray-500 dark:text-slate-400">
                                                {' '}· {hotel.reviews === 1 ? '1 review' : t('hotelDetail.reviewsCount', { count: hotel.reviews })}
                                            </span>
                                        ) : null}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Desktop action rail (mobile relies on compact top actions + sticky bottom Book CTA) */}
                        <div className="hidden md:flex items-center gap-2 shrink-0">
                            <Popover
                                isOpen={!!savedHotelId}
                                onOpenChange={(open) => !open && setSavedHotelId(null)}
                                trigger={
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={handleHeartClick}
                                        className={`h-9 w-9 rounded-full ${inTrip ? 'text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40' : 'text-brand-primary hover:bg-brand-primary/10'}`}
                                        aria-label={inTrip ? t('hotelDetail.ariaRemoveFromTrip') : t('hotelDetail.ariaAddToTrip')}
                                        title={inTrip ? t('hotelDetail.ariaRemoveFromTrip') : t('hotelDetail.ariaAddToTrip')}
                                    >
                                        <Heart className={`w-4 h-4 sm:w-5 sm:h-5 ${inTrip ? 'fill-current' : ''}`} />
                                    </Button>
                                }
                                content={<SavedToTripPopover hotel={hotel} isOpen={!!savedHotelId} onClose={() => setSavedHotelId(null)} />}
                                placement="bottom"
                                align="right"
                            />
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={handleShare}
                                className="h-9 w-9 text-brand-primary hover:bg-brand-primary/10 rounded-full"
                                aria-label="Share property"
                                title={copiedShare ? 'Link copied' : 'Share'}
                            >
                                {copiedShare ? <Check className="w-4 h-4 text-emerald-600" /> : <Share2 className="w-4 h-4 sm:w-5 sm:h-5" />}
                            </Button>
                            <Button
                                onClick={() => onBook?.()}
                                className="bg-brand-primary hover:bg-brand-primary/90 text-white font-bold px-5 h-9 rounded-full shadow-sm transition-all active:scale-95 text-sm"
                            >
                                {t('hotelDetail.bookNow')}
                            </Button>
                        </div>
                    </div>
                </div>

                {/* Desktop-only section jump links; hidden on mobile since page stacks continuously above/below */}
                <div className="hidden md:flex items-center gap-1 border-t border-gray-100 dark:border-slate-800 pt-1">
                    {tabs.map((tab) => {
                        const active = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => onTabChange(tab.id)}
                                className={`
                                    inline-flex items-center gap-1.5 px-3.5 py-2 text-xs lg:text-sm font-semibold
                                    border-b-2 transition-colors whitespace-nowrap
                                    ${active
                                        ? 'border-brand-primary text-brand-primary'
                                        : 'border-transparent text-muted-foreground hover:text-foreground'
                                    }
                                `}
                            >
                                <span className="opacity-85">
                                    {getTabIcon(tab.icon)}
                                </span>
                                <span>{tab.label}</span>
                            </button>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};

function SavedToTripPopover({ hotel, isOpen, onClose }: { hotel: any, isOpen: boolean, onClose: () => void }) {
    const { t } = useTranslations();
    return (
        <div className="p-4 bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-gray-100 dark:border-slate-700 min-w-[240px] animate-in fade-in zoom-in duration-200 relative z-[10010]">
            <div className="flex flex-col gap-4">
                <div>
                    <p className="text-sm text-gray-600 dark:text-slate-300 mb-1 flex items-center gap-1">
                        {t('hotelDetail.savedTo')}
                        <Link href="/trips" className="text-brand-primary font-bold hover:underline">
                            {t('hotelDetail.myNextTrip')}
                        </Link>
                    </p>
                </div>
                <div className="h-px bg-gray-100 dark:bg-slate-700" />
                <label className="flex items-center gap-3 cursor-pointer group">
                    <div className="w-5 h-5 rounded-full border-2 border-brand-primary flex items-center justify-center">
                        <div className="w-2.5 h-2.5 rounded-full bg-brand-primary" />
                    </div>
                    <span className="text-sm font-medium text-gray-900 dark:text-slate-100">{t('hotelDetail.myNextTrip')}</span>
                </label>
            </div>
        </div>
    );
}
