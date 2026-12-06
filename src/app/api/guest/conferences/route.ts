import { NextResponse } from 'next/server';
import { getSafeBackendBaseUrl } from '@/lib/safe-backend-url';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
    try {
        const { searchParams } = new URL(req.url);
        const backend = getSafeBackendBaseUrl();
        const url = new URL(`${backend}/api/v1/guest/conferences`);
        for (const key of ['city', 'maxPrice', 'minCapacity'] as const) {
            const v = searchParams.get(key);
            if (v) url.searchParams.set(key, v);
        }
        const res = await fetch(url.toString(), { cache: 'no-store' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            return NextResponse.json(
                { error: data?.message || 'Failed to load conferences' },
                { status: res.status },
            );
        }
        return NextResponse.json(data);
    } catch (e) {
        console.error('guest conferences', e);
        return NextResponse.json({ error: 'Proxy failed' }, { status: 502 });
    }
}
