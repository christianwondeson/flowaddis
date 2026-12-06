'use client';

import React from 'react';
import Image from 'next/image';
import { Heart } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useHotels } from '@/hooks/use-hotels';
import { useTripStore } from '@/store/trip-store';
import { Popover } from '@/components/ui/popover';
import { SectionHeading } from '@/components/home/section-heading';
import { formatHotelPrice } from '@/lib/currency';
import { useEtbUsdRate } from '@/hooks/use-etb-usd-rate';
import { publicizeCmsMediaUrl } from '@/lib/cms-media-url';
import { optimizeHotelImageUrl } from '@/lib/optimize-image-url';

export function FeaturedHotels() {
  const router = useRouter();
  const { addToTrip, currentTrip, removeFromTrip } = useTripStore();
  const [savedHotelId, setSavedHotelId] = React.useState<string | null>(null);
  const { etbPerUsd } = useEtbUsdRate();

  const { data, isLoading } = useHotels({
    query: 'Addis Ababa',
    filters: { sortOrder: 'popularity', inventory_source: 'bookaddis_direct' },
    pageSize: 4,
  }, { staleTime: 5 * 60_000 });

  const featuredHotels = data?.hotels.slice(0, 4) || [];

  const defaultParams = new URLSearchParams({
    checkIn: new Date(Date.now() + 86400000).toISOString().split('T')[0],
    checkOut: new Date(Date.now() + 172800000).toISOString().split('T')[0],
    adults: '2',
    rooms: '1',
  });

  const handleBook = (hotelId: string) => {
    router.push(`/hotels/${hotelId}?${defaultParams.toString()}`);
  };

  const handleHeartClick = (e: React.MouseEvent, hotel: { id: string; price?: number }) => {
    e.stopPropagation();
    const isSaved = currentTrip.some((item) => item.details?.id === hotel.id);

    if (isSaved) {
      const tripItem = currentTrip.find((item) => item.details?.id === hotel.id);
      if (tripItem) removeFromTrip(tripItem.id);
      setSavedHotelId(null);
    } else {
      addToTrip({
        type: 'hotel',
        details: hotel,
        price: hotel.price ?? 0,
      });
      setSavedHotelId(hotel.id);
      setTimeout(() => setSavedHotelId(null), 3000);
    }
  };

  if (isLoading) {
    return (
      <section>
        <div className="h-8 w-64 bg-gray-100 animate-pulse rounded mb-8" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5 lg:gap-6">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-[400px] bg-gray-50 animate-pulse rounded-xl" />
          ))}
        </div>
      </section>
    );
  }

  if (featuredHotels.length === 0) {
    return null;
  }

  return (
    <section>
      <SectionHeading
        title="Featured hotels"
        subtitle="Experience world-class hospitality in the heart of Addis Ababa."
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5 lg:gap-6">
        {featuredHotels.map((hotel, index) => {
          const isSaved = currentTrip.some((item) => item.details?.id === hotel.id);
          const isDirectUuid =
            typeof hotel.id === 'string' &&
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
              hotel.id,
            );
          const isDirect =
            (hotel as { inventory_source?: string }).inventory_source ===
              'bookaddis_direct' ||
            (hotel as { inventory_source?: string }).inventory_source ===
              'pms_synced' ||
            isDirectUuid;
          const currency = String(
            (hotel as { currency?: string; default_currency?: string }).currency ||
              (hotel as { default_currency?: string }).default_currency ||
              (isDirect ? 'ETB' : 'USD'),
          ).toUpperCase();
          const priceLabel = formatHotelPrice(
            Number(hotel.price) || 0,
            currency,
            etbPerUsd,
          );
          const imgSrc =
            optimizeHotelImageUrl(
              publicizeCmsMediaUrl(
                typeof hotel.image === 'string' && hotel.image.trim()
                  ? hotel.image
                  : '',
              ),
              'card',
            ) || '/assets/images/addis-view.webp';

          return (
            <div
              key={hotel.id}
              className="group cursor-pointer flex flex-col h-full bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-sm hover:shadow-md transition-all duration-300 overflow-hidden"
              onClick={() => handleBook(hotel.id)}
            >
              <div className="relative h-36 sm:h-auto sm:aspect-[4/3] overflow-hidden bg-slate-100 dark:bg-slate-800">
                <Image
                  src={imgSrc}
                  alt={hotel.name}
                  fill
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                  quality={70}
                  priority={index === 0}
                  loading={index === 0 ? 'eager' : 'lazy'}
                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute top-2.5 right-2.5">
                  <Popover
                    isOpen={savedHotelId === hotel.id}
                    onOpenChange={(open) => !open && setSavedHotelId(null)}
                    trigger={
                      <button
                        type="button"
                        onClick={(e) => handleHeartClick(e, hotel)}
                        aria-label={isSaved ? 'Remove saved hotel' : 'Save hotel'}
                        className={`p-1.5 sm:p-2 backdrop-blur-sm rounded-full transition-all shadow-xs ${
                          isSaved
                            ? 'bg-red-50 text-red-500'
                            : 'bg-white/85 text-gray-600 hover:text-red-500'
                        }`}
                      >
                        <Heart className={`w-4 h-4 sm:w-5 sm:h-5 ${isSaved ? 'fill-current' : ''}`} />
                      </button>
                    }
                    content={
                      <SavedToTripPopover
                        isOpen={savedHotelId === hotel.id}
                      />
                    }
                    placement="bottom"
                    align="right"
                  />
                </div>
              </div>
              <div className="p-3 sm:p-4 flex flex-col flex-1 gap-2">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm sm:text-base font-bold text-brand-dark dark:text-slate-100 line-clamp-1 sm:line-clamp-2 group-hover:text-brand-primary transition-colors">
                    {hotel.name}
                  </h3>
                </div>

                <div className="flex items-center gap-2">
                  <div className="bg-brand-primary text-white text-[11px] sm:text-xs font-bold px-1.5 py-0.5 rounded">
                    {Number(hotel.rating || 0).toFixed(1)}
                  </div>
                  <div className="text-[11px] sm:text-xs truncate">
                    <span className="font-bold text-gray-900 dark:text-slate-100">
                      {hotel.reviewWord || 'Excellent'}
                    </span>
                    {hotel.reviews ? (
                      <span className="text-gray-500 dark:text-slate-400 ml-1">
                        · {hotel.reviews} {Number(hotel.reviews) === 1 ? 'review' : 'reviews'}
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="mt-auto pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-end justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] sm:text-xs text-gray-500 dark:text-slate-400 block">Starting from</span>
                    <span className="text-base sm:text-xl font-extrabold text-brand-primary tabular-nums truncate block">
                      {priceLabel}
                    </span>
                    {currency === 'USD' ? (
                      <span className="text-[10px] text-slate-400 block">
                        Shown in ETB (CBE FX)
                      </span>
                    ) : null}
                  </div>
                  <span className="inline-flex items-center justify-center h-8 px-3 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 text-xs font-bold shrink-0 group-hover:bg-brand-primary group-hover:text-white transition-colors">
                    View stay
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function SavedToTripPopover({ isOpen }: { isOpen: boolean }) {
  if (!isOpen) return null;
  return (
    <div className="p-4 bg-white rounded-xl shadow-2xl border border-gray-100 min-w-[240px] animate-in fade-in zoom-in duration-200 relative z-[10010]">
      <p className="text-sm text-gray-600 mb-1 flex items-center gap-1">
        Saved to:
        <Link href="/trips" className="text-brand-primary font-bold hover:underline">
          My next trip
        </Link>
      </p>
    </div>
  );
}
