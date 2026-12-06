"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import nextDynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { ArrowLeft, List, Loader2, Map as MapIcon, MapPinOff, RefreshCw, SlidersHorizontal, X } from "lucide-react";
import { PriceMarker, Hotel, HotelFilters as HotelFiltersType } from "@/types";
import { queryKeys } from "@/lib/react-query";
const LeafletMap = nextDynamic(() => import("@/components/map/leaflet-map").then((m) => m.LeafletMap), {
    ssr: false,
});
import { HotelList } from "@/components/hotels/hotel-list";
import { HotelFilters } from "@/components/hotels/hotel-filters";
import { useHotelsInfinite } from "@/hooks/use-hotels-infinite";
import { DEFAULT_HOTEL_DESTINATION_QUERY } from "@/lib/hotel-search-location";
import { destinationQueryFromUrlParams, buildHotelsListUrlAfterClosingMap } from "@/lib/hotel-search-url";

const MAP_PAGE_SIZE = 50; // API max per request

function buildHighlightHotelFromParamsKey(key: string): Hotel | null {
    const sp = new URLSearchParams(key);
    const highlightId = sp.get("highlightId");
    const lat = sp.get("lat");
    const lng = sp.get("lng");
    if (!highlightId || !lat || !lng) return null;
    const latN = Number(lat);
    const lngN = Number(lng);
    if (!Number.isFinite(latN) || !Number.isFinite(lngN)) return null;
    return {
        id: String(highlightId),
        name: sp.get("hotelName") || "Selected hotel",
        location: sp.get("query") || "Location",
        rating: 0,
        reviews: 0,
        reviewWord: "",
        price: 0,
        badges: [],
        distance: "",
        image:
            "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=800&q=80",
        coordinates: { lat: latN, lng: lngN },
        amenities: [],
        description: "",
    };
}

function dedupeHotels(hotels: Hotel[]): Hotel[] {
    const map = new Map<string, Hotel>();
    for (const h of hotels) {
        const ex = map.get(h.id);
        if (!ex) {
            map.set(h.id, h);
            continue;
        }
        map.set(h.id, {
            ...ex,
            ...h,
            coordinates: h.coordinates ?? ex.coordinates,
        });
    }
    return Array.from(map.values());
}

