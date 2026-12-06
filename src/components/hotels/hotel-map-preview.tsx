"use client";

import React from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { MapPin } from 'lucide-react';
import { PriceMarker, Hotel } from '@/types';
import { buildHotelsMapHref } from '@/lib/hotel-map-url';

const LeafletMap = dynamic(() => import('@/components/map/leaflet-map').then(m => m.LeafletMap), { ssr: false });

interface HotelMapPreviewProps {
  hotels?: Hotel[];
  linkParams?: Record<string, string | number | undefined | null>;
}

export const HotelMapPreview: React.FC<HotelMapPreviewProps> = ({ hotels = [], linkParams = {} }) => {
  const defaultCenter: [number, number] = [9.0108, 38.7613]; // Addis Ababa
  const center = hotels.length > 0 && hotels[0].coordinates
    ? [hotels[0].coordinates.lat, hotels[0].coordinates.lng] as [number, number]
    : defaultCenter;

  const markers: PriceMarker[] = (hotels || [])
    .filter(h => h.coordinates)
    .slice(0, 30)
    .map(h => ({
      id: h.id,
      name: h.name,
      price: h.price,
      lat: h.coordinates!.lat,
      lng: h.coordinates!.lng,
      image: h.image,
    }));

  const href = buildHotelsMapHref(linkParams);

  return (
    <Link
      href={href}
      aria-label="Open hotels on interactive map"
      className="group isolate relative block overflow-hidden rounded-xl h-[108px] bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 hover:border-teal-500/60 transition-colors"
    >
      <div className="relative z-0 h-full w-full pointer-events-none">
        <LeafletMap center={center} markers={markers} height="108px" showZoomControl={false} className="rounded-xl overflow-hidden pointer-events-none" />
      </div>
      <span className="pointer-events-none absolute bottom-2 right-2 z-10 inline-flex items-center gap-1 rounded-full bg-white/95 dark:bg-slate-900/95 px-2.5 py-1 text-[11px] font-bold text-teal-700 dark:text-teal-300 shadow-sm border border-teal-200/80 dark:border-teal-800 group-hover:bg-teal-600 group-hover:text-white group-hover:border-teal-600 transition-colors">
        <MapPin className="w-3 h-3 shrink-0" />
        Map
      </span>
    </Link>
  );
};
