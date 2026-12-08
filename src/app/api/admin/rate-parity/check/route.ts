import { NextResponse } from 'next/server';
import { getSafeBackendBaseUrl } from '@/lib/safe-backend-url';
import { assertFirebaseAndNestAdmin, CmsAuthError } from '@/lib/assert-admin-cms';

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

        const body = await req.json();
        const response = await fetch(`${backendUrl}/api/v1/admin/rate-parity/check`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: req.headers.get('Authorization')!,
            },
            body: JSON.stringify(body),
            cache: 'no-store',
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            return NextResponse.json(
                {
                    error:
                        (data as { message?: string; error?: string }).message ||
                        (data as { error?: string }).error ||
                        'Rate parity cross-check failed',
                },
                { status: response.status },
            );
        }
        return NextResponse.json(data);
    } catch (e) {
        console.error('Admin rate-parity check proxy error', e);
        return NextResponse.json({ error: 'Internal error' }, { status: 500 });
    }
}
