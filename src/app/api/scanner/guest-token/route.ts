import { NextResponse } from 'next/server';
import { assertGuestTokenRateLimit } from '@/lib/guest-token-rate-limit';
import {
    getGuestTokenClientIp,
    guardGuestTokenRequest,
    guestTokenErrorResponse,
    mintGuestCustomToken,
} from '@/lib/server/guest-token-http';

export const runtime = 'nodejs';

/**
 * Mints a short-lived ephemeral guest Firebase custom token specifically so
 * mobile/visitor users can scan their passport or ID before filling contact fields.
 */
export async function POST(request: Request) {
    try {
        const guard = guardGuestTokenRequest(request);
        if (guard) return guard;

        const rl = assertGuestTokenRateLimit({
            ip: getGuestTokenClientIp(request),
            scope: 'scanner',
        });
        if (!rl.ok) {
            return NextResponse.json(
                { error: 'Too many document scan sessions. Try again later or sign in.' },
                {
                    status: 429,
                    headers: { 'Retry-After': String(rl.retryAfterSec) },
                },
            );
        }

        const customToken = await mintGuestCustomToken({
            uidPrefix: 'guest_scan_',
            displayName: 'Guest Scanner',
            claims: {
                checkoutGuest: true,
                scannerGuest: true,
            },
            logTag: '[scanner/guest-token]',
        });

        return NextResponse.json({ customToken });
    } catch (error) {
        return guestTokenErrorResponse(
            error,
            '[scanner/guest-token]',
            'Could not start document scan session. Please enter your details manually or sign in.',
        );
    }
}
