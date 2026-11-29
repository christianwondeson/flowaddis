import { describe, expect, it } from 'vitest';
import {
    buildQuickEditPayloads,
    draftFromRoom,
    isRoomDraftDirty,
    type QuickEditRoomInput,
} from './room-quick-edit';

describe('room-quick-edit helpers', () => {
    const roomWithPlan: QuickEditRoomInput = {
        id: 'room-1',
        total_inventory: 6,
        is_active: true,
        rate_plans: [
            {
                id: 'plan-1',
                name: 'Standard Rate',
                base_price: 12500,
                currency: 'ETB',
            },
        ],
    };

    const roomWithoutPlan: QuickEditRoomInput = {
        id: 'room-2',
        total_inventory: 3,
        is_active: false,
        rate_plans: [],
    };

    it('creates baseline draft and detects dirty edits accurately', () => {
        const draft = draftFromRoom(roomWithPlan);
        expect(draft).toEqual({
            basePrice: '12500',
            totalInventory: '6',
            isActive: true,
        });
        expect(isRoomDraftDirty(roomWithPlan, draft)).toBe(false);
        expect(
            isRoomDraftDirty(roomWithPlan, { ...draft, basePrice: '14000' }),
        ).toBe(true);
        expect(
            isRoomDraftDirty(roomWithPlan, { ...draft, isActive: false }),
        ).toBe(true);
    });

    it('builds PUT rate-plan and PUT room-type requests when both change', () => {
        const payloads = buildQuickEditPayloads(
            roomWithPlan,
            { basePrice: '15250.5', totalInventory: '8', isActive: false },
            'ETB',
        );

        expect(payloads.roomUpdateBody).toEqual({
            total_inventory: 8,
            is_active: false,
        });
        expect(payloads.ratePlanAction).toEqual({
            method: 'PUT',
            path: 'rate-plans/plan-1',
            body: { base_price: 15250.5 },
        });
    });

    it('creates a default rate plan in ETB when room has no existing rate plan', () => {
        const payloads = buildQuickEditPayloads(
            roomWithoutPlan,
            { basePrice: '9800', totalInventory: '3', isActive: false },
            'ETB',
        );

        expect(payloads.roomUpdateBody).toBeUndefined();
        expect(payloads.ratePlanAction).toEqual({
            method: 'POST',
            path: 'room-types/room-2/rate-plans',
            body: {
                name: 'Standard Rate',
                payment_timings: ['PREPAY', 'PAY_AT_PROPERTY'],
                cancellation_policy: {
                    refundable: true,
                    free_cancellation_hours: 24,
                },
                currency: 'ETB',
                base_price: 9800,
            },
        });
    });

    it('rejects negative inventory or non-numeric prices', () => {
        expect(() =>
            buildQuickEditPayloads(
                roomWithPlan,
                { basePrice: '100', totalInventory: '-1', isActive: true },
                'ETB',
            ),
        ).toThrow();

        expect(() =>
            buildQuickEditPayloads(
                roomWithPlan,
                { basePrice: '-50', totalInventory: '5', isActive: true },
                'ETB',
            ),
        ).toThrow();
    });
});
