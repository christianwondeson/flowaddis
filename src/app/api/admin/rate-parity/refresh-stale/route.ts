import { NextResponse } from 'next/server';
import { getSafeBackendBaseUrl } from '@/lib/safe-backend-url';
import { assertFirebaseAndNestAdmin, CmsAuthError } from '@/lib/assert-admin-cms';
import { invalidateServerOverridesCache } from '@/lib/hotels/overrides-cache';

export async function POST(req: Request) {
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

        const body = await req.json().catch(() => ({}));
        const response = await fetch(
            `${backendUrl}/api/v1/admin/rate-parity/refresh-stale`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: req.headers.get('Authorization')!,
                },
                body: JSON.stringify(body),
                cache: 'no-store',
            },
        );

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            return NextResponse.json(
                {
                    error:
                        (data as { message?: string; error?: string }).message ||
                        (data as { error?: string }).error ||
                        'Refresh failed',
                },
                { status: response.status },
            );
        }
        invalidateServerOverridesCache();
        return NextResponse.json(data);
    } catch (e) {
        console.error('Admin rate-parity refresh-stale proxy error', e);
        return NextResponse.json({ error: 'Internal error' }, { status: 500 });
    }
}
