# Hosted Trading Journal — Design Spec

**Date:** 2026-08-18
**Owner:** ckreddy.thumma@gmail.com (single user)
**Status:** Approved for planning

## 1. Problem

The current journal (`journal.html`) is a single static file using browser
localStorage. Two problems:

1. **Must run locally.** It only works when the laptop is on and serving the
   file. The user wants to log trades from a phone anytime, via a private link.
2. **Averaging breaks P&L.** Each trade is one entry price × one exit price ×
   quantity. When shares bought together are sold in separate lots at different
   prices/times, a single-exit row cannot represent it, so the recorded P&L
   diverges from the real Groww P&L.

Also: the user does **not** want the summary/stats/coach sections. Just an
accurate log. Starting fresh from today — no migration of old data.

## 2. Goals

- Private, login-protected web app reachable from phone and laptop at a URL.
- Data in a hosted database, synced across devices, durable across cache clears.
- Position-based logging with **partial sells** and correct realized P&L.
- Groww Indian-equity **charges** computed per fill; P&L shown net (and gross).
- Reuse the existing **skeuomorphism + glassmorphism** visual language.
- **No** summary / stats / coaching screens.
- Free-tier hosting only (₹0/month).

## 3. Non-Goals

- Multi-user product, sharing, or public access.
- Importing existing localStorage trades.
- Analytics, equity curve, win-rate, coach.
- Real-time market data / live prices.
- Brokers other than Groww (rates are editable, but defaults are Groww equity).

## 4. Stack

- **Framework:** Next.js (App Router, React, TypeScript) on **Vercel** (Hobby, free).
- **Database:** **Neon Postgres** (free tier), accessed via a lightweight query
  layer (`@neondatabase/serverless` or Prisma — decided in plan).
- **Auth:** email + password, single account. Password hashed (bcrypt/argon2),
  session via signed HTTP-only cookie (JWT or iron-session). Email-backed
  password reset via **Resend** (free tier) magic reset link.
- **URL:** free `*.vercel.app` domain, private via login.

Free-tier note: Neon may cold-start after idle; first load after a long gap may
add ~1–2s. Acceptable for a personal journal.

## 5. Data Model

### `users`
Single row in practice, but modeled properly.
- `id` (uuid, pk)
- `email` (text, unique)
- `password_hash` (text)
- `reset_token` (text, nullable), `reset_expires` (timestamptz, nullable)
- `created_at`

### `positions`
One buy event = one position.
- `id` (uuid, pk)
- `user_id` (fk)
- `symbol` (text)
- `side` (enum: `long` | `short`)
- `product` (enum: `intraday` | `delivery`) — drives charge/STT rules
- `qty` (integer) — total shares in the entry
- `entry_price` (numeric)
- `entry_date` (date)
- `stop_loss` (numeric, nullable)
- `target` (numeric, nullable)
- `note` (text, nullable)
- `created_at`

### `fills` (sells / exits)
Zero or more exit fills against a position, added over time.
- `id` (uuid, pk)
- `position_id` (fk)
- `qty` (integer) — shares closed in this fill (≤ remaining)
- `price` (numeric)
- `fill_date` (date)
- `note` (text, nullable)
- `created_at`

**Remaining qty** = `position.qty − sum(fills.qty)`. Position is *open* while
remaining > 0, *closed* when 0. Over-selling is rejected server-side.

## 6. P&L & Charges

For a **long** position, realized P&L on the closed portion (per fill):
`(fill.price − entry_price) × fill.qty − charges`. For **short**, sign flips.
Gross = same without charges. Position P&L = sum over its fills.

### Groww equity charge model (defaults, editable in Settings)
Charges computed **per order/fill**. Rates stored in a `charge_settings` table
(or JSON) so the user can update them when Groww revises them.

Default rates (Indian equity, as configurable constants — verify at build time):
- **Brokerage:** min(₹20, 0.1% × turnover) per executed order (delivery &
  intraday). (Editable; some Groww delivery is ₹0 historically — user sets it.)
