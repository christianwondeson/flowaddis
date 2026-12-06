"use client";

import React, { useCallback, useEffect, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';

import { MapContainer, TileLayer, Marker, Popup, ZoomControl, useMap } from 'react-leaflet';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { formatCurrency } from '@/lib/currency';

if (typeof window !== 'undefined') {
  // @ts-expect-error leaflet default icon
  delete L.Icon.Default.prototype._getIconUrl;
  L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon-2x.png',
    iconUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon.png',
    shadowUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-shadow.png',
  });
}

import { PriceMarker } from '@/types';

export interface LeafletMapProps {
  center: [number, number];
  zoom?: number;
  markers?: PriceMarker[];
  className?: string;
  height?: string;
  /** Fit all markers (ignored when routeSelectedId is set  we fly to that hotel instead) */
  fitToMarkers?: boolean;
  scrollWheelZoom?: boolean;
  /** List hover */
  hoveredId?: string;
  /** Deep-linked hotel from detail page — zoom + bounce */
  routeSelectedId?: string | null;
  /** Show interactive Leaflet zoom buttons (hidden on mini preview widgets) */
  showZoomControl?: boolean;
}

/**
 * Re-computes Leaflet viewport dimensions whenever container transitions from `display: none`
 * or resizes, fixing partially rendered/grey tiles when switching tabs on mobile.
 */
const MapResizeHandler: React.FC<{ onBecomeVisible: () => void }> = ({ onBecomeVisible }) => {
  const map = useMap();
  const wasHiddenRef = useRef(true);

  useEffect(() => {
    const container = map.getContainer();
    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        wasHiddenRef.current = true;
        return;
      }
      map.invalidateSize({ animate: false });
      if (wasHiddenRef.current) {
        wasHiddenRef.current = false;
        onBecomeVisible();
      }
    };

    syncSize();
    const rafId = window.requestAnimationFrame(syncSize);
    const timeoutId = window.setTimeout(syncSize, 160);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(syncSize);
      observer.observe(container);
    }
    window.addEventListener('resize', syncSize);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timeoutId);
      observer?.disconnect();
      window.removeEventListener('resize', syncSize);
    };
  }, [map, onBecomeVisible]);

  return null;
};

const ChangeView: React.FC<{ center: [number, number]; zoom: number; enabled: boolean; visibleTick: number }> = ({
  center,
  zoom,
  enabled,
  visibleTick,
}) => {
  const map = useMap();
  useEffect(() => {
    if (!enabled) return;
    const size = map.getSize();
    if (size.x <= 0 || size.y <= 0) return;
    map.setView(center, zoom);
  }, [center, zoom, map, enabled, visibleTick]);
  return null;
};

const FitAllMarkers: React.FC<{ markers: PriceMarker[]; visibleTick: number }> = ({ markers, visibleTick }) => {
  const map = useMap();
  useEffect(() => {
    if (!map || markers.length === 0) return;
    const size = map.getSize();
    if (size.x <= 0 || size.y <= 0) return;
    if (markers.length === 1) {
      const m = markers[0];
      map.setView([m.lat, m.lng], 14, { animate: true });
      return;
    }
    const bounds = L.latLngBounds(markers.map((m) => [m.lat, m.lng] as [number, number]));
    map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15, animate: true });
  }, [map, markers, visibleTick]);
  return null;
};

/** Zoom map to the hotel the user opened from the detail page */
const FlyToRouteSelected: React.FC<{
  markers: PriceMarker[];
  routeSelectedId: string | null | undefined;
  visibleTick: number;
}> = ({ markers, routeSelectedId, visibleTick }) => {
  const map = useMap();
  const flownForIdRef = useRef<string | null>(null);

  useEffect(() => {
    flownForIdRef.current = null;
  }, [routeSelectedId]);

  useEffect(() => {
    if (!routeSelectedId) return;
    const size = map.getSize();
    if (size.x <= 0 || size.y <= 0) return;
    const m = markers.find((x) => x.id === routeSelectedId);
    if (!m) return;
    if (flownForIdRef.current === routeSelectedId) return;
    flownForIdRef.current = routeSelectedId;
    map.flyTo([m.lat, m.lng], 16, { duration: 0.7, easeLinearity: 0.25 });
  }, [map, markers, routeSelectedId, visibleTick]);

  return null;
};

