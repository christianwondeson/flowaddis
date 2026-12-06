/**
 * Nest `InitiateBookingDto` uses `forbidNonWhitelisted: true`.
 * Forward only allowed keys so extra client fields (e.g. returnUrl) never hit the API.
 * Never forward client-reported price  Stripe amounts are computed only on the server.
 */
export const NEST_CREATE_SESSION_KEYS = [
    'bookingType',
    'source',
    'externalItemId',
    'currency',
    'metadata',
    'external_snapshot',
    'paymentChannel',
] as const;

export function pickNestCreateSessionBody(body: unknown): Record<string, unknown> {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return {};
    }
    const src = body as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const k of NEST_CREATE_SESSION_KEYS) {
        if (src[k] !== undefined && src[k] !== null) {
            out[k] = src[k];
        }
    }
    return out;
}

/**
 * Pick allowed Nest InitiateBookingDto keys and normalize hotel dates/room metadata
 * consistently across /api/checkout and /api/payments/quote-etb.
 */
export function buildNormalizedNestBookingBody(body: unknown): Record<string, unknown> {
    const nestBody = pickNestCreateSessionBody(body);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return nestBody;
    }

    const rawBody = body as Record<string, unknown>;
    if (rawBody.bookingType === 'hotel') {
        const snap = (nestBody.external_snapshot || {}) as Record<string, unknown>;
        const meta = (nestBody.metadata || {}) as Record<string, unknown>;

        const checkin =
            meta.checkin ||
            meta.checkIn ||
            snap.checkIn ||
            snap.checkin ||
            rawBody.checkIn ||
            rawBody.checkin;
        const checkout =
            meta.checkout ||
            meta.checkOut ||
            snap.checkOut ||
            snap.checkout ||
            rawBody.checkOut ||
            rawBody.checkout;

        if (checkin && checkout) {
            nestBody.metadata = {
                ...meta,
                checkin: String(checkin).slice(0, 10),
                checkout: String(checkout).slice(0, 10),
                adults: meta.adults ?? snap.adults ?? snap.hotelAdults ?? rawBody.hotelAdults ?? 2,
                roomBlockId: meta.roomBlockId ?? snap.roomBlockId ?? rawBody.roomBlockId,
                roomBookQuantity: meta.roomBookQuantity ?? snap.roomBookQuantity ?? rawBody.roomBookQuantity ?? 1,
                roomTypeId: meta.roomTypeId ?? snap.roomTypeId ?? rawBody.roomTypeId,
                ratePlanId: meta.ratePlanId ?? snap.ratePlanId ?? rawBody.ratePlanId,
            };
            nestBody.external_snapshot = {
                ...snap,
                checkin: String(checkin).slice(0, 10),
                checkout: String(checkout).slice(0, 10),
                checkIn: String(checkin).slice(0, 10),
                checkOut: String(checkout).slice(0, 10),
            };
        }
    }

    return nestBody;
}
