import { randomBytes } from 'crypto';
import { NextResponse } from 'next/server';
import { getAdminAuth, isFirebaseAdminConfigured } from '@/lib/server/firebase-admin';

/** Extracts the client IP from proxy headers with safe fallback. */
export function getGuestTokenClientIp(request: Request): string {
    const xf = request.headers.get('x-forwarded-for');
    if (xf) {
        const first = xf.split(',')[0]?.trim();
        if (first) return first;
    }
    return request.headers.get('x-real-ip')?.trim() || 'unknown';
}

/** Validates request Origin against configured site origins and local dev hosts. */
export function isGuestTokenAllowedOrigin(request: Request): boolean {
    const origin = request.headers.get('origin');
    if (!origin) return true;
    const allowed = [
        process.env.NEXT_PUBLIC_APP_ORIGIN?.trim(),
        process.env.NEXT_PUBLIC_SITE_URL?.trim(),
        'http://localhost:3000',
        'http://127.0.0.1:3000',
    ].filter(Boolean) as string[];

    try {
        const o = new URL(origin);
        return allowed.some((a) => {
            try {
                return new URL(a).origin === o.origin;
            } catch {
                return false;
            }
        });
    } catch {
        return false;
    }
}

/** Runs standard origin + Firebase Admin availability guards for guest token endpoints. */
export function guardGuestTokenRequest(request: Request): NextResponse | null {
    if (!isGuestTokenAllowedOrigin(request)) {
        return NextResponse.json({ error: 'Forbidden origin' }, { status: 403 });
    }
    if (!isFirebaseAdminConfigured()) {
        return NextResponse.json(
            {
                error:
                    'Guest checkout is unavailable (Firebase Admin not configured on the server). Sign in to continue.',
            },
            { status: 503 },
        );
    }
    return null;
}

/** Mints an ephemeral Firebase custom token (no email stored on the Auth record). */
export async function mintGuestCustomToken(params: {
    uidPrefix: string;
    displayName: string;
    claims: Record<string, unknown>;
    logTag: string;
}): Promise<string> {
    const auth = getAdminAuth();
    const uid = `${params.uidPrefix}${randomBytes(16).toString('hex')}`;
    const customToken = await auth.createCustomToken(uid, params.claims);

    // Non-blocking best-effort creation for display name metadata in Firebase console.
    auth.createUser({
        uid,
        displayName: params.displayName || 'Guest',
        disabled: false,
    }).catch((err) => {
        console.warn(
            `${params.logTag} Background createUser skipped:`,
            err?.message || err,
        );
    });

    return customToken;
}

/** Maps custom token minting failures to clear client responses. */
export function guestTokenErrorResponse(
    error: unknown,
    logTag: string,
    fallbackMessage: string,
): NextResponse {
    console.error(logTag, error);
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('ADMIN_ONLY_OPERATION') || msg.includes('PERMISSION_DENIED')) {
        return NextResponse.json(
            {
                error:
                    'Guest checkout is blocked by Firebase project settings. Enable Admin user creation for the service account, or sign in to pay.',
            },
            { status: 503 },
        );
    }
    return NextResponse.json({ error: fallbackMessage }, { status: 500 });
}