function createPriceIcon(m: PriceMarker): L.DivIcon {
  const hovered = Boolean(m.isHovered);
  const route = Boolean(m.isRouteSelected);
  const stateClasses = [
    'price-marker-wrap',
    route ? 'is-selected' : '',
    hovered ? 'is-hovered' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const zIndex = route ? 2000 : hovered ? 1500 : 1;
  const priceLabel = m.price > 0 ? formatCurrency(Math.round(m.price), 'ETB') : 'View';

  return L.divIcon({
    className: 'price-marker',
    html: `
      <div class="${stateClasses}" style="z-index:${zIndex};">
        <div class="price-marker-tag">${priceLabel}</div>
        <div class="price-marker-arrow"></div>
      </div>
    `,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    popupAnchor: [0, -24],
  });
}

export const LeafletMap: React.FC<LeafletMapProps> = ({
  center,
  zoom = 12,
  markers = [],
  className = '',
  height = '300px',
  fitToMarkers = false,
  scrollWheelZoom = false,
  hoveredId,
  routeSelectedId,
  showZoomControl = true,
}) => {
  const router = useRouter();
  const [visibleTick, setVisibleTick] = useState(0);
  const handleBecomeVisible = useCallback(() => setVisibleTick((v) => v + 1), []);
  const showFitAll = fitToMarkers && markers.length > 0 && !routeSelectedId;
  const useProgrammaticCenter = !routeSelectedId && !showFitAll;

  if (typeof window === 'undefined') return null;

  return (
    <div className={className} style={{ height }}>
      <MapContainer
        center={center}
        zoom={zoom}
        zoomControl={false}
        style={{ height: '100%', width: '100%', zIndex: 10 }}
        scrollWheelZoom={scrollWheelZoom}
      >
        <MapResizeHandler onBecomeVisible={handleBecomeVisible} />
        {showZoomControl ? <ZoomControl position="bottomright" /> : null}
        <ChangeView center={center} zoom={zoom} enabled={useProgrammaticCenter} visibleTick={visibleTick} />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {showFitAll && <FitAllMarkers markers={markers} visibleTick={visibleTick} />}
        {routeSelectedId && (
          <FlyToRouteSelected markers={markers} routeSelectedId={routeSelectedId} visibleTick={visibleTick} />
        )}
        {markers.map((m) => (
          <Marker
            position={[m.lat, m.lng]}
            key={m.id}
            icon={createPriceIcon({
              ...m,
              isHovered: hoveredId === m.id,
              isRouteSelected: routeSelectedId === m.id,
            })}
            zIndexOffset={routeSelectedId === m.id ? 1000 : hoveredId === m.id ? 500 : 0}
          >
            <Popup>
              <div className="flex flex-col gap-2 min-w-[175px] max-w-[225px]">
                <div className="flex items-start gap-2.5">
                  {m.image && <img src={m.image} alt={m.name} className="w-12 h-12 object-cover rounded-md shrink-0" />}
                  <div className="min-w-0">
                    <div className="font-bold text-xs leading-snug line-clamp-2">{m.name}</div>
                    <div className="text-brand-primary font-extrabold text-xs mt-0.5 tabular-nums">
                      {m.price > 0 ? formatCurrency(Math.round(m.price), 'ETB') : 'View rates'}
                    </div>
                  </div>
                </div>
                <Button
                  size="sm"
                  className="w-full rounded-xl text-xs font-bold h-8"
                  onClick={() => router.push(`/hotels/${m.id}`)}
                >
                  View details
                </Button>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
};
