import { describe, expect, it } from 'vitest';
import {
    CORRELATION_ID_HEADER,
    getOrCreateCorrelationId,
    sanitizeLogPayload,
} from './correlation';

describe('BFF correlation & redaction helpers', () => {
    it('preserves valid inbound x-correlation-id and replaces malformed ones', () => {
        const hValid = new Headers({ [CORRELATION_ID_HEADER]: 'req-abc-123456' });
        expect(getOrCreateCorrelationId(hValid)).toBe('req-abc-123456');

        const hBad = new Headers({ [CORRELATION_ID_HEADER]: 'bad spaces!!' });
        const generated = getOrCreateCorrelationId(hBad);
        expect(generated).not.toBe('bad spaces!!');
        expect(generated.length).toBeGreaterThanOrEqual(8);
    });

    it('redacts sensitive headers and tokens recursively without mutating non-secret fields', () => {
        const cleaned = sanitizeLogPayload({
            route: '/api/flights/search',
            status: 200,
            'x-rapidapi-key': 'secret-123',
            nested: {
                authorization: 'Bearer abc',
                durationMs: 42,
            },
        });

        expect(cleaned).toEqual({
            route: '/api/flights/search',
            status: 200,
            'x-rapidapi-key': '[REDACTED]',
            nested: {
                authorization: '[REDACTED]',
                durationMs: 42,
            },
        });
    });
});
