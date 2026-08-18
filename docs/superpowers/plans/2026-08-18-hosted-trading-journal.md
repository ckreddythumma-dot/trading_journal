# Hosted Trading Journal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a private, login-protected web app (phone + laptop) where the user logs stock positions with partial sells and sees Groww-accurate net P&L, deployed free to Vercel.

**Architecture:** Next.js (App Router, TypeScript) on Vercel with a Neon Postgres database. Positions hold the buy; sell "fills" are added over time; a server-side engine computes remaining quantity, realized P&L, and Groww Indian-equity charges. Auth is a single email+password account with a signed HTTP-only session cookie and email-based password reset. UI reuses the existing skeuomorphism + glassmorphism visual language. No summary/stats screens.

**Tech Stack:** Next.js 15 (App Router) · TypeScript · React · `@neondatabase/serverless` (raw SQL) · `bcryptjs` · `jose` (JWT cookie) · `resend` (password-reset email) · `zod` (validation) · Vitest (tests) · deployed on Vercel + Neon (both free tier).

**Spec:** `docs/superpowers/specs/2026-08-18-trading-journal-hosted-design.md`

## Global Constraints

- **Single user.** Model users properly but only one account exists in practice. No signup UI — the account is seeded during deployment.
- **Money math server-side only.** All P&L and charge calculations run on the server; the client only displays returned numbers. Use integer paise (₹×100) internally to avoid float drift; format to rupees at the edge.
- **No summary/stats/coach/equity-curve screens.** Ever. Just the log and accurate P&L (net + gross).
- **Charge rates are editable defaults**, stored per-user, never hard-locked. Seed with the verified Groww equity defaults below.
- **Groww equity charge seed defaults (verified 2026-08-18, all editable in Settings):**
  - Brokerage: **delivery = ₹0**; intraday = min(₹20, 0.05% × turnover) per order.
  - STT: delivery 0.10% buy + 0.10% sell; intraday 0.025% on **sell only**.
  - Exchange txn charge (NSE): delivery 0.00322%, intraday 0.00689% of turnover.
  - SEBI charges: 0.0001% of turnover.
  - Stamp duty (**buy side only**): delivery 0.015%, intraday 0.003% of turnover.
  - GST: 18% on (brokerage + exchange txn + SEBI + DP).
  - DP charge (**delivery sell only**): flat ₹18.50 per scrip per sell day (editable).
- **Visual tokens must match `journal.html` verbatim** (palette, glass surfaces, skeuomorphic shadows, mono tabular-nums, radius 18px).
- **Env vars (never commit):** `DATABASE_URL`, `SESSION_SECRET`, `RESEND_API_KEY`, `RESET_FROM_EMAIL`, `APP_URL`.

---

### Task 1: Project scaffold

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `.gitignore`, `.env.example`, `vitest.config.ts`, `app/layout.tsx`, `app/page.tsx`
- Test: `lib/__tests__/smoke.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: a runnable Next.js app and a working Vitest command (`npm test`).

- [ ] **Step 1: Create the Next.js app**

Run in the project root (it already contains `journal.html` and `docs/`):
```bash
npx create-next-app@latest . --typescript --app --no-tailwind --no-src-dir --eslint --use-npm --yes
```
If it refuses because the dir is non-empty, scaffold in a temp dir and copy files in, preserving `journal.html` and `docs/`.

- [ ] **Step 2: Add dependencies**

```bash
npm install @neondatabase/serverless bcryptjs jose resend zod
npm install -D vitest @types/bcryptjs
```

- [ ] **Step 3: Add test config and scripts**

`vitest.config.ts`:
```ts
import { defineConfig } from "vitest/config";
export default defineConfig({ test: { environment: "node", include: ["**/*.test.ts"] } });
```
Add to `package.json` scripts: `"test": "vitest run"`, `"test:watch": "vitest"`.

- [ ] **Step 4: Add `.env.example` and confirm `.gitignore` ignores `.env*`**

`.env.example`:
```
DATABASE_URL=
SESSION_SECRET=
RESEND_API_KEY=
RESET_FROM_EMAIL=journal@yourdomain.dev
APP_URL=http://localhost:3000
```
Ensure `.gitignore` contains `.env*` (keep `.env.example` with `!.env.example`).

- [ ] **Step 5: Write a smoke test**

`lib/__tests__/smoke.test.ts`:
```ts
import { expect, test } from "vitest";
test("test runner works", () => { expect(1 + 1).toBe(2); });
```

- [ ] **Step 6: Run tests and dev server**

Run: `npm test` → Expected: PASS. Run: `npm run dev` → Expected: app serves at localhost:3000.

- [ ] **Step 7: Commit**

```bash
git init
git add -A
git commit -m "chore: scaffold Next.js + Vitest project"
```

---

### Task 2: Money & rounding helpers

**Files:**
- Create: `lib/money.ts`
- Test: `lib/__tests__/money.test.ts`

**Interfaces:**
- Produces:
  - `toPaise(rupees: number): number` — rupees → integer paise, rounded.
  - `toRupees(paise: number): number` — paise → rupees (2dp number).
  - `roundPaise(paise: number): number` — round to nearest integer paise.
  - `formatINR(paise: number): string` — e.g. `-1,234.50` (no currency symbol; sign preserved).

- [ ] **Step 1: Write failing tests**

`lib/__tests__/money.test.ts`:
```ts
import { expect, test } from "vitest";
import { toPaise, toRupees, roundPaise, formatINR } from "../money";
test("toPaise rounds", () => { expect(toPaise(12.345)).toBe(1235); expect(toPaise(100)).toBe(10000); });
test("toRupees", () => { expect(toRupees(1235)).toBe(12.35); });
test("roundPaise", () => { expect(roundPaise(1234.6)).toBe(1235); });
test("formatINR groups and keeps sign", () => {
  expect(formatINR(123456)).toBe("1,234.56");
  expect(formatINR(-5000)).toBe("-50.00");
});
```

- [ ] **Step 2: Run → FAIL** (`npm test money`)

- [ ] **Step 3: Implement `lib/money.ts`**

```ts
export const toPaise = (rupees: number): number => Math.round(rupees * 100);
export const toRupees = (paise: number): number => Math.round(paise) / 100;
export const roundPaise = (paise: number): number => Math.round(paise);
export function formatINR(paise: number): string {
  const rupees = Math.round(paise) / 100;
  const sign = rupees < 0 ? "-" : "";
  const [whole, frac] = Math.abs(rupees).toFixed(2).split(".");
  // Indian grouping: last 3 digits, then pairs.
  const grouped = whole.replace(/\B(?=(\d{2})+(\d{3})(?!\d))/g, ",");
  return `${sign}${grouped}.${frac}`;
}
```

- [ ] **Step 4: Run → PASS**

- [ ] **Step 5: Commit** — `git commit -am "feat: money/paise helpers"`

---

### Task 3: Groww charge engine

**Files:**
- Create: `lib/charges.ts`
- Test: `lib/__tests__/charges.test.ts`

**Interfaces:**
- Consumes: `roundPaise` from `lib/money.ts`.
- Produces:
  - `type ChargeRates` — all rates as fractions/paise (see below).
  - `DEFAULT_RATES: ChargeRates` — the verified Groww seed defaults.
  - `type Product = "delivery" | "intraday"`.
  - `type Leg = "buy" | "sell"`.
  - `chargesForLeg(input: { turnoverPaise: number; product: Product; leg: Leg; rates: ChargeRates }): number` — total charges in paise for one order leg.

`ChargeRates` shape (all rate fields are fractions of turnover unless noted):
```ts
export type ChargeRates = {
  brokerageDeliveryFrac: number;   // 0
  brokerageIntradayFrac: number;   // 0.0005
  brokerageIntradayCapPaise: number; // 2000 (₹20)
  sttDeliveryFrac: number;         // 0.001  (both legs)
  sttIntradaySellFrac: number;     // 0.00025 (sell only)
  exchDeliveryFrac: number;        // 0.0000322
  exchIntradayFrac: number;        // 0.0000689
  sebiFrac: number;                // 0.000001
  stampDeliveryFrac: number;       // 0.00015 (buy only)
  stampIntradayFrac: number;       // 0.00003 (buy only)
  gstFrac: number;                 // 0.18
  dpDeliverySellPaise: number;     // 1850 (₹18.50 flat, delivery sell only)
};
```

- [ ] **Step 1: Write failing tests (hand-computed expectations)**

`lib/__tests__/charges.test.ts`:
```ts
import { expect, test } from "vitest";
import { DEFAULT_RATES, chargesForLeg } from "../charges";

