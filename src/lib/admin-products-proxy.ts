import { NextResponse } from 'next/server';
import { getSafeBackendBaseUrl } from '@/lib/safe-backend-url';
import { assertFirebaseAndNestAdmin, CmsAuthError } from '@/lib/assert-admin-cms';

export type AdminProductKind = 'shuttles' | 'conferences';

export function isValidProductKind(raw: string): raw is AdminProductKind {
    return raw === 'shuttles' || raw === 'conferences';
}

export async function forwardAdminProductsRequest(
    req: Request,
    pathSuffix: string,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
): Promise<NextResponse> {
    try {
        try {
            await assertFirebaseAndNestAdmin(req);
        } catch (e) {
            if (e instanceof CmsAuthError) {
                return NextResponse.json(
                    { error: e.message, code: e.code },
                    { status: e.status },
                );
            }
            throw e;
        }

        let backendUrl: string;
        try {
            backendUrl = getSafeBackendBaseUrl();
        } catch (e) {
            const msg = e instanceof Error ? e.message : 'Invalid BACKEND_URL';
            return NextResponse.json(
                { error: 'Server misconfiguration', message: msg },
                { status: 500 },
            );
        }

        const { searchParams } = new URL(req.url);
        const url = new URL(`${backendUrl}/api/v1/admin/products/${pathSuffix}`);
        if (method === 'GET') {
            searchParams.forEach((value, key) => {
                if (value) url.searchParams.set(key, value);
            });
        }

        let bodyStr: string | undefined;
        if (method === 'POST' || method === 'PUT') {
            const rawBody = await req.json().catch(() => null);
            if (!rawBody || typeof rawBody !== 'object') {
                return NextResponse.json(
                    { error: 'Invalid JSON request body' },
                    { status: 400 },
                );
            }
            bodyStr = JSON.stringify(rawBody);
        }

        const res = await fetch(url.toString(), {
            method,
            headers: {
                'Content-Type': 'application/json',
                Authorization: req.headers.get('Authorization') || '',
            },
            ...(bodyStr !== undefined ? { body: bodyStr } : {}),
            cache: 'no-store',
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            const d = data as { message?: string | string[]; error?: string };
            const message = Array.isArray(d.message)
                ? d.message.join(', ')
                : d.message || d.error || `Backend error (${res.status})`;
            return NextResponse.json({ error: message }, { status: res.status });
        }
        return NextResponse.json(data, { status: res.status });
    } catch (e) {
        console.error('Admin products proxy error:', e);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
