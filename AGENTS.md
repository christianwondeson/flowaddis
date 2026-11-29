# FlowAddis (`flowaddis`) — Engineering Standards

## 1. Deployment & Topology Boundaries
- **Runtime:** Next.js 16 (App Router) deployed on **Firebase Hosting + Cloud Functions SSR** (`europe-west1`) via `npm run deploy:hosting` (`scripts/deploy-hosting.mjs`). Do not move frontend SSR onto the backend VPS unless explicitly requested.
- **Canonical Backend:** All NestJS API calls go exclusively to `BACKEND_URL` (`https://api-prod.bookaddis.com` -> `/home/amessa/Documents/flowaddis/Bookaddis-api`), and CMS calls to `STRAPI_URL` (`https://cms-prod.bookaddis.com`).
- **CRITICAL Git Guardrail:** **NEVER** stage or commit `firebase.json` when it carries deploy-time `frameworksBackend.environmentVariables` secrets. Only commit application files cleanly.

## 2. External Providers & Currency Invariants
- **RapidAPI (`booking-com.p.rapidapi.com`):** Both Hotels (`/v1/hotels/*`, `/v2/hotels/*`) and Flights (`/v1/flights/locations`, `/v1/flights/search`, `/v1/flights/offer-details`) use `API_CONFIG.RAPIDAPI_HOST = 'booking-com.p.rapidapi.com'` and `API_CONFIG.FLIGHTS_HOST = 'booking-com.p.rapidapi.com'`.
- **Direct Hotels vs RapidAPI Currency:** Direct properties stored in Postgres use **`ETB`** as source of truth (`formatHotelPrice` displays ETB without USD FX inflation); RapidAPI USD offers convert dynamically for local Ethiopian payment gateways via `/api/payments/quote-etb`.
- **No Silent Mock Fallbacks on Bookable Offers:** RapidAPI BFF routes (`/api/flights/search`, `/api/flights/detail`) must never fabricate prices or mock `selectionKey` tokens on upstream failure—return structured `{ code, message }` errors (e.g., `410 FLIGHT_OFFER_EXPIRED`, `503 RAPIDAPI_KEY_MISSING`, `502 UPSTREAM_ERROR`).
- **Timezones & Dates:** Send search dates via `formatDateLocal(...)` (never `.toISOString().split('T')[0]` on local midnight Dates) and preserve flight schedule wall-clock timestamps by slicing `HH:mm`.

## 3. Code Quality & Verification Gate
- Extract pure mappers/validators into `src/lib/` modules (`booking-com-v1.ts`, `offer-details.ts`, etc.) with zero `any` types and unit tests under Vitest.
- Share UI components cleanly across viewports (e.g., single sticky `FlightFilters` wrapper on `lg+` and inline collapsible panel `< lg` to prevent overlap).
- Before pushing or deploying any change:
  1. `npx eslint <touched files>`
  2. `npm run typecheck`
  3. `npm test`
  4. `npm run build`