// ₹1,00,000 turnover = 10,000,000 paise
const T = 10_000_000;

test("delivery buy: brokerage 0, STT 0.1%, exch, sebi, stamp 0.015%, +GST", () => {
  // brokerage 0; exch = 0.0000322*T = 322 paise; sebi = 0.000001*T = 10 paise
  // gst = 0.18*(0+322+10) = 59.76 -> 60 paise
  // stt = 0.001*T = 10000 paise; stamp(buy) = 0.00015*T = 1500 paise
  // total = 0 + 322 + 10 + 60 + 10000 + 1500 = 11892 paise
  expect(chargesForLeg({ turnoverPaise: T, product: "delivery", leg: "buy", rates: DEFAULT_RATES })).toBe(11892);
});

test("delivery sell: no stamp, STT 0.1%, +DP flat ₹18.50, GST incl DP", () => {
  // brokerage 0; exch 322; sebi 10; dp 1850
  // gst = 0.18*(0+322+10+1850) = 0.18*2182 = 392.76 -> 393
  // stt = 10000; stamp 0
  // total = 322 + 10 + 1850 + 393 + 10000 = 12575 paise
  expect(chargesForLeg({ turnoverPaise: T, product: "delivery", leg: "sell", rates: DEFAULT_RATES })).toBe(12575);
});

test("intraday buy: brokerage capped ₹20, no STT (buy), stamp 0.003%", () => {
  // brokerage = min(0.0005*T=5000, 2000) = 2000; exch = 0.0000689*T = 689; sebi 10
  // gst = 0.18*(2000+689+10) = 0.18*2699 = 485.82 -> 486
  // stt 0 (buy intraday); stamp(buy) = 0.00003*T = 300
  // total = 2000 + 689 + 10 + 486 + 0 + 300 = 3485 paise
  expect(chargesForLeg({ turnoverPaise: T, product: "intraday", leg: "buy", rates: DEFAULT_RATES })).toBe(3485);
});

test("intraday sell: STT 0.025% sell, no stamp, no DP", () => {
  // brokerage 2000; exch 689; sebi 10; gst = 0.18*(2000+689+10)=486
  // stt = 0.00025*T = 2500; stamp 0; dp 0
  // total = 2000 + 689 + 10 + 486 + 2500 = 5685 paise
  expect(chargesForLeg({ turnoverPaise: T, product: "intraday", leg: "sell", rates: DEFAULT_RATES })).toBe(5685);
});
```

- [ ] **Step 2: Run → FAIL**

- [ ] **Step 3: Implement `lib/charges.ts`**

```ts
import { roundPaise } from "./money";

export type Product = "delivery" | "intraday";
export type Leg = "buy" | "sell";

export type ChargeRates = {
  brokerageDeliveryFrac: number;
  brokerageIntradayFrac: number;
  brokerageIntradayCapPaise: number;
  sttDeliveryFrac: number;
  sttIntradaySellFrac: number;
  exchDeliveryFrac: number;
  exchIntradayFrac: number;
  sebiFrac: number;
  stampDeliveryFrac: number;
  stampIntradayFrac: number;
  gstFrac: number;
  dpDeliverySellPaise: number;
};

export const DEFAULT_RATES: ChargeRates = {
  brokerageDeliveryFrac: 0,
  brokerageIntradayFrac: 0.0005,
  brokerageIntradayCapPaise: 2000,
  sttDeliveryFrac: 0.001,
  sttIntradaySellFrac: 0.00025,
  exchDeliveryFrac: 0.0000322,
  exchIntradayFrac: 0.0000689,
  sebiFrac: 0.000001,
  stampDeliveryFrac: 0.00015,
  stampIntradayFrac: 0.00003,
  gstFrac: 0.18,
  dpDeliverySellPaise: 1850,
};

export function chargesForLeg(input: {
  turnoverPaise: number; product: Product; leg: Leg; rates: ChargeRates;
}): number {
  const { turnoverPaise: T, product, leg, rates: r } = input;
  const delivery = product === "delivery";

  const brokerage = delivery
    ? r.brokerageDeliveryFrac * T
    : Math.min(r.brokerageIntradayFrac * T, r.brokerageIntradayCapPaise);

  const stt = delivery
    ? r.sttDeliveryFrac * T
    : (leg === "sell" ? r.sttIntradaySellFrac * T : 0);

  const exch = (delivery ? r.exchDeliveryFrac : r.exchIntradayFrac) * T;
  const sebi = r.sebiFrac * T;
  const stamp = leg === "buy"
    ? (delivery ? r.stampDeliveryFrac : r.stampIntradayFrac) * T
    : 0;
  const dp = (delivery && leg === "sell") ? r.dpDeliverySellPaise : 0;
  const gst = r.gstFrac * (brokerage + exch + sebi + dp);

  return roundPaise(brokerage + stt + exch + sebi + stamp + dp + gst);
}
```

- [ ] **Step 4: Run → PASS**

- [ ] **Step 5: Commit** — `git commit -am "feat: Groww equity charge engine with verified defaults"`

---

### Task 4: P&L engine (partial fills)

**Files:**
- Create: `lib/pnl.ts`
- Test: `lib/__tests__/pnl.test.ts`

**Interfaces:**
- Consumes: `chargesForLeg`, `ChargeRates`, `Product` from `lib/charges.ts`.
- Produces:
  - `type Side = "long" | "short"`.
  - `type PositionInput = { side: Side; product: Product; qty: number; entryPricePaise: number }`.
  - `type FillInput = { qty: number; pricePaise: number }`.
  - `computePosition(pos: PositionInput, fills: FillInput[], rates: ChargeRates): PositionResult` where
    `PositionResult = { qtyTotal, qtySold, qtyRemaining, grossPaise, chargesPaise, netPaise, isOpen }`.
  - Throws `Error("oversold")` if `sum(fills.qty) > pos.qty`.

Rules: entry charge attributed on the full entry turnover once (`entryPrice × qty`). Each sell fill charged on its own turnover (`fill.price × fill.qty`). Gross per fill for **long** = `(fillPrice − entryPrice) × fillQty`; for **short** = `(entryPrice − fillPrice) × fillQty`. Net = gross − (proportional entry charge for the sold qty) − sell-fill charges.

- [ ] **Step 1: Write failing tests**

`lib/__tests__/pnl.test.ts`:
```ts
import { expect, test } from "vitest";
import { computePosition } from "../pnl";
import { DEFAULT_RATES } from "../charges";

test("long delivery, sold in two fills, remaining tracked", () => {
  // Buy 10 @ ₹100 (10000 paise). Sell 4 @ ₹110, 6 @ ₹120.
  const res = computePosition(
    { side: "long", product: "delivery", qty: 10, entryPricePaise: 10000 },
    [ { qty: 4, pricePaise: 11000 }, { qty: 6, pricePaise: 12000 } ],
    DEFAULT_RATES,
  );
  expect(res.qtyTotal).toBe(10);
  expect(res.qtySold).toBe(10);
  expect(res.qtyRemaining).toBe(0);
  expect(res.isOpen).toBe(false);
  // gross = (110-100)*4 + (120-100)*6 = 40 + 120 = ₹160 = 16000 paise
  expect(res.grossPaise).toBe(16000);
  // net = gross - charges; charges > 0
  expect(res.chargesPaise).toBeGreaterThan(0);
  expect(res.netPaise).toBe(16000 - res.chargesPaise);
});

test("short: profit when price falls", () => {
  const res = computePosition(
    { side: "short", product: "intraday", qty: 5, entryPricePaise: 20000 },
    [ { qty: 5, pricePaise: 18000 } ],
    DEFAULT_RATES,
  );
  // gross = (200-180)*5 = ₹100 = 10000 paise
  expect(res.grossPaise).toBe(10000);
  expect(res.qtyRemaining).toBe(0);
});

test("partial: only some sold stays open", () => {
  const res = computePosition(
    { side: "long", product: "delivery", qty: 10, entryPricePaise: 10000 },
    [ { qty: 3, pricePaise: 11000 } ],
    DEFAULT_RATES,
  );
  expect(res.qtyRemaining).toBe(7);
  expect(res.isOpen).toBe(true);
  expect(res.grossPaise).toBe(3000); // (110-100)*3
});

