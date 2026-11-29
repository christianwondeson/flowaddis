import { normalizeCurrency } from './hotel-pricing';

export type QuickEditRoomInput = {
    id: string;
    total_inventory: number;
    is_active: boolean;
    rate_plans?: Array<{
        id: string;
        name: string;
        base_price?: number | null;
        currency: string;
    }>;
};

export type RoomQuickDraft = {
    basePrice: string;
    totalInventory: string;
    isActive: boolean;
};

export type QuickEditPayloads = {
    roomUpdateBody?: {
        total_inventory: number;
        is_active: boolean;
    };
    ratePlanAction?: {
        method: 'PUT' | 'POST';
        path: string;
        body: Record<string, unknown>;
    };
};

export function draftFromRoom(room: QuickEditRoomInput): RoomQuickDraft {
    const primaryPlan = room.rate_plans?.[0];
    return {
        basePrice:
            primaryPlan?.base_price != null && Number.isFinite(Number(primaryPlan.base_price))
                ? String(Number(primaryPlan.base_price))
                : '',
        totalInventory: String(room.total_inventory ?? 1),
        isActive: room.is_active !== false,
    };
}

export function isRoomDraftDirty(
    room: QuickEditRoomInput,
    draft: RoomQuickDraft | undefined,
): boolean {
    if (!draft) return false;
    const baseline = draftFromRoom(room);
    return (
        draft.basePrice.trim() !== baseline.basePrice.trim() ||
        draft.totalInventory.trim() !== baseline.totalInventory.trim() ||
        draft.isActive !== baseline.isActive
    );
}

export function buildQuickEditPayloads(
    room: QuickEditRoomInput,
    draft: RoomQuickDraft,
    hotelCurrency: string,
): QuickEditPayloads {
    const invParsed = Number(draft.totalInventory.trim());
    if (
        draft.totalInventory.trim() === '' ||
        !Number.isInteger(invParsed) ||
        invParsed < 0
    ) {
        throw new Error('Room inventory must be a whole number (0 or greater).');
    }

    const priceRaw = draft.basePrice.trim();
    let parsedPrice: number | null = null;
    if (priceRaw !== '') {
        const n = Number(priceRaw);
        if (!Number.isFinite(n) || n < 0) {
            throw new Error('Nightly rate must be a valid non-negative number.');
        }
        parsedPrice = Math.round(n * 100) / 100;
    }

    const payloads: QuickEditPayloads = {};

    if (
        invParsed !== room.total_inventory ||
        draft.isActive !== (room.is_active !== false)
    ) {
        payloads.roomUpdateBody = {
            total_inventory: invParsed,
            is_active: draft.isActive,
        };
    }

    const primaryPlan = room.rate_plans?.[0];
    const currentPrice =
        primaryPlan?.base_price != null ? Number(primaryPlan.base_price) : null;

    if (parsedPrice !== currentPrice) {
        if (primaryPlan?.id) {
            payloads.ratePlanAction = {
                method: 'PUT',
                path: `rate-plans/${primaryPlan.id}`,
                body: { base_price: parsedPrice },
            };
        } else if (parsedPrice !== null) {
            payloads.ratePlanAction = {
                method: 'POST',
                path: `room-types/${room.id}/rate-plans`,
                body: {
                    name: 'Standard Rate',
                    payment_timings: ['PREPAY', 'PAY_AT_PROPERTY'],
                    cancellation_policy: {
                        refundable: true,
                        free_cancellation_hours: 24,
                    },
                    currency: normalizeCurrency(hotelCurrency),
                    base_price: parsedPrice,
                },
            };
        }
    }

    return payloads;
}
