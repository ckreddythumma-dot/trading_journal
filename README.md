# Trading Journal

A private, login-protected web app (phone + laptop) to log stock positions with
partial sells and see Groww-accurate net + gross P&L. Built with Next.js (App
Router) on Vercel, backed by Neon Postgres.

Single-user by design: one account, seeded during deployment. No signup UI, no
summary/stats screens — just the log and accurate P&L.

## Stack

Next.js 15 · TypeScript · `@neondatabase/serverless` (raw SQL) · `bcryptjs` ·
`jose` (JWT session cookie) · `resend` (password-reset email) · `zod` · Vitest.

## Environment variables

Never commit these. Copy `.env.example` to `.env.local` for local dev and set
the same keys in the Vercel project settings.

| Var | Purpose |
| --- | --- |
| `DATABASE_URL` | Neon pooled connection string |
| `SESSION_SECRET` | JWT signing secret (`openssl rand -hex 32`) |
| `RESEND_API_KEY` | Resend API key for password-reset email |
| `RESET_FROM_EMAIL` | Verified sender address for reset email |
| `APP_URL` | Public app URL (used in reset links), e.g. the `*.vercel.app` URL |

## Local development

```bash
npm install
npm test          # unit tests (money, charges, P&L, session, reset token)
npm run dev       # http://localhost:3000
```

The DB test is skipped unless `DATABASE_URL` is set.

## Database setup

Apply the schema to your Neon database, then seed the single account:

```bash
psql "$DATABASE_URL" -f db/schema.sql
node db/seed-account.mjs you@example.com "<chosen password>"
```

Re-running the seed with the same email updates the password (upsert).

## Deploy (Vercel + Neon + Resend)

1. **Neon** — create a free project, copy the pooled `DATABASE_URL`, apply
   `db/schema.sql` (above).
2. **Resend** — create a free account + API key; verify a sender (or use the
   Resend onboarding sandbox domain for `RESET_FROM_EMAIL`).
3. **Vercel** — push to GitHub, import the repo, set all five env vars
   (use the `*.vercel.app` URL for `APP_URL`), and deploy.
4. **Seed** the account against the production `DATABASE_URL` (above).
5. **Smoke test** — on the phone: log in, add a position, add two partial sells
   at different prices, confirm remaining qty and net P&L match a hand Groww
   calc; log out and confirm redirect to `/login`.

## Charge rates

The Groww equity charge defaults (verified 2026-08-18) are seeded per-user and
fully editable in **Settings** — nothing is hard-locked. If Groww revises a rate,
edit it there and existing positions recompute on next load.