test("oversold throws", () => {
  expect(() => computePosition(
    { side: "long", product: "delivery", qty: 2, entryPricePaise: 10000 },
    [ { qty: 3, pricePaise: 11000 } ],
    DEFAULT_RATES,
  )).toThrow("oversold");
});
```

- [ ] **Step 2: Run → FAIL**

- [ ] **Step 3: Implement `lib/pnl.ts`**

```ts
import { chargesForLeg, ChargeRates, Product } from "./charges";
import { roundPaise } from "./money";

export type Side = "long" | "short";
export type PositionInput = { side: Side; product: Product; qty: number; entryPricePaise: number };
export type FillInput = { qty: number; pricePaise: number };
export type PositionResult = {
  qtyTotal: number; qtySold: number; qtyRemaining: number;
  grossPaise: number; chargesPaise: number; netPaise: number; isOpen: boolean;
};

export function computePosition(pos: PositionInput, fills: FillInput[], rates: ChargeRates): PositionResult {
  const qtySold = fills.reduce((s, f) => s + f.qty, 0);
  if (qtySold > pos.qty) throw new Error("oversold");

  let gross = 0;
  let charges = 0;

  // Entry charge is attributed proportionally to the sold quantity.
  const entryTurnoverFull = pos.entryPricePaise * pos.qty;
  const entryChargeFull = chargesForLeg({ turnoverPaise: entryTurnoverFull, product: pos.product, leg: "buy", rates });
  const entryChargeSold = pos.qty > 0 ? roundPaise(entryChargeFull * (qtySold / pos.qty)) : 0;
  charges += entryChargeSold;

  for (const f of fills) {
    const dir = pos.side === "long" ? 1 : -1;
    gross += dir * (f.pricePaise - pos.entryPricePaise) * f.qty;
    charges += chargesForLeg({ turnoverPaise: f.pricePaise * f.qty, product: pos.product, leg: "sell", rates });
  }

  const qtyRemaining = pos.qty - qtySold;
  return {
    qtyTotal: pos.qty, qtySold, qtyRemaining,
    grossPaise: roundPaise(gross),
    chargesPaise: roundPaise(charges),
    netPaise: roundPaise(gross - charges),
    isOpen: qtyRemaining > 0,
  };
}
```

- [ ] **Step 4: Run → PASS**

- [ ] **Step 5: Commit** — `git commit -am "feat: partial-fill P&L engine (net + gross)"`

---

### Task 5: Database schema & query layer

**Files:**
- Create: `lib/db.ts`, `db/schema.sql`, `db/seed-account.mjs`
- Test: `lib/__tests__/db.test.ts` (skipped if no `DATABASE_URL`)

**Interfaces:**
- Produces: `sql` — a tagged-template query function bound to `DATABASE_URL` (Neon serverless).

- [ ] **Step 1: Write `db/schema.sql`**

```sql
create extension if not exists "pgcrypto";

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  password_hash text not null,
  reset_token text,
  reset_expires timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists charge_settings (
  user_id uuid primary key references users(id) on delete cascade,
  rates jsonb not null
);

create table if not exists positions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  symbol text not null,
  side text not null check (side in ('long','short')),
  product text not null check (product in ('delivery','intraday')),
  qty integer not null check (qty > 0),
  entry_price_paise bigint not null check (entry_price_paise >= 0),
  entry_date date not null,
  stop_loss_paise bigint,
  target_paise bigint,
  note text,
  created_at timestamptz not null default now()
);

create table if not exists fills (
  id uuid primary key default gen_random_uuid(),
  position_id uuid not null references positions(id) on delete cascade,
  qty integer not null check (qty > 0),
  price_paise bigint not null check (price_paise >= 0),
  fill_date date not null,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists idx_positions_user on positions(user_id, entry_date desc);
create index if not exists idx_fills_position on fills(position_id);
```

- [ ] **Step 2: Implement `lib/db.ts`**

```ts
import { neon } from "@neondatabase/serverless";
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL not set");
export const sql = neon(process.env.DATABASE_URL);
```

- [ ] **Step 3: Write `db/seed-account.mjs`** (creates the single user + default rates)

```js
import { neon } from "@neondatabase/serverless";
import bcrypt from "bcryptjs";
const sql = neon(process.env.DATABASE_URL);
const email = process.argv[2], password = process.argv[3];
if (!email || !password) { console.error("usage: node db/seed-account.mjs <email> <password>"); process.exit(1); }
const hash = await bcrypt.hash(password, 10);
const rows = await sql`insert into users (email, password_hash) values (${email}, ${hash})
  on conflict (email) do update set password_hash = excluded.password_hash returning id`;
const userId = rows[0].id;
// DEFAULT_RATES mirrored here to avoid TS import in a plain .mjs seed:
const DEFAULT_RATES = { brokerageDeliveryFrac:0, brokerageIntradayFrac:0.0005, brokerageIntradayCapPaise:2000,
  sttDeliveryFrac:0.001, sttIntradaySellFrac:0.00025, exchDeliveryFrac:0.0000322, exchIntradayFrac:0.0000689,
  sebiFrac:0.000001, stampDeliveryFrac:0.00015, stampIntradayFrac:0.00003, gstFrac:0.18, dpDeliverySellPaise:1850 };
await sql`insert into charge_settings (user_id, rates) values (${userId}, ${JSON.stringify(DEFAULT_RATES)})
  on conflict (user_id) do nothing`;
console.log("seeded user", email, userId);
```

- [ ] **Step 4: Write a guarded db test**

`lib/__tests__/db.test.ts`:
```ts
import { expect, test } from "vitest";
const run = process.env.DATABASE_URL ? test : test.skip;
run("db connects and selects 1", async () => {
  const { sql } = await import("../db");
  const rows = await sql`select 1 as ok`;
  expect(rows[0].ok).toBe(1);
});
```

- [ ] **Step 5: Run tests** — `npm test` → Expected: PASS (db test SKIPPED locally without env). If you have a Neon URL, apply schema with `psql "$DATABASE_URL" -f db/schema.sql` first.

- [ ] **Step 6: Commit** — `git commit -am "feat: db schema, neon query layer, account seed script"`

---

### Task 6: Session & auth helpers

**Files:**
- Create: `lib/session.ts`, `lib/auth.ts`
- Test: `lib/__tests__/session.test.ts`

**Interfaces:**
- Produces:
  - `createSessionToken(userId: string): Promise<string>` — signed JWT (7-day exp) using `SESSION_SECRET`.
  - `verifySessionToken(token: string): Promise<string | null>` — returns userId or null.
  - `SESSION_COOKIE = "tj_session"`.
  - `lib/auth.ts`: `getUserIdFromCookies(): Promise<string | null>` (reads Next cookies), `verifyPassword(email, password): Promise<string | null>` (returns userId or null).

- [ ] **Step 1: Write failing test for token round-trip**

`lib/__tests__/session.test.ts`:
```ts
import { expect, test, beforeAll } from "vitest";
beforeAll(() => { process.env.SESSION_SECRET = "test-secret-test-secret-1234567890"; });
test("session token round-trips", async () => {
  const { createSessionToken, verifySessionToken } = await import("../session");
  const tok = await createSessionToken("user-123");
  expect(await verifySessionToken(tok)).toBe("user-123");
  expect(await verifySessionToken("garbage")).toBe(null);
});
```

- [ ] **Step 2: Run → FAIL**

- [ ] **Step 3: Implement `lib/session.ts`**

```ts
import { SignJWT, jwtVerify } from "jose";
export const SESSION_COOKIE = "tj_session";
const secret = () => new TextEncoder().encode(process.env.SESSION_SECRET!);
export async function createSessionToken(userId: string): Promise<string> {
  return new SignJWT({ uid: userId }).setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("7d").sign(secret());
}
export async function verifySessionToken(token: string): Promise<string | null> {
  try { const { payload } = await jwtVerify(token, secret()); return (payload.uid as string) ?? null; }
  catch { return null; }
}
```

- [ ] **Step 4: Implement `lib/auth.ts`**

```ts
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { sql } from "./db";
import { SESSION_COOKIE, verifySessionToken } from "./session";

export async function getUserIdFromCookies(): Promise<string | null> {
  const jar = await cookies();
  const tok = jar.get(SESSION_COOKIE)?.value;
  return tok ? verifySessionToken(tok) : null;
}
export async function verifyPassword(email: string, password: string): Promise<string | null> {
  const rows = await sql`select id, password_hash from users where email = ${email}`;
  if (!rows[0]) return null;
  const ok = await bcrypt.compare(password, rows[0].password_hash as string);
  return ok ? (rows[0].id as string) : null;
}
```

- [ ] **Step 5: Run → PASS** (session test; auth.ts is exercised via API integration later)

- [ ] **Step 6: Commit** — `git commit -am "feat: JWT session + password auth helpers"`

---

### Task 7: Auth API routes (login / logout)

**Files:**
- Create: `app/api/auth/login/route.ts`, `app/api/auth/logout/route.ts`
- Test: manual (documented curl) — integration covered once DB is provisioned.

**Interfaces:**
- Consumes: `verifyPassword`, `createSessionToken`, `SESSION_COOKIE`.
- Produces: `POST /api/auth/login {email,password}` → sets HTTP-only cookie; `POST /api/auth/logout` → clears it.

- [ ] **Step 1: Implement login route**

`app/api/auth/login/route.ts`:
```ts
import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyPassword } from "@/lib/auth";
import { createSessionToken, SESSION_COOKIE } from "@/lib/session";