- **STT:**
  - Delivery: 0.1% on buy **and** sell turnover.
  - Intraday: 0.025% on **sell** turnover only.
- **Exchange transaction charge:** ~0.00297% of turnover (NSE; editable).
- **SEBI charges:** 0.0001% of turnover.
- **Stamp duty (buy side only):** delivery 0.015%, intraday 0.003%.
- **GST:** 18% on (brokerage + exchange txn + SEBI).
- **DP charge (delivery sell only):** flat ~₹13.5 + GST per scrip per sell day.

Entry-side charges are attributed to the position; exit-side charges to each
fill. Net P&L subtracts both. **Rates are defaults the user can edit** — the app
must not hard-lock them, since statutory rates drift.

## 7. Screens (no summary anywhere)

1. **Login / Reset** — email + password; "forgot password" → email reset link.
2. **Positions list** — grouped by `entry_date`, newest first. Each row:
   symbol, side/product badges, qty remaining vs total, net P&L (gross shown
   secondary). Open positions visually distinct from closed. Tap to expand →
   shows entry details, SL/target, note, and the list of sell fills.
3. **Add Position** — form: symbol, side, product, qty, entry price, date,
   optional SL, target, note. Mobile-first.
4. **Add Sell Fill** — from an open position: qty (≤ remaining), price, date,
   note. Shows live computed realized P&L (net + gross) before saving.
5. **Settings** — edit charge rates; change password.

### Visual language (reuse from `journal.html`)
Light committed theme. Key tokens to port verbatim:
- Palette: `--ink #2b3149`, `--muted #6a7189`, `--accent #3f6fd6`,
  `--profit #128a5c`, `--loss #cf3b3b`, ground gradient background.
- Glass surfaces: `linear-gradient(158deg, rgba(255,255,255,.74), rgba(255,255,255,.40))`
  with `backdrop-filter: blur(16px) saturate(1.35)` and white glass border.
- Skeuomorphic shadows: `--raise`, `--raise-sm`, `--inset`; glossy gradient
  buttons with inset highlights; segmented nav with inset track.
- Mono tabular-nums for all numbers; radius 18px.

## 8. API (Next.js route handlers)

- `POST /api/auth/login`, `POST /api/auth/logout`, `POST /api/auth/reset-request`,
  `POST /api/auth/reset-confirm`.
- `GET /api/positions` (list with computed remaining + P&L), `POST /api/positions`,
  `PATCH /api/positions/:id`, `DELETE /api/positions/:id`.
- `POST /api/positions/:id/fills`, `DELETE /api/fills/:id`.
- `GET/PUT /api/settings` (charge rates, password change).

All routes require a valid session cookie except auth/login/reset. P&L and
charge math run **server-side** (single source of truth); client displays only.

## 9. Error Handling

- Over-sell (fill qty > remaining) → 422 with clear message.
- Auth failures → generic message (no user enumeration on reset).
- DB cold-start/timeout → retry once, then friendly error toast.
- Validation: positive qty/prices, valid dates, symbol required.

## 10. Testing

- Unit: P&L + Groww charge engine (delivery vs intraday, long vs short, partial
  fills, multi-fill sums) — table-driven against hand-computed expected values.
- Unit: remaining-qty / over-sell guard.
- Integration: auth flow, position + fill CRUD against a test DB.
- Manual: mobile layout pass on the glass/skeuo UI.

## 11. Deployment

- Provision Neon DB, set `DATABASE_URL`, `SESSION_SECRET`, `RESEND_API_KEY` as
  Vercel env vars. Run schema migration. Deploy via Vercel. Create the single
  user account. Hand the user the `*.vercel.app` URL.

## 12. Open Items (resolve in plan)

- Prisma vs raw `@neondatabase/serverless` (lean → likely raw SQL).
- Exact current Groww statutory rates as seed defaults (verify at build time).
- iron-session vs hand-rolled JWT cookie.
