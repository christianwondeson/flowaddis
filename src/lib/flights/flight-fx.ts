import { usdToEtbDisplay } from '@/lib/etb-usd';
import type { ServerEtbQuote } from '@/lib/currency-utils';
import {
    extractMoneyUnits,
    normalizeFlightSearchResponse,
    type RapidApiMoney,
} from './booking-com-v1';
import { normalizeFlightDetailResponse } from './offer-details';

export interface FlightFxMetadata {
    etbPerUsd: number;
    source: string;
    fetchedAt: string;
    currency: 'ETB';
}

export interface ConvertedFlightPrice {
    amount: number;
    currency: string;
    amountUsd?: number;
    fxEtbPerUsd?: number;
    fxSource?: string;
}

type NormalizedSearchBase = ReturnType<typeof normalizeFlightSearchResponse>;
type NormalizedDetailBase = NonNullable<ReturnType<typeof normalizeFlightDetailResponse>>;
type FlightFareSummary = NormalizedDetailBase['fareSummary'];

export interface ConvertedFlightFareSummary extends FlightFareSummary {
    totalUsd?: number;
    fxEtbPerUsd?: number;
    fxSource?: string;
}

function isAlreadyEtb(currencyCode?: string | null): boolean {
    return String(currencyCode || '').trim().toUpperCase() === 'ETB';
}

function buildFxMetadata(quote: ServerEtbQuote): FlightFxMetadata {
    return {
        etbPerUsd: quote.etbPerUsd,
        source: quote.source,
        fetchedAt: quote.fetchedAt,
        currency: 'ETB',
    };
}

function convertAmountIfNotEtb(
    amount: number,
    currencyCode: string | undefined,
    etbPerUsd: number,
): number {
    if (!Number.isFinite(amount) || amount <= 0) return 0;
    if (isAlreadyEtb(currencyCode)) return amount;
    return usdToEtbDisplay(amount, etbPerUsd);
}

function convertMoneyNodeToEtb(
    money: RapidApiMoney | undefined,
    etbPerUsd: number,
): RapidApiMoney | undefined {
    if (!money) return money;
    const rawUnits = extractMoneyUnits(money);
    if (isAlreadyEtb(money.currencyCode)) {
        return {
            currencyCode: 'ETB',
            units: rawUnits,
            nanos: 0,
        };
    }
    return {
        currencyCode: 'ETB',
        units: usdToEtbDisplay(rawUnits, etbPerUsd),
        nanos: 0,
    };
}

/**
 * Convert normalized Booking.com RapidAPI flight search results and airline
 * minimum-price aggregations from USD into ETB using the live exchange rate.
 * Guards against double conversion when an item or bucket is already priced in ETB.
 */
export function convertFlightSearchResponseToEtb(
    normalized: NormalizedSearchBase,
    quote: ServerEtbQuote,
): Omit<NormalizedSearchBase, 'flights'> & {
    flights: Array<
        Omit<NormalizedSearchBase['flights'][number], 'price'> & {
            price: ConvertedFlightPrice;
        }
    >;
    fx: FlightFxMetadata;
} {
    const rate = quote.etbPerUsd;

    const flights = normalized.flights.map((flight) => {
        const rawAmount = Number(flight.price?.amount) || 0;
        const rawCurrency = String(flight.price?.currency || 'USD').toUpperCase();
        if (isAlreadyEtb(rawCurrency)) {
            return {
                ...flight,
                price: {
                    ...flight.price,
                    amount: rawAmount,
                    currency: 'ETB',
                },
            };
        }

        const etbAmount = usdToEtbDisplay(rawAmount, rate);
        return {
            ...flight,
            price: {
                amount: etbAmount,
                currency: 'ETB',
                amountUsd: rawAmount,
                fxEtbPerUsd: rate,
                fxSource: quote.source,
            },
        };
    });

    const airlines = normalized.aggregation?.airlines?.map((airline) => {
        if (!airline.minPrice) return airline;
        const rawMin = Number(airline.minPrice.amount) || 0;
        const rawCur = airline.minPrice.currencyCode;
        const etbMin = convertAmountIfNotEtb(rawMin, rawCur, rate);
        return {
            ...airline,
            minPrice: {
                ...airline.minPrice,
                amount: etbMin,
                currencyCode: 'ETB',
                ...(isAlreadyEtb(rawCur) ? {} : { amountUsd: rawMin }),
            },
        };
    });

    return {
        ...normalized,
        flights,
        aggregation: normalized.aggregation
            ? {
                  ...normalized.aggregation,
                  ...(airlines ? { airlines } : {}),
              }
            : normalized.aggregation,
        fx: buildFxMetadata(quote),
    };
}

/**
 * Convert a normalized Booking.com RapidAPI flight offer detail payload
 * (both `fareSummary` and `priceBreakdown`) from USD into ETB using the live rate.
 */
export function convertFlightDetailToEtb(
    detail: NormalizedDetailBase | null,
    quote: ServerEtbQuote,
):
    | (Omit<NormalizedDetailBase, 'fareSummary'> & {
          fareSummary: ConvertedFlightFareSummary;
          fx: FlightFxMetadata;
      })
    | null {
    if (!detail) return null;

    const rate = quote.etbPerUsd;
    const rawFare = detail.fareSummary;
    const alreadyEtb = isAlreadyEtb(rawFare.currencyCode);

    const convertedFareSummary: ConvertedFlightFareSummary = alreadyEtb
        ? {
              ...rawFare,
              currencyCode: 'ETB',
              fxEtbPerUsd: rate,
              fxSource: quote.source,
          }
        : {
              currencyCode: 'ETB',
              total: usdToEtbDisplay(rawFare.total, rate),
              baseFare: usdToEtbDisplay(rawFare.baseFare, rate),
              tax: usdToEtbDisplay(rawFare.tax, rate),
              fee: usdToEtbDisplay(rawFare.fee, rate),
              discount: usdToEtbDisplay(rawFare.discount, rate),
              totalUsd: rawFare.total,
              fxEtbPerUsd: rate,
              fxSource: quote.source,
          };

    const pb = detail.priceBreakdown;
    const convertedPriceBreakdown = pb
        ? {
              ...pb,
              ...(pb.total ? { total: convertMoneyNodeToEtb(pb.total, rate) } : {}),
              ...(pb.baseFare ? { baseFare: convertMoneyNodeToEtb(pb.baseFare, rate) } : {}),
              ...(pb.tax ? { tax: convertMoneyNodeToEtb(pb.tax, rate) } : {}),
              ...(pb.fee ? { fee: convertMoneyNodeToEtb(pb.fee, rate) } : {}),
              ...(pb.totalRounded ? { totalRounded: convertMoneyNodeToEtb(pb.totalRounded, rate) } : {}),
              ...(pb.bcomMargin ? { bcomMargin: convertMoneyNodeToEtb(pb.bcomMargin, rate) } : {}),
              // Keep discount explicit so extractFlightFareSummary matches fareSummary even after ETB rounding.
              ...(convertedFareSummary.discount > 0
                  ? {
                        discount: {
                            currencyCode: 'ETB',
                            units: convertedFareSummary.discount,
                            nanos: 0,
                        },
                    }
                  : pb.discount
                    ? { discount: convertMoneyNodeToEtb(pb.discount, rate) }
                    : {}),
          }
        : undefined;

    return {
        ...detail,
        ...(convertedPriceBreakdown ? { priceBreakdown: convertedPriceBreakdown } : {}),
        fareSummary: convertedFareSummary,
        fx: buildFxMetadata(quote),
    };
}