const Body = z.object({ email: z.string().email(), password: z.string().min(1) });

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  const userId = await verifyPassword(parsed.data.email, parsed.data.password);
  if (!userId) return NextResponse.json({ error: "Wrong email or password" }, { status: 401 });
  const token = await createSessionToken(userId);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}
```

- [ ] **Step 2: Implement logout route**

`app/api/auth/logout/route.ts`:
```ts
import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/session";
export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 });
  return res;
}
```

- [ ] **Step 3: Verify build** — `npm run build` → Expected: compiles with no type errors.

- [ ] **Step 4: Commit** — `git commit -am "feat: login/logout API"`

---

### Task 8: Password reset via email (Resend)

**Files:**
- Create: `app/api/auth/reset-request/route.ts`, `app/api/auth/reset-confirm/route.ts`, `lib/email.ts`
- Test: `lib/__tests__/reset-token.test.ts`

**Interfaces:**
- Produces: `makeResetToken(): string` (random), `POST /api/auth/reset-request {email}` (always 200, emails link if user exists), `POST /api/auth/reset-confirm {token,password}` (sets new hash if token valid + unexpired).

- [ ] **Step 1: Write failing token test**

`lib/__tests__/reset-token.test.ts`:
```ts
import { expect, test } from "vitest";
import { makeResetToken } from "../email";
test("reset tokens are unique and long", () => {
  const a = makeResetToken(), b = makeResetToken();
  expect(a).not.toBe(b);
  expect(a.length).toBeGreaterThanOrEqual(32);
});
```

- [ ] **Step 2: Run → FAIL**

- [ ] **Step 3: Implement `lib/email.ts`**

```ts
import { randomBytes } from "crypto";
import { Resend } from "resend";
export const makeResetToken = (): string => randomBytes(24).toString("hex");
export async function sendResetEmail(to: string, link: string): Promise<void> {
  const resend = new Resend(process.env.RESEND_API_KEY!);
  await resend.emails.send({
    from: process.env.RESET_FROM_EMAIL!, to,
    subject: "Reset your Trading Journal password",
    text: `Reset your password: ${link}\nThis link expires in 1 hour. If you didn't request it, ignore this email.`,
  });
}
```

- [ ] **Step 4: Implement reset-request route**

`app/api/auth/reset-request/route.ts`:
```ts
import { NextResponse } from "next/server";
import { z } from "zod";
import { sql } from "@/lib/db";
import { makeResetToken, sendResetEmail } from "@/lib/email";

const Body = z.object({ email: z.string().email() });
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: true }); // no enumeration
  const token = makeResetToken();
  const expires = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const rows = await sql`update users set reset_token=${token}, reset_expires=${expires}
    where email=${parsed.data.email} returning id`;
  if (rows[0]) {
    await sendResetEmail(parsed.data.email, `${process.env.APP_URL}/reset?token=${token}`);
  }
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 5: Implement reset-confirm route**

`app/api/auth/reset-confirm/route.ts`:
```ts
import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { sql } from "@/lib/db";

const Body = z.object({ token: z.string().min(10), password: z.string().min(8) });
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  const hash = await bcrypt.hash(parsed.data.password, 10);
  const rows = await sql`update users set password_hash=${hash}, reset_token=null, reset_expires=null
    where reset_token=${parsed.data.token} and reset_expires > now() returning id`;
  if (!rows[0]) return NextResponse.json({ error: "Link expired or invalid" }, { status: 400 });
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 6: Run token test → PASS; `npm run build` → compiles**

- [ ] **Step 7: Commit** — `git commit -am "feat: email-backed password reset"`

---

### Task 9: Positions & fills API

**Files:**
- Create: `lib/repo.ts`, `app/api/positions/route.ts`, `app/api/positions/[id]/route.ts`, `app/api/positions/[id]/fills/route.ts`, `app/api/fills/[id]/route.ts`, `lib/rates.ts`
- Test: `lib/__tests__/repo-shape.test.ts` (pure mapper test; DB calls guarded)

**Interfaces:**
- Consumes: `sql`, `getUserIdFromCookies`, `computePosition`, `DEFAULT_RATES`.
- Produces:
  - `lib/rates.ts`: `getRates(userId): Promise<ChargeRates>` (reads `charge_settings`, falls back to `DEFAULT_RATES`).
  - `lib/repo.ts`: `listPositions(userId, rates)`, `createPosition(userId, input)`, `deletePosition(userId, id)`, `addFill(userId, positionId, input)`, `deleteFill(userId, fillId)`, plus `mapPositionRow` (pure) that shapes a row + fills + computed result into an API object.
  - API JSON shape per position: `{ id, symbol, side, product, qty, entryPrice, entryDate, stopLoss, target, note, fills: [...], qtyRemaining, grossRupees, netRupees, chargesRupees, isOpen }`.

- [ ] **Step 1: Implement `lib/rates.ts`**

```ts
import { sql } from "./db";
import { ChargeRates, DEFAULT_RATES } from "./charges";
export async function getRates(userId: string): Promise<ChargeRates> {
  const rows = await sql`select rates from charge_settings where user_id=${userId}`;
  return rows[0]?.rates ? { ...DEFAULT_RATES, ...(rows[0].rates as object) } : DEFAULT_RATES;
}
```

- [ ] **Step 2: Write failing pure-mapper test**

`lib/__tests__/repo-shape.test.ts`:
```ts
import { expect, test } from "vitest";
import { mapPositionRow } from "../repo";
import { DEFAULT_RATES } from "../charges";
test("mapPositionRow computes remaining + net/gross in rupees", () => {
  const row = { id: "p1", symbol: "TCS", side: "long", product: "delivery",
    qty: 10, entry_price_paise: 10000, entry_date: "2026-08-18",
    stop_loss_paise: null, target_paise: null, note: null };
  const fills = [{ id: "f1", qty: 4, price_paise: 11000, fill_date: "2026-08-18", note: null }];
  const out = mapPositionRow(row as any, fills as any, DEFAULT_RATES);
  expect(out.symbol).toBe("TCS");
  expect(out.qtyRemaining).toBe(6);
  expect(out.isOpen).toBe(true);
  expect(out.grossRupees).toBe(40); // (110-100)*4
  expect(out.entryPrice).toBe(100);
});
```

- [ ] **Step 3: Run → FAIL**

- [ ] **Step 4: Implement `lib/repo.ts`** (mapper pure; DB fns thin)

```ts
import { sql } from "./db";
import { ChargeRates } from "./charges";
import { computePosition, Side } from "./pnl";
import { toRupees, toPaise } from "./money";

type PosRow = { id: string; symbol: string; side: Side; product: "delivery" | "intraday";
  qty: number; entry_price_paise: number; entry_date: string;
  stop_loss_paise: number | null; target_paise: number | null; note: string | null };
type FillRow = { id: string; qty: number; price_paise: number; fill_date: string; note: string | null };

