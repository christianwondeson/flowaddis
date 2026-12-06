import { NextResponse } from 'next/server';
import {
    forwardAdminProductsRequest,
    isValidProductKind,
} from '@/lib/admin-products-proxy';

export const dynamic = 'force-dynamic';

export async function PUT(
    req: Request,
    {
        params,
    }: { params: Promise<{ kind: string; hotelId: string; productId: string }> },
) {
    const { kind, hotelId, productId } = await params;
    if (!isValidProductKind(kind) || !hotelId || !productId) {
        return NextResponse.json({ error: 'Invalid request parameters' }, { status: 400 });
    }
    return forwardAdminProductsRequest(
        req,
        `${kind}/${encodeURIComponent(hotelId)}/${encodeURIComponent(productId)}`,
        'PUT',
    );
}

export async function DELETE(
    req: Request,
    {
        params,
    }: { params: Promise<{ kind: string; hotelId: string; productId: string }> },
) {
    const { kind, hotelId, productId } = await params;
    if (!isValidProductKind(kind) || !hotelId || !productId) {
        return NextResponse.json({ error: 'Invalid request parameters' }, { status: 400 });
    }
    return forwardAdminProductsRequest(
        req,
        `${kind}/${encodeURIComponent(hotelId)}/${encodeURIComponent(productId)}`,
        'DELETE',
    );
}
