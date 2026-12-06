import { NextResponse } from 'next/server';
import { fetchLiveEtbQuote } from '@/lib/currency-utils';

export const dynamic = 'force-dynamic';

/** Public proxy for live ETB/USD (Nest FX + live fallback). */
export async function GET() {
    const quote = await fetchLiveEtbQuote();
    return NextResponse.json(quote);
}
