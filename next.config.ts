import type { NextConfig } from "next";

const MPGS_GATEWAY_ORIGINS = [
  "https://test-gateway.mastercard.com",
  "https://gateway.mastercard.com",
  "https://ap-gateway.mastercard.com",
  "https://eu-gateway.mastercard.com",
  "https://na-gateway.mastercard.com",
];

function resolveMpgsGatewayOrigins(): string[] {
  const origins = new Set(MPGS_GATEWAY_ORIGINS);
  const fromEnv = process.env.NEXT_PUBLIC_MPGS_GATEWAY_HOST?.trim().replace(/\/$/, "");
  if (fromEnv?.startsWith("https://")) {
    try {
      const host = new URL(fromEnv).hostname.toLowerCase();
      const allowed = [
        "test-gateway.mastercard.com",
        "gateway.mastercard.com",
        "ap-gateway.mastercard.com",
        "eu-gateway.mastercard.com",
        "na-gateway.mastercard.com",
      ];
      if (allowed.includes(host)) origins.add(fromEnv);
    } catch {
      /* ignore */
    }
  }
  return [...origins];
}

/** Firebase Google/email auth and Google OAuth use hidden iframes  must be in frame-src. */
function resolveFirebaseAuthFrameOrigins(): string[] {
  const origins = new Set([
    "https://accounts.google.com",
    "https://*.firebaseapp.com",
    "https://*.web.app",
  ]);
  const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim();
  if (authDomain) {
    origins.add(`https://${authDomain}`);
  }
  return [...origins];
}

/**
 * Mitigates XSS impact on first-party cookies (including Stripe Radar cookies, which
 * cannot be HttpOnly because Stripe.js must read them).
 */
function buildContentSecurityPolicy(isDev: boolean): string {
  const mpgsOrigins = resolveMpgsGatewayOrigins();
  const mpgsScript = mpgsOrigins.join(" ");
  const firebaseFrames = resolveFirebaseAuthFrameOrigins().join(" ");
  const scriptSrc = isDev
    ? `script-src 'self' 'unsafe-eval' 'unsafe-inline' https://js.stripe.com https://www.google.com https://www.gstatic.com https://apis.google.com https://www.googletagmanager.com https://www.recaptcha.net ${mpgsScript}`
    : `script-src 'self' 'unsafe-inline' https://js.stripe.com https://www.google.com https://www.gstatic.com https://apis.google.com https://www.googletagmanager.com https://www.recaptcha.net ${mpgsScript}`;

  const parts = [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    // Dev Strapi serves http://127.0.0.1:1337  https:-only img-src blocks local uploads.
    isDev
      ? "img-src 'self' data: blob: https: http://127.0.0.1:1337 http://localhost:1337"
      : "img-src 'self' data: blob: https:",
    isDev
      ? `connect-src 'self' http://127.0.0.1:1337 http://localhost:1337 http://127.0.0.1:4000 http://localhost:4000 https://api-prod.bookaddis.com https://api.bookaddis.com https://cms-prod.bookaddis.com https://cms.bookaddis.com https://api.stripe.com https://m.stripe.network https://*.stripe.com https://*.googleapis.com https://*.gstatic.com https://www.google.com https://www.google-analytics.com https://www.googletagmanager.com https://firebase.googleapis.com https://securetoken.googleapis.com https://identitytoolkit.googleapis.com https://firestore.googleapis.com https://firebaseinstallations.googleapis.com https://www.recaptcha.net wss://*.firebaseio.com https://*.firebaseio.com wss://*.googleapis.com ${mpgsScript}`
      : `connect-src 'self' https://api-prod.bookaddis.com https://api.bookaddis.com https://cms-prod.bookaddis.com https://cms.bookaddis.com https://api.stripe.com https://m.stripe.network https://*.stripe.com https://*.googleapis.com https://*.gstatic.com https://www.google.com https://www.google-analytics.com https://www.googletagmanager.com https://firebase.googleapis.com https://securetoken.googleapis.com https://identitytoolkit.googleapis.com https://firestore.googleapis.com https://firebaseinstallations.googleapis.com https://www.recaptcha.net wss://*.firebaseio.com https://*.firebaseio.com wss://*.googleapis.com ${mpgsScript}`,
    `frame-src 'self' https://js.stripe.com https://hooks.stripe.com https://www.google.com https://www.recaptcha.net https://recaptcha.google.com ${firebaseFrames} ${mpgsScript}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://checkout.stripe.com",
    "frame-ancestors 'self'",
  ];
  if (!isDev) {
    parts.push("upgrade-insecure-requests");
  }
  return parts.join("; ");
}

/**
 * `next build` (Firebase hosting deploy) still loads `.env.local`, which often
 * points Strapi at http://127.0.0.1:1337. That gets baked into NEXT_PUBLIC_* and
 * breaks bookaddis.com (CSP https-only + Cloud Run cannot fetch localhost).
 */
function productionPublicEnv(): Record<string, string> {
  const localOrigin = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/i;
  const isProdBuild =
    process.env.NEXT_PHASE === 'phase-production-build' ||
    process.env.NODE_ENV === 'production';
  if (!isProdBuild) return {};

  const strapi = (process.env.NEXT_PUBLIC_STRAPI_URL || process.env.STRAPI_URL || '').trim();
  const cms =
    !strapi || localOrigin.test(strapi)
      ? 'https://cms-prod.bookaddis.com'
      : strapi.replace(/\/$/, '');
  return {
    NEXT_PUBLIC_STRAPI_URL: cms,
    STRAPI_URL: cms,
  };
}

const nextConfig: NextConfig = {
  /** gRPC + native deps used by @google-cloud/recaptcha-enterprise */
  serverExternalPackages: ['@google-cloud/recaptcha-enterprise'],
  output: 'standalone',
  env: productionPublicEnv(),
  async headers() {
    const isDev = process.env.NODE_ENV !== 'production';
    const csp = buildContentSecurityPolicy(isDev);
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: csp },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          ...(isDev
            ? []
            : [
                {
                  key: 'Strict-Transport-Security',
                  value: 'max-age=63072000; includeSubDomains; preload',
                },
              ]),
          {
            key: 'Permissions-Policy',
            value: 'camera=(self), microphone=(), geolocation=(self)',
          },
        ],
      },
    ];
  },
  images: {
    // Local hero/logo assets are pre-compressed WebP. Remote Booking.com URLs are
    // downsized via optimizeHotelImageUrl. Keep optimizer off by default (Firebase
    // Hosting `/_next/image` has returned 400 for Unsplash/bstatic). Set
    // NEXT_PUBLIC_IMAGE_UNOPTIMIZED=false on Cloud Run to enable the optimizer.
    unoptimized: process.env.NEXT_PUBLIC_IMAGE_UNOPTIMIZED !== 'false',
    formats: ['image/webp', 'image/avif'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 60 * 60 * 24 * 7,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
      {
        protocol: 'https',
        hostname: '**.booking.com',
      },
      {
        protocol: 'https',
        hostname: '**.bstatic.com',
      },
      {
        protocol: 'https',
        hostname: 'cms-prod.bookaddis.com',
      },
      {
        protocol: 'https',
        hostname: 'cms.bookaddis.com',
      },
      {
        protocol: 'https',
        hostname: 'cms.flowaddis.com',
      },
      {
        protocol: 'http',
        hostname: '127.0.0.1',
        port: '1337',
      },
      {
        protocol: 'http',
        hostname: 'localhost',
        port: '1337',
      },
    ],
  },
};

export default nextConfig;