export function HotelsMapContent() {
    const router = useRouter();
    const params = useSearchParams();
    const paramsKey = useMemo(() => params.toString(), [params]);
    const routeHighlightId = params.get("highlightId");

    const initialQuery = destinationQueryFromUrlParams(params);
    const initialCheckIn = params.get("checkIn") || "";
    const initialCheckOut = params.get("checkOut") || "";

    const [checkIn, setCheckIn] = useState<string | undefined>(initialCheckIn || undefined);
    const [checkOut, setCheckOut] = useState<string | undefined>(initialCheckOut || undefined);
    const [filters, setFilters] = useState<HotelFiltersType>({
        query: initialQuery,
        destId: params.get("destId") || undefined,
        destType: params.get("destType") || undefined,
        sortOrder: params.get("sortOrder") || "popularity",
        minPrice: params.get("minPrice") ? Number(params.get("minPrice")) : undefined,
        maxPrice: params.get("maxPrice") ? Number(params.get("maxPrice")) : undefined,
        minRating: params.get("minRating") ? Number(params.get("minRating")) : undefined,
        stars: params.get("stars")
            ? params
                  .get("stars")!
                  .split(",")
                  .filter(Boolean)
                  .map((s) => Number(s))
            : [],
        amenities: params.get("amenities") ? params.get("amenities")!.split(",").filter(Boolean) : [],
        hotelName: params.get("hotelName") || "",
    });

    const [hoveredId, setHoveredId] = useState<string | undefined>(undefined);
    const [viewMode, setViewMode] = useState<"list" | "map">("list");
    const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);

    useEffect(() => {
        if (!isMobileFilterOpen) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") setIsMobileFilterOpen(false);
        };
        document.addEventListener("keydown", onKeyDown);
        return () => document.removeEventListener("keydown", onKeyDown);
    }, [isMobileFilterOpen]);

    const activeFilterCount =
        (filters.stars?.length || 0) +
        (filters.minRating ? 1 : 0) +
        (filters.minPrice ? 1 : 0) +
        (filters.maxPrice ? 1 : 0) +
        (filters.hotelName ? 1 : 0);

    // URL is source of truth when query string changes (e.g. another hotel from detail)
    useEffect(() => {
        const q = destinationQueryFromUrlParams(params);
        const ci = params.get("checkIn") || "";
        const co = params.get("checkOut") || "";
        setCheckIn(ci || undefined);
        setCheckOut(co || undefined);
        setFilters({
            query: q,
            destId: params.get("destId") || undefined,
            destType: params.get("destType") || undefined,
            sortOrder: params.get("sortOrder") || "popularity",
            minPrice: params.get("minPrice") ? Number(params.get("minPrice")) : undefined,
            maxPrice: params.get("maxPrice") ? Number(params.get("maxPrice")) : undefined,
            minRating: params.get("minRating") ? Number(params.get("minRating")) : undefined,
            stars: params.get("stars")
                ? params
                      .get("stars")!
                      .split(",")
                      .filter(Boolean)
                      .map((s) => Number(s))
                : [],
            amenities: params.get("amenities") ? params.get("amenities")!.split(",").filter(Boolean) : [],
            hotelName: params.get("hotelName") || "",
        });
    }, [paramsKey, params]);

    const checkInDate = useMemo(() => (checkIn ? new Date(checkIn) : undefined), [checkIn]);
    const checkOutDate = useMemo(() => (checkOut ? new Date(checkOut) : undefined), [checkOut]);

    const mapSearchLat = useMemo(() => {
        const raw = params.get("lat") ?? params.get("latitude");
        if (raw == null || raw === "") return undefined;
        const n = Number(raw);
        return Number.isFinite(n) ? n : undefined;
    }, [paramsKey, params]);

    const mapSearchLng = useMemo(() => {
        const raw = params.get("lng") ?? params.get("longitude");
        if (raw == null || raw === "") return undefined;
        const n = Number(raw);
        return Number.isFinite(n) ? n : undefined;
    }, [paramsKey, params]);

    const queryClient = useQueryClient();
    const { data, isLoading, error, isFetching, isRefetching, fetchNextPage, hasNextPage, isFetchingNextPage } = useHotelsInfinite(
        {
            query: filters.query || DEFAULT_HOTEL_DESTINATION_QUERY,
            checkIn: checkInDate,
            checkOut: checkOutDate,
            filters,
            pageSize: MAP_PAGE_SIZE,
            latitude: mapSearchLat,
            longitude: mapSearchLng,
        },
        { staleTime: 0 },
    );

    // Flatten all pages and merge with highlighted hotel from URL
    const hotels = useMemo(() => {
        const pages = data?.pages ?? [];
        const flat = dedupeHotels(pages.flatMap((p) => p.hotels ?? []));
        const injected = buildHighlightHotelFromParamsKey(paramsKey);
        if (!injected) return flat;
        const i = flat.findIndex((h) => h.id === injected.id);
        if (i >= 0) {
            const cur = flat[i]!;
            flat[i] = { ...cur, coordinates: cur.coordinates ?? injected.coordinates };
            return flat;
        }
        return [injected, ...flat];
    }, [data?.pages, paramsKey]);

    // Sidebar / markers: optional property filter on the client (not on each API page  see search route).
    // Skip name narrowing when `highlightId` is set (detail → map) so slight title mismatches never hide the pin.
    const displayHotels = useMemo(() => {
        let list = hotels;
        const hn = filters.hotelName?.trim();
        if (hn && !routeHighlightId) {
            const l = hn.toLowerCase();
            list = list.filter((h) => h.name.toLowerCase().includes(l));
        }
        if (!routeHighlightId) return list;
        const idx = list.findIndex((h) => h.id === routeHighlightId);
        if (idx <= 0) return list;
        const copy = [...list];
        const [picked] = copy.splice(idx, 1);
        return [picked!, ...copy];
    }, [hotels, routeHighlightId, filters.hotelName]);

    // Scroll list so the routed hotel is visible
    useEffect(() => {
        if (!routeHighlightId || isLoading) return;
        const t = window.setTimeout(() => {
            document.getElementById(`map-hotel-${routeHighlightId}`)?.scrollIntoView({
                behavior: "smooth",
                block: "center",
            });
        }, 450);
        return () => window.clearTimeout(t);
    }, [routeHighlightId, displayHotels.length, isLoading, paramsKey]);

    const handleLoadMore = useCallback(() => {
        if (!isFetchingNextPage && hasNextPage) fetchNextPage();
    }, [isFetchingNextPage, hasNextPage, fetchNextPage]);

    const handleFilterChange = useCallback((f: HotelFiltersType) => {
        setFilters((prev) => {
            const next: HotelFiltersType = {
                ...prev,
                ...f,
                query: f.query ?? prev.query,
                sortOrder: f.sortOrder ?? prev.sortOrder ?? "popularity",
                stars: f.stars ?? prev.stars ?? [],
                amenities: f.amenities ?? prev.amenities ?? [],
                hotelName: f.hotelName ?? prev.hotelName ?? "",
            };
            if (Object.prototype.hasOwnProperty.call(f, "destId")) {
                next.destId = f.destId ? f.destId : undefined;
                next.destType = f.destType ? f.destType : undefined;
            }
            return next;
        });
    }, []);

    const center = useMemo((): [number, number] => {
        const lat = params.get("lat");
        const lng = params.get("lng");
        if (lat && lng) {
            const la = parseFloat(lat);
            const ln = parseFloat(lng);
            if (Number.isFinite(la) && Number.isFinite(ln)) return [la, ln];
        }
        const first = displayHotels.find((h) => h.coordinates);
        if (first?.coordinates) return [first.coordinates.lat, first.coordinates.lng];
        return [9.0108, 38.7613];
    }, [params, displayHotels]);

    const markers: PriceMarker[] = useMemo(() => {
        return displayHotels
            .filter((h) => h.coordinates)
            .map((h) => ({
                id: h.id,
                name: h.name,
                price: h.price,
                lat: h.coordinates!.lat,
                lng: h.coordinates!.lng,
                image: h.image,
                isRouteSelected: routeHighlightId === h.id,
                isHovered: hoveredId === h.id,
            }));
    }, [displayHotels, routeHighlightId, hoveredId]);

    const hotelsWithoutCoords = displayHotels.filter((h) => !h.coordinates).length;
    const listInitialLoading = isLoading && hotels.length === 0;
    const totalCount = data?.pages?.[0]?.totalCount;

    const listFooter = (
        <>
            {isFetchingNextPage && (
                <div className="flex justify-center py-4 text-brand-primary gap-2 items-center text-xs font-semibold">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Loading more hotels…
                </div>
            )}
            {hasNextPage && !isFetchingNextPage && (
                <div className="flex justify-center py-4">
                    <Button
                        variant="outline"
                        onClick={handleLoadMore}
                        className="rounded-xl px-5 h-9 border-brand-primary text-brand-primary hover:bg-brand-primary hover:text-white transition-all duration-200 font-bold text-xs"
                    >
                        Load more results
                    </Button>
                </div>
            )}
            {!hasNextPage && hotels.length > 0 && (
                <p className="text-center text-xs text-gray-400 dark:text-slate-500 py-3">All hotels loaded for this search</p>
            )}
        </>
    );

    const closeMapUrl = buildHotelsListUrlAfterClosingMap(new URLSearchParams(params.toString()));

    return (
        <div className="h-[calc(100dvh-64px)] mt-16 overflow-hidden bg-brand-gray/30 dark:bg-background relative flex flex-col lg:flex-row">
            {/* Compact mobile top bar — never overlaps map zoom controls */}
            <header className="lg:hidden shrink-0 px-3 py-2 bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-700 flex items-center justify-between gap-2 z-20">
                <button
                    type="button"
                    onClick={() => router.push(closeMapUrl)}
                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-border bg-background text-xs font-semibold text-foreground hover:bg-muted shrink-0"
                    title="Back to hotels list"
                >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>List</span>
                </button>

                <div className="min-w-0 flex-1 px-1">
                    <p className="text-xs font-bold text-foreground leading-tight truncate">
                        Hotels on map
                    </p>
                    <p className="text-[10.5px] text-muted-foreground truncate">
                        {markers.length} pinned
                        {totalCount != null ? ` · ${totalCount} total` : ""}
                        {hotelsWithoutCoords > 0 ? ` · ${hotelsWithoutCoords} unmapped` : ""}
                    </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                    <button
                        type="button"
                        onClick={() => setIsMobileFilterOpen(true)}
                        className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border text-xs font-semibold transition-colors ${
                            activeFilterCount > 0
                                ? "border-teal-500/70 bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300"
                                : "border-border bg-background text-foreground hover:bg-muted"
                        }`}
                    >
                        <SlidersHorizontal className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                        <span>Filters</span>
                        {activeFilterCount > 0 ? (
                            <span className="inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full bg-brand-primary text-white text-[10px] font-bold">
                                {activeFilterCount}
                            </span>
                        ) : null}
                    </button>
                    <button
                        type="button"
                        onClick={() => queryClient.invalidateQueries({ queryKey: queryKeys.hotels.all })}
                        disabled={isRefetching || listInitialLoading}
                        aria-label="Refresh map results"
                        className="h-8 w-8 rounded-lg border border-border bg-background grid place-items-center text-foreground hover:bg-muted disabled:opacity-50"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 ${isRefetching ? "animate-spin" : ""}`} />
                    </button>
                </div>
            </header>

            <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
                <div
                    className={`flex-1 min-w-0 h-full flex flex-col lg:flex-row transition-opacity duration-200 ${viewMode === "map" ? "hidden lg:flex" : "flex animate-panel-reveal lg:animate-none"}`}
                >
                    <div className="hidden lg:block lg:w-64 lg:shrink-0 lg:border-r lg:border-gray-100 dark:lg:border-slate-700 lg:bg-white dark:lg:bg-slate-900 lg:overflow-y-auto lg:scrollbar-hide">
                        <div className="p-4 border-b border-gray-100 dark:border-slate-700">
                            <h2 className="text-sm font-bold text-brand-dark dark:text-foreground">Filter</h2>
                        </div>
                        <HotelFilters
                            showMapPreview={false}
                            hotels={hotels}
                            filters={filters}
                            onFilterChange={handleFilterChange}
                            checkIn={checkIn}
                            checkOut={checkOut}
                        />
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col lg:border-r border-gray-100 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
                        <div className="hidden lg:block p-4 border-b border-gray-100 dark:border-slate-700 shrink-0 space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <h1 className="text-lg font-bold text-brand-dark dark:text-foreground">Hotels on map</h1>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => queryClient.invalidateQueries({ queryKey: queryKeys.hotels.all })}
                                    disabled={isRefetching || listInitialLoading}
                                    className="h-8 px-2.5 shrink-0 rounded-lg gap-1.5 text-xs"
                                >
                                    <RefreshCw className={`w-3.5 h-3.5 ${isRefetching ? "animate-spin" : ""}`} />
                                    Refresh
                                </Button>
                            </div>
                            <p className="text-xs text-gray-500 dark:text-slate-400">
                                {markers.length} on map
                                {totalCount != null ? ` · ${totalCount} total` : ""}
                                {hotelsWithoutCoords > 0 && (
                                    <span className="text-amber-600 font-medium">
                                        {" "}
                                        · {hotelsWithoutCoords} without coordinates
                                    </span>
                                )}
                            </p>
                        </div>
                        <div className="grow overflow-y-auto scrollbar-hide">
                            <div className="p-3 sm:p-4 lg:p-5 pb-16 lg:pb-6 bg-brand-gray/20 dark:bg-slate-950/40">
                                <HotelList
                                    hotels={displayHotels}
                                    isLoading={listInitialLoading}
                                    error={error}
                                    onBook={(hotel) => router.push(`/hotels/${hotel.id}`)}
                                    onHoverStart={(id) => setHoveredId(id)}
                                    onHoverEnd={() => setHoveredId(undefined)}
                                    staySummary={checkIn && checkOut ? `${checkIn} - ${checkOut}` : undefined}
                                    featuredHotelId={routeHighlightId}
                                    listFooter={listFooter}
                                />
                            </div>
                        </div>
                    </div>
                </div>

                <div
                    className={`flex-1 min-w-0 min-h-0 h-full relative bg-brand-gray/20 dark:bg-slate-950/40 p-0 lg:p-5 transition-opacity duration-200 ${viewMode === "list" ? "hidden lg:block" : "block animate-panel-reveal lg:animate-none"}`}
                >
                    <div className="w-full h-full lg:rounded-2xl overflow-hidden shadow-inner border-0 lg:border border-gray-200 dark:lg:border-slate-700 relative">
                        <LeafletMap
                            center={center}
                            markers={markers}
                            hoveredId={hoveredId}
                            routeSelectedId={routeHighlightId}
                            fitToMarkers={!routeHighlightId && markers.length > 0}
                            scrollWheelZoom
                            height="100%"
                            className="w-full h-full"
                        />

                        {/* Desktop close button — mobile uses compact top header to avoid overlap */}
                        <button
                            type="button"
                            onClick={() => router.push(closeMapUrl)}
                            className="hidden lg:inline-flex items-center gap-1.5 absolute top-3.5 right-3.5 z-[1000] bg-white/95 dark:bg-slate-900/95 text-brand-dark dark:text-foreground h-8 px-3 rounded-full shadow-md hover:bg-gray-100 dark:hover:bg-slate-800 transition-all border border-gray-200 dark:border-slate-700 text-xs font-semibold"
                            title="Back to hotels list"
                        >
                            <X className="w-4 h-4" />
                            <span>Close map</span>
                        </button>

                        {hotels.length > 0 && markers.length === 0 && (
                            <div className="absolute inset-0 flex items-center justify-center bg-white/90 dark:bg-slate-900/95 z-[500] rounded-2xl">
                                <div className="text-center px-6 py-8 max-w-sm">
                                    <MapPinOff className="w-10 h-10 text-amber-500 mx-auto mb-2.5" />
                                    <p className="font-bold text-sm text-brand-dark dark:text-foreground mb-1">No location data</p>
                                    <p className="text-xs text-gray-500 dark:text-slate-400 mb-4">
                                        None of these hotels have coordinates yet.
                                    </p>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => queryClient.invalidateQueries({ queryKey: queryKeys.hotels.all })}
                                        disabled={isRefetching}
                                        className="rounded-xl h-8 px-3 text-xs gap-1.5"
                                    >
                                        <RefreshCw className={`w-3.5 h-3.5 ${isRefetching ? "animate-spin" : ""}`} />
                                        Refresh
                                    </Button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Compact thumb-zone view switch on mobile */}
            <div className="lg:hidden fixed bottom-4 left-1/2 -translate-x-1/2 z-[1001]">
                <Button
                    size="sm"
                    onClick={() => setViewMode(viewMode === "list" ? "map" : "list")}
                    className="h-9 px-4 rounded-full shadow-lg bg-brand-primary text-white hover:bg-brand-primary/90 inline-flex items-center gap-1.5 border border-white/20 backdrop-blur-xs text-xs font-bold"
                >
                    {viewMode === "list" ? (
                        <>
                            <MapIcon className="w-3.5 h-3.5" />
                            <span>Show map</span>
                        </>
                    ) : (
                        <>
                            <List className="w-3.5 h-3.5" />
                            <span>Show list</span>
                        </>
                    )}
                </Button>
            </div>

            {/* Mobile Filter Bottom Sheet — keeps hotel cards visible immediately on open */}
            {isMobileFilterOpen && (
                <div
                    className="lg:hidden fixed inset-0 z-[10020] bg-black/50 backdrop-blur-xs flex items-end animate-backdrop-in"
                    onClick={() => setIsMobileFilterOpen(false)}
                >
                    <div
                        className="bg-white dark:bg-slate-900 w-full max-h-[85dvh] rounded-t-2xl shadow-2xl border-t border-gray-100 dark:border-slate-700 animate-sheet-up flex flex-col overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="shrink-0 px-4 pt-2.5 pb-3 border-b border-gray-100 dark:border-slate-800">
                            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600 mx-auto mb-2.5" />
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <SlidersHorizontal className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                                    <h3 className="text-sm font-bold text-foreground">Filter map results</h3>
                                    {activeFilterCount > 0 ? (
                                        <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-teal-600 text-white text-[10px] font-bold">
                                            {activeFilterCount}
                                        </span>
                                    ) : null}
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setIsMobileFilterOpen(false)}
                                    aria-label="Close filters"
                                    className="h-8 w-8 rounded-full hover:bg-muted grid place-items-center text-muted-foreground transition-colors"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                        </div>

                        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-1 scrollbar-hide">
                            <HotelFilters
                                embedded
                                showMapPreview={false}
                                hotels={hotels}
                                filters={filters}
                                onFilterChange={handleFilterChange}
                                checkIn={checkIn}
                                checkOut={checkOut}
                            />
                        </div>

                        <div
                            className="shrink-0 px-4 pt-2.5 pb-3 bg-white dark:bg-slate-900 border-t border-border"
                            style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
                        >
                            <Button
                                type="button"
                                onClick={() => setIsMobileFilterOpen(false)}
                                className="w-full h-10 rounded-xl bg-brand-primary hover:bg-brand-primary/90 text-white text-xs font-bold shadow-sm"
                            >
                                Show {displayHotels.length} hotel{displayHotels.length === 1 ? "" : "s"}
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
