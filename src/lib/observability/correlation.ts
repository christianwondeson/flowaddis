/**
 * Next.js SSR BFF correlation-ID and structured logging helpers.
 * Never log secret headers, tokens, or personal data.
 */

export const CORRELATION_ID_HEADER = 'x-correlation-id';

const SAFE_CORRELATION_ID_RE = /^[A-Za-z0-9._-]{8,128}$/;

const REDACTED_KEYS = new Set([
    'authorization',
    'x-api-key',
    'x-rapidapi-key',
    'strapi_api_token',
    'password',
    'token',
    'offer_token',
    'selectionkey',
]);

/** Read inbound x-correlation-id or generate a fresh UUID when running in Node/Edge. */
export function getOrCreateCorrelationId(headers?: Headers | Record<string, string | undefined>): string {
    const raw =
        headers && typeof (headers as Headers).get === 'function'
            ? (headers as Headers).get(CORRELATION_ID_HEADER)
            : (headers as Record<string, string | undefined> | undefined)?.[CORRELATION_ID_HEADER];

    if (typeof raw === 'string') {
        const trimmed = raw.trim();
        if (SAFE_CORRELATION_ID_RE.test(trimmed)) {
            return trimmed;
        }
    }

    return globalThis.crypto?.randomUUID
        ? globalThis.crypto.randomUUID()
        : `fa-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Recursively sanitize log metadata so secret tokens or keys are never emitted. */
export function sanitizeLogPayload(payload: Record<string, unknown>): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(payload)) {
        if (REDACTED_KEYS.has(k.toLowerCase())) {
            out[k] = '[REDACTED]';
        } else if (v && typeof v === 'object' && !Array.isArray(v)) {
            out[k] = sanitizeLogPayload(v as Record<string, unknown>);
        } else {
            out[k] = v;
        }
    }
    return out;
}

export function logBffEvent(
    level: 'info' | 'warn' | 'error',
    event: string,
    payload: Record<string, unknown>,
): void {
    const entry = JSON.stringify({
        ts: new Date().toISOString(),
        level,
        service: 'flowaddis-bff',
        event,
        ...sanitizeLogPayload(payload),
    });
    if (level === 'error') {
        console.error(entry);
    } else if (level === 'warn') {
        console.warn(entry);
    } else {
        console.info(entry);
    }
}
