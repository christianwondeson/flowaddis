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
 * Mints a short-lived Firebase custom token for guest checkout.
 *
 * Important: we do NOT attach the guest email to a Firebase Auth user.
 * That would block later signup and falsely return ACCOUNT_EXISTS for
 * people who only ever paid as guests. Contact lives on the booking snapshot.
 *
 * Body: { email: string, phone: string, name?: string }
 */
export async function POST(request: Request) {
    try {
        const guard = guardGuestTokenRequest(request);
        if (guard) return guard;

        let body: unknown;
        try {
            body = await request.json();
        } catch {
            return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
        }

        const obj = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
        const email =
            typeof obj.email === 'string' ? obj.email.trim().toLowerCase() : '';
        const phone = typeof obj.phone === 'string' ? obj.phone.trim() : '';
        const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 120) : '';

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
            return NextResponse.json({ error: 'A valid email is required' }, { status: 400 });
        }
        if (phone.replace(/\D/g, '').length < 8 || phone.length > 32) {
            return NextResponse.json(
                { error: 'A valid phone number is required for guest checkout' },
                { status: 400 },
            );
        }

        const rl = assertGuestTokenRateLimit({ ip: getGuestTokenClientIp(request), email });
        if (!rl.ok) {
            return NextResponse.json(
                { error: 'Too many guest checkout attempts. Try again later or sign in.' },
                {
                    status: 429,
                    headers: { 'Retry-After': String(rl.retryAfterSec) },
                },
            );
        }

        const customToken = await mintGuestCustomToken({
            uidPrefix: 'guest_',
            displayName: name || 'Guest',
            claims: {
                checkoutGuest: true,
                displayName: name || 'Guest',
                guestEmail: email,
                guestPhone: phone,
            },
            logTag: '[checkout/guest-token]',
        });

        return NextResponse.json({ customToken });
    } catch (error) {
        return guestTokenErrorResponse(
            error,
            '[checkout/guest-token]',
            'Could not start guest checkout. Please sign in and try again.',
        );
    }
}
