import { NextRequest } from 'next/server';
import { proxyScannerUpload } from '@/lib/scanner-bff';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  return proxyScannerUpload(request, 'identity');
}
