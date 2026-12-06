import { NextResponse } from 'next/server';
import {
    forwardAdminProductsRequest,
    isValidProductKind,
} from '@/lib/admin-products-proxy';

export const dynamic = 'force-dynamic';

export async function GET(
    req: Request,
    { params }: { params: Promise<{ kind: string }> },
) {
    const { kind } = await params;
    if (!isValidProductKind(kind)) {
        return NextResponse.json({ error: 'Invalid product kind' }, { status: 400 });
    }
    return forwardAdminProductsRequest(req, kind, 'GET');
}

export async function POST(
    req: Request,
    { params }: { params: Promise<{ kind: string }> },
) {
    const { kind } = await params;
    if (!isValidProductKind(kind)) {
        return NextResponse.json({ error: 'Invalid product kind' }, { status: 400 });
    }
    return forwardAdminProductsRequest(req, kind, 'POST');
}
