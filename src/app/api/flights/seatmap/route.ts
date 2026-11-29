import { NextResponse } from 'next/server';

/**
 * `booking-com.p.rapidapi.com/v1/flights/*` does not provide a seat-map endpoint.
 * Return a clean unsupported status without firing doomed 404 calls upstream.
 */
export async function GET(request: Request) {
    const { searchParams } = new URL(request.url);
    const offerToken = searchParams.get('offerToken');

    if (!offerToken) {
        return NextResponse.json({ error: 'offerToken is required' }, { status: 400 });
    }

    return NextResponse.json(
        {
            data: null,
            status: false,
            unsupported: true,
            message: 'Interactive seat selection is not available from this supplier before check-in.',
        },
        { status: 200 },
    );
}