export function mapPositionRow(p: PosRow, fills: FillRow[], rates: ChargeRates) {
  const res = computePosition(
    { side: p.side, product: p.product, qty: p.qty, entryPricePaise: Number(p.entry_price_paise) },
    fills.map(f => ({ qty: f.qty, pricePaise: Number(f.price_paise) })), rates);
  return {
    id: p.id, symbol: p.symbol, side: p.side, product: p.product, qty: p.qty,
    entryPrice: toRupees(Number(p.entry_price_paise)), entryDate: p.entry_date,
    stopLoss: p.stop_loss_paise != null ? toRupees(Number(p.stop_loss_paise)) : null,
    target: p.target_paise != null ? toRupees(Number(p.target_paise)) : null,
    note: p.note,
    fills: fills.map(f => ({ id: f.id, qty: f.qty, price: toRupees(Number(f.price_paise)), date: f.fill_date, note: f.note })),
    qtyRemaining: res.qtyRemaining, isOpen: res.isOpen,
    grossRupees: toRupees(res.grossPaise), netRupees: toRupees(res.netPaise), chargesRupees: toRupees(res.chargesPaise),
  };
}

export async function listPositions(userId: string, rates: ChargeRates) {
  const positions = await sql`select * from positions where user_id=${userId} order by entry_date desc, created_at desc` as unknown as PosRow[];
  const out = [];
  for (const p of positions) {
    const fills = await sql`select * from fills where position_id=${p.id} order by fill_date, created_at` as unknown as FillRow[];
    out.push(mapPositionRow(p, fills, rates));
  }
  return out;
}

export async function createPosition(userId: string, i: {
  symbol: string; side: Side; product: "delivery" | "intraday"; qty: number;
  entryPrice: number; entryDate: string; stopLoss?: number | null; target?: number | null; note?: string | null;
}) {
  const rows = await sql`insert into positions
    (user_id, symbol, side, product, qty, entry_price_paise, entry_date, stop_loss_paise, target_paise, note)
    values (${userId}, ${i.symbol}, ${i.side}, ${i.product}, ${i.qty}, ${toPaise(i.entryPrice)}, ${i.entryDate},
      ${i.stopLoss != null ? toPaise(i.stopLoss) : null}, ${i.target != null ? toPaise(i.target) : null}, ${i.note ?? null})
    returning id`;
  return rows[0].id as string;
}

export async function deletePosition(userId: string, id: string) {
  await sql`delete from positions where id=${id} and user_id=${userId}`;
}

export async function addFill(userId: string, positionId: string, i: { qty: number; price: number; date: string; note?: string | null }) {
  const pos = await sql`select qty from positions where id=${positionId} and user_id=${userId}` as unknown as { qty: number }[];
  if (!pos[0]) throw new Error("not_found");
  const sold = await sql`select coalesce(sum(qty),0) as s from fills where position_id=${positionId}` as unknown as { s: number }[];
  if (Number(sold[0].s) + i.qty > pos[0].qty) throw new Error("oversold");
  await sql`insert into fills (position_id, qty, price_paise, fill_date, note)
    values (${positionId}, ${i.qty}, ${toPaise(i.price)}, ${i.date}, ${i.note ?? null})`;
}

export async function deleteFill(userId: string, fillId: string) {
  await sql`delete from fills f using positions p where f.id=${fillId} and f.position_id=p.id and p.user_id=${userId}`;
}
```

- [ ] **Step 5: Run mapper test → PASS**

- [ ] **Step 6: Implement the four route files**

`app/api/positions/route.ts` (GET list, POST create):
```ts
import { NextResponse } from "next/server";
import { z } from "zod";
import { getUserIdFromCookies } from "@/lib/auth";
import { getRates } from "@/lib/rates";
import { listPositions, createPosition } from "@/lib/repo";

export async function GET() {
  const uid = await getUserIdFromCookies();
  if (!uid) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const rates = await getRates(uid);
  return NextResponse.json({ positions: await listPositions(uid, rates) });
}

const Create = z.object({
  symbol: z.string().min(1).max(20), side: z.enum(["long", "short"]), product: z.enum(["delivery", "intraday"]),
  qty: z.number().int().positive(), entryPrice: z.number().nonnegative(), entryDate: z.string().min(8),
  stopLoss: z.number().nonnegative().nullable().optional(), target: z.number().nonnegative().nullable().optional(),
  note: z.string().max(500).nullable().optional(),
});
export async function POST(req: Request) {
  const uid = await getUserIdFromCookies();
  if (!uid) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = Create.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  const id = await createPosition(uid, { ...parsed.data, symbol: parsed.data.symbol.toUpperCase() });
  return NextResponse.json({ id });
}
```

`app/api/positions/[id]/route.ts` (DELETE):
```ts
import { NextResponse } from "next/server";
import { getUserIdFromCookies } from "@/lib/auth";
import { deletePosition } from "@/lib/repo";
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const uid = await getUserIdFromCookies();
  if (!uid) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  await deletePosition(uid, (await params).id);
  return NextResponse.json({ ok: true });
}
```

`app/api/positions/[id]/fills/route.ts` (POST add fill):
```ts
import { NextResponse } from "next/server";
import { z } from "zod";
import { getUserIdFromCookies } from "@/lib/auth";
import { addFill } from "@/lib/repo";
const Fill = z.object({ qty: z.number().int().positive(), price: z.number().nonnegative(), date: z.string().min(8), note: z.string().max(500).nullable().optional() });
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const uid = await getUserIdFromCookies();
  if (!uid) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = Fill.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  try { await addFill(uid, (await params).id, parsed.data); }
  catch (e) {
    const msg = (e as Error).message;
    if (msg === "oversold") return NextResponse.json({ error: "Sell quantity exceeds remaining shares" }, { status: 422 });
    if (msg === "not_found") return NextResponse.json({ error: "Position not found" }, { status: 404 });
    throw e;
  }
  return NextResponse.json({ ok: true });
}
```

`app/api/fills/[id]/route.ts` (DELETE):
```ts
import { NextResponse } from "next/server";
import { getUserIdFromCookies } from "@/lib/auth";
import { deleteFill } from "@/lib/repo";
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const uid = await getUserIdFromCookies();
  if (!uid) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  await deleteFill(uid, (await params).id);
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 7: `npm run build` → compiles; `npm test` → PASS**

- [ ] **Step 8: Commit** — `git commit -am "feat: positions + fills API with oversell guard"`

---

### Task 10: Settings API (rates + password change)

**Files:**
- Create: `app/api/settings/route.ts`
- Test: manual curl (documented).

**Interfaces:**
- Consumes: `getUserIdFromCookies`, `getRates`, `sql`, `DEFAULT_RATES`.
- Produces: `GET /api/settings` → `{ rates }`; `PUT /api/settings` → updates rates and/or password.

- [ ] **Step 1: Implement route**

