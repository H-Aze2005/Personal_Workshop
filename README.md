# Finance Tracker

A private personal finance tracker built with Next.js (App Router), Better Auth,
Prisma, PostgreSQL, Tailwind + shadcn-style components, and Recharts.

## Features
- Email/password auth (Better Auth) with route protection
- Add / edit / delete transactions via Server Actions, with search, filtering and sorting
- Income & expense categorization with default + custom categories
- Per-category monthly budgets with progress bars and over-budget warnings
- Investments: holdings with live market quotes, portfolio value and profit/loss
- Savings goals with allocation against a derived savings pot
- Dashboard: income/expense/net summary, spending-by-category pie, and an
  income/expense/net trend chart over any period
- Period selector (this month, 3/6/12 months, YTD, all time, or a custom range)
  with chart granularity that adapts to the span
- Multi-currency: record in SEK or EUR, display in either, with live ECB rates

## Prerequisites
- Node.js 18.18+ (20 LTS recommended)
- A PostgreSQL database (Neon or Supabase free tier is fine)

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create your env file:
   ```bash
   cp .env.example .env
   ```
   Then fill in:
   - `DATABASE_URL` — pooled connection string from Neon/Supabase
   - `DIRECT_URL` — direct (non-pooled) string for migrations. If your provider
     gives only one string, set both to the same value OR delete the `directUrl`
     line from `prisma/schema.prisma`.
   - `BETTER_AUTH_SECRET` — generate with `openssl rand -base64 32`
   - `BETTER_AUTH_URL` — `http://localhost:3000` for local dev

3. Create the database schema and seed default categories:
   ```bash
   npx prisma migrate dev --name init
   npm run db:seed
   ```

4. Run it:
   ```bash
   npm run dev
   ```
   Open http://localhost:3000 — you'll be sent to /login. Create an account at /signup.

## Project structure
```
app/
  api/auth/[...all]/route.ts   Better Auth catch-all handler
  actions/                     Server Actions (transactions, categories,
                               budgets, holdings, goals)
  login, signup                Auth pages (use the Better Auth client)
  dashboard/                   Protected dashboard; loads + converts data
                               server-side, renders the tabbed UI
lib/
  auth.ts                      Better Auth server instance
  auth-client.ts               Better Auth React client
  prisma.ts                    Prisma client singleton
  fx.ts                        The FX authority — live rates + converters
  currency.ts                  Supported currencies + offline fallback rates
  market.ts                    Yahoo Finance quotes + symbol search
  period.ts                    Period presets, resolution, chart bucketing
  utils.ts                     cn() + currency formatting
middleware.ts                  Optimistic route protection
prisma/
  schema.prisma                DB schema (auth models + app models)
  seed.ts                      Seeds the 6 default categories
  seed-demo.ts                 Generates 12 months of demo transactions
```

## Security notes baked in
- Every Server Action re-verifies the session server-side (middleware is only an
  optimistic cookie check, never the real authorization layer).
- Edit/delete use a `userId` constraint in the `where` clause, so it is
  impossible to modify another user's rows.
- Category IDs from the client are checked for ownership before use (prevents IDOR).
- Money is stored as `Decimal(12,2)`, never a float.

> **Before deploying publicly:** signup is open to anyone who can reach the URL and
> `emailVerified` is never enforced. Add an allowlist or disable public signup.

## Deploying to Vercel
1. Push to GitHub and import the repo in Vercel.
2. Add all env vars from `.env` in the Vercel project settings. Set
   `BETTER_AUTH_URL` to your production domain.
3. The `build` script runs `prisma migrate deploy` automatically.

## Default categories
Rent, Groceries, Food, Hobbies, Utilities, Transport — added by `npm run db:seed`.
Custom categories are created per-user via the `createCategory` action.

## Notes on currency
Transactions store a `currency` field (defaults to `SEK`) and a `fxRateToSek` rate
frozen at write time, so a past month keeps the value it had rather than re-valuing
as rates move. `lib/fx.ts` is the single source of exchange rates for the whole app
— live ECB reference rates via [Frankfurter](https://frankfurter.dev), cached daily,
falling back to a static table only if the provider is unreachable.

All conversion happens **server-side** before data reaches client components, so
mixed currencies are never summed raw and cash and investments can never disagree
about what a euro is worth. Use the SEK/EUR toggle in the header to switch display
currency; the original amount is always shown alongside when it differs.

## Project audit
`PROJECT_AUDIT.md` contains a full technical and UX audit — feature inventory,
open findings with severities, and a prioritised roadmap.
