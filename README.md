# Finance Tracker

A private personal finance tracker built with Next.js (App Router), Better Auth,
Prisma, PostgreSQL, Tailwind + shadcn-style components, and Recharts.

## Features
- Email/password auth (Better Auth) with route protection
- Add / delete / edit transactions via Server Actions
- Income & expense categorization with default + custom categories
- Dashboard: monthly income/expense/net summary and spending-by-category chart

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
  actions/                     Server Actions (transactions, categories)
  login, signup                Auth pages (use the Better Auth client)
  dashboard/                   Protected dashboard + components
lib/
  auth.ts                      Better Auth server instance
  auth-client.ts               Better Auth React client
  prisma.ts                    Prisma client singleton
  utils.ts                     cn() + currency formatting
middleware.ts                  Optimistic route protection
prisma/
  schema.prisma                DB schema (auth models + app models)
  seed.ts                      Seeds the 6 default categories
```

## Security notes baked in
- Every Server Action re-verifies the session server-side (middleware is only an
  optimistic cookie check, never the real authorization layer).
- Edit/delete use a `userId` constraint in the `where` clause, so it is
  impossible to modify another user's rows.
- Category IDs from the client are checked for ownership before use (prevents IDOR).
- Money is stored as `Decimal(12,2)`, never a float.

## Deploying to Vercel
1. Push to GitHub and import the repo in Vercel.
2. Add all env vars from `.env` in the Vercel project settings. Set
   `BETTER_AUTH_URL` to your production domain.
3. The `build` script runs `prisma migrate deploy` automatically.

## Default categories
Rent, Groceries, Food, Hobbies, Utilities, Transport — added by `npm run db:seed`.
Custom categories are created per-user via the `createCategory` action.

## Notes on currency
Transactions store a `currency` field (defaults to `SEK`). The current dashboard
assumes a single currency for display. If you track two currencies during your
move, either show per-currency totals or add an FX rate per transaction before
summing — don't mix currencies in one total.
