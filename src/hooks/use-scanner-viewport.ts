'use client';

import { useSyncExternalStore } from 'react';

/**
 * Scanner features are strictly gated by viewport width (mobile + tablet only, < 1280px).
 * Never inspect User-Agent strings so embedded mobile/tablet WebViews work reliably.
 */
export const SCANNER_MAX_VIEWPORT_PX = 1279;

const SCANNER_MEDIA_QUERY = `(max-width: ${SCANNER_MAX_VIEWPORT_PX}px)`;

export function isScannerViewportWidth(width: number): boolean {
  return Number.isFinite(width) && width > 0 && width <= SCANNER_MAX_VIEWPORT_PX;
}

function subscribeViewport(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }
  const mq = window.matchMedia(SCANNER_MEDIA_QUERY);
  const handler = () => onStoreChange();
  mq.addEventListener('change', handler);
  return () => mq.removeEventListener('change', handler);
}

function getViewportSnapshot(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(SCANNER_MEDIA_QUERY).matches;
}

function getServerViewportSnapshot(): boolean {
  return false;
}

/** Returns true strictly when viewport width is <= 1279px (mobile & tablet). */
export function useScannerViewport(): boolean {
  return useSyncExternalStore(
    subscribeViewport,
    getViewportSnapshot,
    getServerViewportSnapshot,
  );
}
