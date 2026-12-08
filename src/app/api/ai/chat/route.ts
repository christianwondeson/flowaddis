import { NextResponse } from 'next/server';
import { verifyFirebaseIdToken } from '@/lib/verify-firebase-id-token';
import {
    runBookAddisAiConcierge,
    type AiChatTurn,
    type AiConciergeRequest,
} from '@/lib/ai/bookaddis-concierge';
import {
    detectPromptInjection,
    sanitizeHistoryTurns,
    sanitizeUntrustedText,
} from '@/lib/ai/ai-security';

const ipBuckets = new Map<string, { count: number; resetAt: number }>();
const lookupBuckets = new Map<string, { count: number; resetAt: number }>();

function checkIpWindow(
    bucket: Map<string, { count: number; resetAt: number }>,
    ip: string,
    maxCount: number,
    windowMs: number,
): boolean {
    const now = Date.now();
    if (bucket.size > 1500) {
        for (const [k, v] of bucket) {
            if (v.resetAt <= now) bucket.delete(k);
        }
    }
    const cur = bucket.get(ip);
    if (!cur || cur.resetAt <= now) {
        bucket.set(ip, { count: 1, resetAt: now + windowMs });
        return true;
    }
    if (cur.count >= maxCount) return false;
    cur.count += 1;
    return true;
}

/**
 * Public Guest + Authenticated User AI Concierge endpoint (`POST /api/ai/chat`).
 * No login required for travel Q&A or verified FA- reservation status lookup.
 */
export async function POST(req: Request) {
    try {
        const ip =
            String(
                req.headers.get('x-forwarded-for') ||
                    req.headers.get('x-real-ip') ||
                    'unknown',
            )
                .split(',')[0]
                .trim() || 'unknown';

        if (!checkIpWindow(ipBuckets, ip, 30, 60_000)) {
            return NextResponse.json(
                { error: 'Too many requests — please wait a moment.' },
                { status: 429 },
            );
        }

        const raw = (await req.json().catch(() => null)) as Record<string, unknown> | null;
        const cleanMessage =
            raw && typeof raw.message === 'string'
                ? sanitizeUntrustedText(raw.message, { maxLen: 1200, preserveNewlines: true })
                : '';
        if (!cleanMessage) {
            return NextResponse.json(
                { error: 'A non-empty message is required.' },
                { status: 400 },
            );
        }

        // Optional Firebase Bearer verification so signed-in guests can query /v1/bookings/me
        let verifiedAuthHeader: string | null = null;
        const authHeader = req.headers.get('Authorization');
        if (authHeader?.startsWith('Bearer ')) {
            const token = authHeader.slice('Bearer '.length).trim();
            if (token) {
                try {
                    await verifyFirebaseIdToken(token);
                    verifiedAuthHeader = authHeader;
                } catch {
                    verifiedAuthHeader = null;
                }
            }
        }

        const mode = raw?.mode === 'desk_copilot' ? 'desk_copilot' : 'concierge';
        if (mode === 'desk_copilot' && !verifiedAuthHeader) {
            return NextResponse.json(
                { error: 'Sign in required for desk message copilot.' },
                { status: 401 },
            );
        }

        const history: AiChatTurn[] = sanitizeHistoryTurns(raw?.history);

        const rawLookup =
            raw?.lookup && typeof raw.lookup === 'object'
                ? (raw.lookup as Record<string, unknown>)
                : null;
        const cleanLookup = rawLookup
            ? {
                  reference: sanitizeUntrustedText(rawLookup.reference, { maxLen: 64 }),
                  verification: sanitizeUntrustedText(rawLookup.verification, { maxLen: 120 }),
              }
            : undefined;

        if (
            (cleanLookup?.reference && cleanLookup?.verification) ||
            /\bFA-\d{6,10}-[A-Z0-9]{4,12}\b/i.test(cleanMessage)
        ) {
            if (!checkIpWindow(lookupBuckets, ip, 10, 5 * 60_000)) {
                return NextResponse.json(
                    { error: 'Too many reservation lookup attempts — please try again later.' },
                    { status: 429 },
                );
            }
        }

        const rawPageCtx =
            raw?.pageContext && typeof raw.pageContext === 'object'
                ? (raw.pageContext as Record<string, unknown>)
                : null;
        const sanitizedHotelName = rawPageCtx?.hotelName
            ? sanitizeUntrustedText(rawPageCtx.hotelName, { maxLen: 100 })
            : undefined;
        const cleanPageContext: AiConciergeRequest['pageContext'] = rawPageCtx
            ? {
                  pathname: sanitizeUntrustedText(rawPageCtx.pathname, { maxLen: 120 }) || undefined,
                  hotelId: sanitizeUntrustedText(rawPageCtx.hotelId, { maxLen: 64 }) || undefined,
                  hotelName:
                      sanitizedHotelName &&
                      !detectPromptInjection(sanitizedHotelName).blocked
                          ? sanitizedHotelName
                          : undefined,
                  checkIn: sanitizeUntrustedText(rawPageCtx.checkIn, { maxLen: 20 }) || undefined,
                  checkOut: sanitizeUntrustedText(rawPageCtx.checkOut, { maxLen: 20 }) || undefined,
              }
            : undefined;

        const payload: AiConciergeRequest = {
            message: cleanMessage,
            history,
            locale: raw?.locale === 'am' ? 'am' : 'en',
            mode,
            pageContext: cleanPageContext,
            lookup: cleanLookup,
            deskContext:
                mode === 'desk_copilot' &&
                raw?.deskContext &&
                typeof raw.deskContext === 'object'
                    ? (raw.deskContext as AiConciergeRequest['deskContext'])
                    : undefined,
            authHeader: verifiedAuthHeader,
        };

        const result = await runBookAddisAiConcierge(payload);
        return NextResponse.json(result);
    } catch (err) {
        console.error('POST /api/ai/chat error:', err);
        return NextResponse.json(
            { error: 'AI concierge failed to respond' },
            { status: 500 },
        );
    }
}