`app/api/settings/route.ts`:
```ts
import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { getUserIdFromCookies } from "@/lib/auth";
import { getRates } from "@/lib/rates";
import { sql } from "@/lib/db";

export async function GET() {
  const uid = await getUserIdFromCookies();
  if (!uid) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json({ rates: await getRates(uid) });
}

const Body = z.object({
  rates: z.record(z.string(), z.number()).optional(),
  newPassword: z.string().min(8).optional(),
});
export async function PUT(req: Request) {
  const uid = await getUserIdFromCookies();
  if (!uid) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  if (parsed.data.rates) {
    await sql`insert into charge_settings (user_id, rates) values (${uid}, ${JSON.stringify(parsed.data.rates)})
      on conflict (user_id) do update set rates = excluded.rates`;
  }
  if (parsed.data.newPassword) {
    const hash = await bcrypt.hash(parsed.data.newPassword, 10);
    await sql`update users set password_hash=${hash} where id=${uid}`;
  }
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 2: `npm run build` → compiles**

- [ ] **Step 3: Commit** — `git commit -am "feat: settings API (rates + password change)"`

---

### Task 11: Route protection middleware

**Files:**
- Create: `middleware.ts`
- Test: manual.

**Interfaces:**
- Consumes: `verifySessionToken`, `SESSION_COOKIE`.
- Produces: redirects unauthenticated users hitting app pages (not `/login`, `/reset`, `/api/auth/*`) to `/login`.

- [ ] **Step 1: Implement `middleware.ts`**

```ts
import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";

const PUBLIC = ["/login", "/reset"];
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.some(p => pathname.startsWith(p)) || pathname.startsWith("/api/auth")) return NextResponse.next();
  const tok = req.cookies.get(SESSION_COOKIE)?.value;
  const uid = tok ? await verifySessionToken(tok) : null;
  if (!uid) {
    if (pathname.startsWith("/api")) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    return NextResponse.redirect(new URL("/login", req.url));
  }
  return NextResponse.next();
}
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
```

- [ ] **Step 2: `npm run build` → compiles**

- [ ] **Step 3: Commit** — `git commit -am "feat: auth middleware"`

---

### Task 12: Global styles (port skeuo + glass tokens)

**Files:**
- Create: `app/globals.css`
- Modify: `app/layout.tsx` (import globals, set metadata, wrap in `.wrap`)
- Test: visual (dev server).

**Interfaces:**
- Produces: CSS variables and base classes reused by all pages: `.wrap`, `.card`, `.nav`, `.nav-link`, `button`/`.primary`/`.ghost`/`.danger`/`.link`, `.num`, `.stat`, form controls, badges (`.badge-long`, `.badge-short`, `.badge-delivery`, `.badge-intraday`), `.pos`/`.neg` colors.

- [ ] **Step 1: Write `app/globals.css`** — copy the `:root` tokens and component rules verbatim from `journal.html` lines 3–160 (palette, `--glass`, `--raise`/`--inset`, buttons, `.card`, `.nav`, `.stat`, `.num`). Then add form-control styling consistent with the inset/glass look:

```css
:root{ /* paste palette + glass + shadow + mono/sans + radius tokens from journal.html */ }
*{box-sizing:border-box}
html{color-scheme:light}
body{margin:0;color:var(--ink);font-family:var(--sans);font-size:14px;line-height:1.5;
  -webkit-font-smoothing:antialiased;min-height:100vh;
  background:radial-gradient(1200px 700px at 12% -8%,#fdfefe 0%,rgba(253,254,254,0) 55%),
    radial-gradient(1000px 800px at 100% 0%,#dfe9fb 0%,rgba(223,233,251,0) 50%),
    linear-gradient(162deg,#f3f6fc 0%,#e4ecf6 52%,#dbe4f1 100%);background-attachment:fixed}
.wrap{max-width:720px;margin:0 auto;padding:20px 16px 96px}
.num{font-family:var(--mono);font-variant-numeric:tabular-nums}
.pos{color:var(--profit)} .neg{color:var(--loss)}
/* .card, .nav, .nav-link, button variants, .stat: paste from journal.html */
label{display:block;font-size:12px;color:var(--muted);font-weight:600;margin:0 0 5px}
input,select,textarea{width:100%;font-family:var(--sans);font-size:15px;color:var(--ink);
  padding:11px 12px;border-radius:12px;border:1px solid var(--border);
  background:linear-gradient(180deg,#f7f9fc,#eef2f8);box-shadow:var(--inset);}
input:focus,select:focus,textarea:focus{outline:2px solid var(--accent);outline-offset:1px}
.field{margin-bottom:14px}
.row2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.badge{display:inline-block;font-size:10.5px;font-weight:700;text-transform:uppercase;
  letter-spacing:.04em;padding:3px 8px;border-radius:8px;box-shadow:var(--raise-sm)}
.badge-long{color:var(--profit);background:rgba(18,138,92,.10)}
.badge-short{color:var(--loss);background:rgba(207,59,59,.10)}
.badge-delivery{color:var(--accent);background:var(--accent-dim)}
.badge-intraday{color:var(--warn);background:rgba(201,138,30,.12)}
```
Note the mobile-first `max-width:720px` on `.wrap` (single column) — this is a phone-first log, not the wide dashboard.

- [ ] **Step 2: Update `app/layout.tsx`**

```tsx
import "./globals.css";
export const metadata = { title: "Trading Journal" };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
```

- [ ] **Step 3: Verify** — `npm run dev`, load `/` → glass background renders.

- [ ] **Step 4: Commit** — `git commit -am "feat: port skeuomorphic + glass styles"`

---

### Task 13: Login & reset pages

**Files:**
- Create: `app/login/page.tsx`, `app/reset/page.tsx`
- Test: manual.

**Interfaces:**
- Consumes: `/api/auth/login`, `/api/auth/reset-request`, `/api/auth/reset-confirm`.
- Produces: client pages; on successful login redirect to `/`.

- [ ] **Step 1: Implement `app/login/page.tsx`** (client component)

```tsx
"use client";
import { useState } from "react";
export default function Login() {
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [err, setErr] = useState(""); const [mode, setMode] = useState<"login"|"forgot">("login");
  const [msg, setMsg] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setMsg("");
    if (mode === "forgot") {
      await fetch("/api/auth/reset-request", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email }) });
      setMsg("If that email exists, a reset link was sent."); return;
    }
    const r = await fetch("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }) });
    if (r.ok) window.location.href = "/"; else setErr((await r.json()).error ?? "Login failed");
  }
  return (
    <div className="wrap" style={{ maxWidth: 380, paddingTop: 60 }}>
      <div className="card">
        <h1 style={{ fontSize: 20, margin: "0 0 16px" }}>Trading Journal</h1>
        <form onSubmit={submit}>
          <div className="field"><label>Email</label>
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} required /></div>
          {mode === "login" && <div className="field"><label>Password</label>
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} required /></div>}
          {err && <p className="neg" style={{ fontSize: 13 }}>{err}</p>}
          {msg && <p style={{ fontSize: 13, color: "var(--profit)" }}>{msg}</p>}
          <button className="primary" style={{ width: "100%" }} type="submit">
            {mode === "login" ? "Log in" : "Send reset link"}</button>
        </form>
        <button className="link" onClick={() => { setMode(mode === "login" ? "forgot" : "login"); setErr(""); setMsg(""); }}>
          {mode === "login" ? "Forgot password?" : "Back to login"}</button>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Implement `app/reset/page.tsx`** (client; reads `?token=`)

```tsx
"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
export default function Reset() {
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState(""); const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    const r = await fetch("/api/auth/reset-confirm", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, password }) });
    if (r.ok) { setMsg("Password updated. You can log in now."); } else setErr((await r.json()).error ?? "Failed");
  }
  return (
    <div className="wrap" style={{ maxWidth: 380, paddingTop: 60 }}>
      <div className="card">
        <h1 style={{ fontSize: 20, margin: "0 0 16px" }}>Set a new password</h1>
        <form onSubmit={submit}>
          <div className="field"><label>New password (min 8 chars)</label>
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={8} /></div>
          {err && <p className="neg" style={{ fontSize: 13 }}>{err}</p>}
          {msg && <p style={{ fontSize: 13, color: "var(--profit)" }}>{msg} <a href="/login">Log in</a></p>}
          <button className="primary" style={{ width: "100%" }} type="submit">Update password</button>
        </form>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: `npm run build` → compiles**

- [ ] **Step 4: Commit** — `git commit -am "feat: login + reset pages"`

---

### Task 14: Positions list page (home)

**Files:**
- Create: `app/page.tsx`, `app/components/Nav.tsx`, `app/components/PositionCard.tsx`
- Modify: none.
- Test: manual against seeded data.

**Interfaces:**
- Consumes: `GET /api/positions`, `DELETE /api/positions/[id]`, `DELETE /api/fills/[id]`.
- Produces: home screen grouped by `entryDate`, newest first; each `PositionCard` shows symbol, side/product badges, `qtyRemaining/qty`, net P&L (large) + gross (secondary), expand to see entry details + fills; a "＋ Add sell" link per open position and delete controls.

- [ ] **Step 1: Implement `app/components/Nav.tsx`**

```tsx
import Link from "next/link";
export default function Nav({ active }: { active: "log" | "add" | "settings" }) {
  return (
    <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
      <div className="nav">
        <Link className={`nav-link ${active === "log" ? "active" : ""}`} href="/">Log</Link>
        <Link className={`nav-link ${active === "add" ? "active" : ""}`} href="/add">Add</Link>
        <Link className={`nav-link ${active === "settings" ? "active" : ""}`} href="/settings">Settings</Link>
      </div>
      <form action="/api/auth/logout" method="post" onSubmit={() => { setTimeout(() => (window.location.href = "/login"), 50); }}>
        <button className="link" type="submit">Log out</button>
      </form>
    </header>
  );
}
```
(If the inline `onSubmit` on a server component errors, make `Nav` a `"use client"` component — acceptable.)

- [ ] **Step 2: Implement `app/components/PositionCard.tsx`** (client)

```tsx
"use client";
import { useState } from "react";
type Fill = { id: string; qty: number; price: number; date: string; note: string | null };
export type Position = { id: string; symbol: string; side: "long"|"short"; product: "delivery"|"intraday";
  qty: number; entryPrice: number; entryDate: string; stopLoss: number|null; target: number|null; note: string|null;
  fills: Fill[]; qtyRemaining: number; isOpen: boolean; grossRupees: number; netRupees: number; chargesRupees: number };
const inr = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export default function PositionCard({ p, onChange }: { p: Position; onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const cls = p.netRupees > 0 ? "pos" : p.netRupees < 0 ? "neg" : "";
  async function del() { if (confirm(`Delete ${p.symbol} position?`)) { await fetch(`/api/positions/${p.id}`, { method: "DELETE" }); onChange(); } }
  async function delFill(id: string) { await fetch(`/api/fills/${id}`, { method: "DELETE" }); onChange(); }
  return (
    <div className="card" style={{ marginBottom: 12, padding: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }} onClick={() => setOpen(!open)}>
        <strong style={{ fontSize: 16 }}>{p.symbol}</strong>
        <span className={`badge badge-${p.side}`}>{p.side}</span>
        <span className={`badge badge-${p.product}`}>{p.product}</span>
        <span className="num" style={{ marginLeft: "auto", fontWeight: 700 }}>
          <span className={cls} style={{ fontSize: 16 }}>₹{inr(p.netRupees)}</span>
          <span style={{ color: "var(--faint)", fontSize: 11, marginLeft: 6 }}>gross ₹{inr(p.grossRupees)}</span>
        </span>
      </div>
      <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>
        {p.qtyRemaining > 0 ? `${p.qtyRemaining}/${p.qty} open` : `${p.qty} closed`} · entry ₹{inr(p.entryPrice)} · {p.entryDate}
      </div>
      {open && (
        <div style={{ marginTop: 10, borderTop: "1px solid var(--border)", paddingTop: 10 }}>
          {(p.stopLoss || p.target) && <div style={{ fontSize: 12, color: "var(--muted)" }}>
            {p.stopLoss ? `SL ₹${inr(p.stopLoss)}` : ""} {p.target ? `· Target ₹${inr(p.target)}` : ""}</div>}
          {p.note && <div style={{ fontSize: 13, margin: "6px 0" }}>{p.note}</div>}
          <div style={{ fontSize: 12, color: "var(--muted)", margin: "8px 0 4px" }}>Charges: ₹{inr(p.chargesRupees)}</div>
          {p.fills.map(f => (
            <div key={f.id} className="num" style={{ display: "flex", gap: 8, fontSize: 13, padding: "3px 0" }}>
              <span>Sold {f.qty} @ ₹{inr(f.price)}</span><span style={{ color: "var(--faint)" }}>{f.date}</span>
              <button className="danger" style={{ marginLeft: "auto" }} onClick={() => delFill(f.id)}>✕</button>
            </div>
          ))}
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            {p.isOpen && <a href={`/add-sell/${p.id}`}><button className="ghost">＋ Add sell</button></a>}
            <button className="danger" onClick={del} style={{ marginLeft: "auto" }}>Delete position</button>
          </div>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 3: Implement `app/page.tsx`** (client home that fetches + groups by date)

```tsx
"use client";
import { useEffect, useState } from "react";
import Nav from "./components/Nav";
import PositionCard, { Position } from "./components/PositionCard";
export default function Home() {
  const [positions, setPositions] = useState<Position[]>([]);
  const [loading, setLoading] = useState(true);
  async function load() {
    setLoading(true);
    const r = await fetch("/api/positions");
    if (r.status === 401) { window.location.href = "/login"; return; }
    setPositions((await r.json()).positions); setLoading(false);
  }
  useEffect(() => { load(); }, []);
  const groups = positions.reduce<Record<string, Position[]>>((acc, p) => {
    (acc[p.entryDate] ??= []).push(p); return acc; }, {});
  return (
    <div className="wrap">
      <Nav active="log" />
      {loading ? <p style={{ color: "var(--muted)" }}>Loading…</p>
        : positions.length === 0 ? <div className="card"><p style={{ color: "var(--muted)", margin: 0 }}>No trades yet. Tap <b>Add</b> to log your first position.</p></div>
        : Object.keys(groups).map(date => (
          <div key={date} style={{ marginBottom: 18 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: ".05em", margin: "0 0 8px 4px" }}>{date}</div>
            {groups[date].map(p => <PositionCard key={p.id} p={p} onChange={load} />)}
          </div>
        ))}
    </div>
  );
}
```

- [ ] **Step 4: Verify** — with a seeded DB and a position inserted, `/` renders grouped cards; expand works; delete works.

- [ ] **Step 5: Commit** — `git commit -am "feat: positions log home screen"`

---

### Task 15: Add-position & add-sell pages

**Files:**
- Create: `app/add/page.tsx`, `app/add-sell/[id]/page.tsx`
- Test: manual.

**Interfaces:**
- Consumes: `POST /api/positions`, `POST /api/positions/[id]/fills`, `GET /api/positions`.
- Produces: mobile forms; on success redirect to `/`.

- [ ] **Step 1: Implement `app/add/page.tsx`** (client form)

```tsx
"use client";
import { useState } from "react";
import Nav from "../components/Nav";
export default function Add() {
  const today = new Date().toISOString().slice(0, 10);
  const [f, setF] = useState({ symbol: "", side: "long", product: "delivery", qty: "", entryPrice: "", entryDate: today, stopLoss: "", target: "", note: "" });
  const [err, setErr] = useState("");
  const set = (k: string, v: string) => setF({ ...f, [k]: v });
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    const body = { symbol: f.symbol, side: f.side, product: f.product, qty: Number(f.qty), entryPrice: Number(f.entryPrice),
      entryDate: f.entryDate, stopLoss: f.stopLoss ? Number(f.stopLoss) : null, target: f.target ? Number(f.target) : null, note: f.note || null };
    const r = await fetch("/api/positions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (r.ok) window.location.href = "/"; else setErr((await r.json()).error ?? "Failed to save");
  }
  return (
    <div className="wrap"><Nav active="add" />
      <div className="card"><h2 style={{ marginTop: 0 }}>New position</h2>
        <form onSubmit={submit}>
          <div className="field"><label>Symbol</label><input value={f.symbol} onChange={e => set("symbol", e.target.value)} placeholder="e.g. TCS" required /></div>
          <div className="row2">
            <div className="field"><label>Side</label><select value={f.side} onChange={e => set("side", e.target.value)}><option value="long">Long (buy)</option><option value="short">Short (sell)</option></select></div>
            <div className="field"><label>Product</label><select value={f.product} onChange={e => set("product", e.target.value)}><option value="delivery">Delivery</option><option value="intraday">Intraday</option></select></div>
          </div>
          <div className="row2">
            <div className="field"><label>Quantity</label><input type="number" min="1" value={f.qty} onChange={e => set("qty", e.target.value)} required /></div>
            <div className="field"><label>Entry price ₹</label><input type="number" step="0.01" min="0" value={f.entryPrice} onChange={e => set("entryPrice", e.target.value)} required /></div>
          </div>
          <div className="field"><label>Entry date</label><input type="date" value={f.entryDate} onChange={e => set("entryDate", e.target.value)} required /></div>
          <div className="row2">
            <div className="field"><label>Stop-loss ₹ (optional)</label><input type="number" step="0.01" min="0" value={f.stopLoss} onChange={e => set("stopLoss", e.target.value)} /></div>
            <div className="field"><label>Target ₹ (optional)</label><input type="number" step="0.01" min="0" value={f.target} onChange={e => set("target", e.target.value)} /></div>
          </div>
          <div className="field"><label>Note (optional)</label><textarea rows={2} value={f.note} onChange={e => set("note", e.target.value)} /></div>
          {err && <p className="neg" style={{ fontSize: 13 }}>{err}</p>}
          <button className="primary" style={{ width: "100%" }} type="submit">Save position</button>
        </form>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Implement `app/add-sell/[id]/page.tsx`** (client; fetches the position to show remaining)

```tsx
"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Nav from "../../components/Nav";
import type { Position } from "../../components/PositionCard";
export default function AddSell() {
  const id = useParams().id as string;
  const today = new Date().toISOString().slice(0, 10);
  const [pos, setPos] = useState<Position | null>(null);
  const [f, setF] = useState({ qty: "", price: "", date: today, note: "" });
  const [err, setErr] = useState("");
  useEffect(() => { fetch("/api/positions").then(r => r.json()).then(d => setPos(d.positions.find((p: Position) => p.id === id) ?? null)); }, [id]);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    const r = await fetch(`/api/positions/${id}/fills`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ qty: Number(f.qty), price: Number(f.price), date: f.date, note: f.note || null }) });
    if (r.ok) window.location.href = "/"; else setErr((await r.json()).error ?? "Failed");
  }
  return (
    <div className="wrap"><Nav active="log" />
      <div className="card"><h2 style={{ marginTop: 0 }}>Add sell{pos ? ` · ${pos.symbol}` : ""}</h2>
        {pos && <p style={{ fontSize: 13, color: "var(--muted)", marginTop: 0 }}>{pos.qtyRemaining} of {pos.qty} shares remaining · entry ₹{pos.entryPrice}</p>}
        <form onSubmit={submit}>
          <div className="row2">
            <div className="field"><label>Quantity sold</label><input type="number" min="1" max={pos?.qtyRemaining} value={f.qty} onChange={e => setF({ ...f, qty: e.target.value })} required /></div>
            <div className="field"><label>Sell price ₹</label><input type="number" step="0.01" min="0" value={f.price} onChange={e => setF({ ...f, price: e.target.value })} required /></div>
          </div>
          <div className="field"><label>Sell date</label><input type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} required /></div>
          <div className="field"><label>Note (optional)</label><input value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></div>
          {err && <p className="neg" style={{ fontSize: 13 }}>{err}</p>}
          <button className="primary" style={{ width: "100%" }} type="submit">Record sell</button>
        </form>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: `npm run build` → compiles; manual: add a position, add two sells, confirm remaining + net P&L update on home**

- [ ] **Step 4: Commit** — `git commit -am "feat: add-position and add-sell forms"`

---

### Task 16: Settings page

**Files:**
- Create: `app/settings/page.tsx`
- Test: manual.

**Interfaces:**
- Consumes: `GET /api/settings`, `PUT /api/settings`.
- Produces: editable charge-rate fields (grouped, with a "reset to Groww defaults" note) + change-password field.

- [ ] **Step 1: Implement `app/settings/page.tsx`** (client)

```tsx
"use client";
import { useEffect, useState } from "react";
import Nav from "../components/Nav";
const LABELS: Record<string, string> = {
  brokerageDeliveryFrac: "Brokerage delivery (fraction)", brokerageIntradayFrac: "Brokerage intraday (fraction)",
  brokerageIntradayCapPaise: "Brokerage intraday cap (paise)", sttDeliveryFrac: "STT delivery (both legs)",
  sttIntradaySellFrac: "STT intraday (sell)", exchDeliveryFrac: "Exchange txn delivery", exchIntradayFrac: "Exchange txn intraday",
  sebiFrac: "SEBI charges", stampDeliveryFrac: "Stamp duty delivery (buy)", stampIntradayFrac: "Stamp duty intraday (buy)",
  gstFrac: "GST", dpDeliverySellPaise: "DP charge delivery sell (paise)",
};
export default function Settings() {
  const [rates, setRates] = useState<Record<string, number> | null>(null);
  const [pw, setPw] = useState(""); const [msg, setMsg] = useState("");
  useEffect(() => { fetch("/api/settings").then(r => r.json()).then(d => setRates(d.rates)); }, []);
  async function save(e: React.FormEvent) {
    e.preventDefault(); setMsg("");
    const body: { rates?: Record<string, number>; newPassword?: string } = { rates: rates! };
    if (pw) body.newPassword = pw;
    const r = await fetch("/api/settings", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    setMsg(r.ok ? "Saved." : "Save failed."); setPw("");
  }
  if (!rates) return <div className="wrap"><Nav active="settings" /><p style={{ color: "var(--muted)" }}>Loading…</p></div>;
  return (
    <div className="wrap"><Nav active="settings" />
      <div className="card"><h2 style={{ marginTop: 0 }}>Groww charge rates</h2>
        <p style={{ fontSize: 12, color: "var(--muted)", marginTop: 0 }}>Fractions are of turnover (0.001 = 0.1%). Defaults match Groww equity; edit if Groww revises them.</p>
        <form onSubmit={save}>
          {Object.keys(LABELS).map(k => (
            <div className="field" key={k}><label>{LABELS[k]}</label>
              <input type="number" step="any" value={rates[k]} onChange={e => setRates({ ...rates, [k]: Number(e.target.value) })} /></div>
          ))}
          <h2>Change password</h2>
          <div className="field"><label>New password (min 8, blank = keep current)</label>
            <input type="password" value={pw} onChange={e => setPw(e.target.value)} minLength={8} /></div>
          {msg && <p style={{ fontSize: 13, color: "var(--profit)" }}>{msg}</p>}
          <button className="primary" style={{ width: "100%" }} type="submit">Save settings</button>
        </form>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: `npm run build` → compiles; manual: change a rate, reload a position, confirm charges shift**

- [ ] **Step 3: Commit** — `git commit -am "feat: settings page (rates + password)"`

---

### Task 17: Deploy to Vercel + Neon

**Files:**
- Create: `README.md` (setup + deploy steps)
- Test: production smoke.

**Interfaces:** none (ops task).

- [ ] **Step 1: Provision Neon** — create a free Neon project, copy the pooled `DATABASE_URL`. Apply schema: `psql "$DATABASE_URL" -f db/schema.sql`.

- [ ] **Step 2: Provision Resend** — create a free account + API key; verify a sender (or use Resend's onboarding sandbox domain for `RESET_FROM_EMAIL`).

- [ ] **Step 3: Push to GitHub, import into Vercel.** Set env vars in Vercel: `DATABASE_URL`, `SESSION_SECRET` (`openssl rand -hex 32`), `RESEND_API_KEY`, `RESET_FROM_EMAIL`, `APP_URL` (the `*.vercel.app` URL).

- [ ] **Step 4: Deploy.** After first deploy, seed the account against the production DB:
```bash
DATABASE_URL="<neon url>" node db/seed-account.mjs ckreddy.thumma@gmail.com "<chosen password>"
```

- [ ] **Step 5: Production smoke** — open the `*.vercel.app` URL on the phone: log in, add a position, add two partial sells at different prices, confirm remaining qty and net P&L are correct and match a hand Groww calc; log out and confirm redirect to `/login`.

- [ ] **Step 6: Write `README.md`** documenting env vars, schema apply, seed command, and the "edit rates in Settings" note. Commit — `git commit -am "docs: deployment README"`.

---

## Self-Review

**Spec coverage:**
- Hosted, private, phone+laptop → Tasks 1, 7, 11, 17. ✓
- Cloud DB synced/durable → Task 5, 17. ✓
- Email+password login, email reset → Tasks 6, 7, 8, 13. ✓
- Partial sells + correct realized P&L → Tasks 4, 9, 14, 15. ✓
- Groww charges, net + gross, editable → Tasks 3, 10, 16; net+gross shown in Task 14. ✓
- Skeuo + glass UI reuse → Task 12 (+ every page). ✓
- No summary/stats → confirmed absent across all page tasks. ✓
- Fields: symbol, side, product, qty, entry, date, SL, target, note → Task 15 form + Task 5 schema. ✓
- Free tier → Task 17 uses Vercel/Neon/Resend free tiers. ✓

**Placeholder scan:** Task 12 instructs pasting palette tokens verbatim from `journal.html` (a real, specified source, not a TBD) and gives the full additive CSS; acceptable. No other placeholders.

**Type consistency:** `ChargeRates` fields consistent across Tasks 3/5-seed/10/16. `computePosition`/`PositionResult` consistent Tasks 4/9. `Position` API shape consistent Tasks 9/14/15/16. `SESSION_COOKIE`, `verifySessionToken`, `getUserIdFromCookies` consistent Tasks 6/7/11. Paise↔rupees boundary handled only in `money.ts`/`repo.ts`. ✓

**Sources for Groww rates (verified 2026-08-18):**
- https://www.chittorgarh.com/brokerage_charges/groww/173/
- https://papertradingapp.com/groww-brokerage-calculator/
