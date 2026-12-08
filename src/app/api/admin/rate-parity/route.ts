import { NextResponse } from 'next/server';
import { getSafeBackendBaseUrl } from '@/lib/safe-backend-url';
import { assertFirebaseAndNestAdmin, CmsAuthError } from '@/lib/assert-admin-cms';
import { invalidateServerOverridesCache } from '@/lib/hotels/overrides-cache';

async function proxyRateParity(req: Request, method: 'GET' | 'PUT') {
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

        const body = method === 'PUT' ? await req.json() : undefined;
        const response = await fetch(`${backendUrl}/api/v1/admin/rate-parity`, {
            method,
            headers: {
                'Content-Type': 'application/json',
                Authorization: req.headers.get('Authorization')!,
            },
            ...(body ? { body: JSON.stringify(body) } : {}),
            cache: 'no-store',
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            return NextResponse.json(
                {
                    error:
                        (data as { message?: string; error?: string }).message ||
                        (data as { error?: string }).error ||
                        'Rate parity request failed',
                },
                { status: response.status },
            );
        }
        if (method === 'PUT') {
            invalidateServerOverridesCache([
                (body as { rapidapi_hotel_id?: string } | undefined)?.rapidapi_hotel_id,
                (body as { hotel_id?: string } | undefined)?.hotel_id,
            ]);
        }
        return NextResponse.json(data);
    } catch (e) {
        console.error(`Admin rate-parity ${method} proxy error`, e);
        return NextResponse.json({ error: 'Internal error' }, { status: 500 });
    }
}

export async function GET(req: Request) {
    return proxyRateParity(req, 'GET');
}

export async function PUT(req: Request) {
    return proxyRateParity(req, 'PUT');
}
