import { NextRequest, NextResponse } from 'next/server';
import { getSafeBackendBaseUrl } from '@/lib/safe-backend-url';
import { verifyFirebaseIdToken } from '@/lib/verify-firebase-id-token';

const MAX_UPLOAD_BYTES = 6 * 1024 * 1024;
const ALLOWED_MIME_PREFIXES = ['image/jpeg', 'image/png', 'image/webp'];

function readBearerToken(req: NextRequest): string | null {
  const authHeader = req.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return token || null;
}

/**
 * Shared Next.js BFF proxy for BookAddis camera document & card-front scans.
 * Verifies the Firebase token and forwards multipart image bytes strictly in memory.
 */
export async function proxyScannerUpload(
  request: NextRequest,
  endpoint: 'identity' = 'identity',
): Promise<NextResponse> {
  const idToken = readBearerToken(request);
  if (!idToken) {
    return NextResponse.json(
      { error: 'Authentication required before scanning.' },
      { status: 401 },
    );
  }

  try {
    await verifyFirebaseIdToken(idToken);
  } catch {
    return NextResponse.json(
      { error: 'Session expired. Please sign in or refresh and try again.' },
      { status: 401 },
    );
  }

  let incoming: FormData;
  try {
    incoming = await request.formData();
  } catch {
    return NextResponse.json(
      { error: 'Invalid multipart upload.' },
      { status: 400 },
    );
  }

  const file = incoming.get('file');
  if (!(file instanceof Blob) || file.size <= 0) {
    return NextResponse.json(
      { error: 'Camera image file is required.' },
      { status: 400 },
    );
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: 'Captured image exceeds 6 MB limit.' },
      { status: 413 },
    );
  }
  const mime = (file.type || '').toLowerCase();
  if (mime && mime !== 'application/octet-stream' && !ALLOWED_MIME_PREFIXES.includes(mime)) {
    return NextResponse.json(
      { error: 'Only JPEG, PNG, and WebP images are supported.' },
      { status: 415 },
    );
  }

  const outbound = new FormData();
  const filename =
    file instanceof File && file.name ? file.name : 'capture.jpg';
  outbound.append('file', file, filename);

  const hint = incoming.get('hint');
  if (
    endpoint === 'identity' &&
    typeof hint === 'string' &&
    (hint === 'passport' || hint === 'national_id' || hint === 'residence_id')
  ) {
    outbound.append('hint', hint);
  }

  try {
    const upstream = await fetch(
      `${getSafeBackendBaseUrl()}/api/v1/scanner/${endpoint}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
        body: outbound,
        signal: AbortSignal.timeout(15000),
      },
    );

    const payload = await upstream.json().catch(() => ({}));
    return NextResponse.json(payload, { status: upstream.status });
  } catch {
    return NextResponse.json(
      {
        error:
          'Scanner service is temporarily unavailable. Please enter your details manually.',
      },
      { status: 503 },
    );
  }
}
