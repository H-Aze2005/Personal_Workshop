# CLAUDE.md

Project memory for the **Finance Tracker** — a private personal-finance app.
Built to manage money tactically around a move to Stockholm for a Master's degree.

---

## What this is

A single-user-focused personal finance tracker: log income and expenses, tag them
with categories, and see a monthly dashboard (income / expenses / net + spending by
category). Auth keeps each user's financial data fully private.

## Tech stack

- **Framework:** Next.js (App Router), TypeScript
- **Styling:** Tailwind CSS + shadcn-style UI components (hand-written into `components/ui/`)
- **Auth:** Better Auth (`better-auth`, `better-auth/next-js`), email + password
- **ORM:** Prisma
- **Database:** PostgreSQL — local via Docker, Neon/Supabase in production
- **Charts:** Recharts
- **Deploy target:** Vercel (not deployed yet)

## Commands

```bash
docker compose up -d            # start local Postgres (required before db commands)
npm run dev                     # dev server on http://localhost:3000
npx prisma migrate dev          # create/apply a migration after schema changes
npm run db:seed                 # seed the 6 default categories
npm run db:studio               # open Prisma Studio to inspect data
npm run build                   # prod build (runs prisma generate + migrate deploy)
```

After editing `prisma/schema.prisma`, always run `npx prisma migrate dev --name <change>`
then `npx prisma generate` (migrate runs generate automatically in dev).

## Local environment

Postgres runs in Docker (`docker-compose.yml` at project root). Local Postgres has
no connection pooler, so `DATABASE_URL` and `DIRECT_URL` are identical locally:

```
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/finance_tracker"
DIRECT_URL="postgresql://postgres:postgres@localhost:5432/finance_tracker"
BETTER_AUTH_SECRET="<openssl rand -base64 32>"
BETTER_AUTH_URL="http://localhost:3000"
```

`.env` is gitignored. `.env.example` documents the required vars.
In production (Neon), `DATABASE_URL` is the **pooled** string (`-pooler` in host) and
`DIRECT_URL` is the direct one (no `-pooler`); the latter is what migrations use.

## Directory map

```
app/
  api/auth/[...all]/route.ts   Better Auth catch-all handler (toNextJsHandler)
  actions/
    transactions.ts            add / update / delete transaction Server Actions
    categories.ts              createCategory Server Action
  login/, signup/              auth pages (Better Auth React client)
  dashboard/
    page.tsx                   protected; loads data server-side, renders dashboard
    _components/               form, list, summary cards, chart, sign-out
lib/
  auth.ts                      Better Auth server instance
  auth-client.ts               Better Auth React client (signIn/signUp/signOut/useSession)
  prisma.ts                    Prisma client singleton
  utils.ts                     cn() + formatCurrency()
middleware.ts                  optimistic route protection for /dashboard
prisma/
  schema.prisma                auth models + app models (Transaction, Category)
  seed.ts                      seeds default categories
```

## Data model (summary)

- **User / Session / Account / Verification** — Better Auth's core models. Do NOT
  rename their fields or `@@map` names; Better Auth's adapter expects them. To
  regenerate from auth config: `npx @better-auth/cli generate`.
- **Category** — `name`, `icon`, `color`, `isDefault`, nullable `userId`.
  A null `userId` + `isDefault: true` = a shared default category. Otherwise it's
  owned by a user. Unique on `[userId, name]`.
- **Transaction** — `amount` (Decimal 12,2), `currency` (default "SEK"), `type`
  (INCOME | EXPENSE enum), `description?`, `date`, `userId`, `categoryId?`.
  Category deletion uses `onDelete: SetNull` so transactions are preserved.

## Critical conventions — DO NOT regress these

These are deliberate security/correctness decisions. Preserve them in any new code.

1. **Auth is verified in every Server Action and protected page** via
   `auth.api.getSession({ headers: await headers() })`. The `middleware.ts` check is
   ONLY an optimistic cookie check for UX redirects — it is NOT the authorization
   layer and must never be treated as one.

2. **Ownership is enforced in the query, not assumed from the client.** Edits and
   deletes use `updateMany` / `deleteMany` with `where: { id, userId }` so it's
   impossible to touch another user's row (count comes back 0 instead). Any new
   mutation on user-owned data must follow this pattern.

3. **Category IDs from the client are validated for access** before use — must be
   the user's own OR `isDefault`. Prevents IDOR. See `assertCategoryAccess`.

4. **Money is `Decimal`, never `Float`.** Prisma returns a Decimal object; convert
   with `Number(...)` ONLY on the server, right before passing plain numbers to
   client components. Never do float arithmetic on money.

5. **`nextCookies()` must stay LAST in the Better Auth `plugins` array** — it's what
   lets Server Actions set auth cookies.

6. **All inputs are validated with Zod** in Server Actions before any DB write.

7. **`revalidatePath("/dashboard")`** after any mutation so the UI reflects changes.

## Gotchas already hit

- Decimal -> number conversion must happen server-side; passing a Prisma Decimal
  straight to a client component will break serialization.
- On first `docker compose up -d`, Postgres may not be ready for a second or two
  before `prisma migrate` connects.
- If port 5432 is taken, remap to `5433:5432` in compose and update the URL ports.

## Status

MVP is built and runs locally: auth (signup/login/logout), add + delete
transactions, default + custom categories, monthly dashboard with summary cards and
a spending-by-category pie chart.

## Next up (not yet built)

- **Edit transaction UI** — the `updateTransaction` action exists but there's no
  edit form wired to it yet.
- **Custom category creation UI** — `createCategory` action exists; needs a form.
- **Budgets** — monthly limit per category with a "remaining budget" indicator.
- **Multi-currency** — `currency` is stored per transaction but the dashboard
  assumes one currency. Decide on per-currency totals vs. an FX rate per
  transaction before summing across currencies (relevant for the SEK + home-currency
  transition). Do NOT sum mixed currencies into one total.
- **Deploy to Vercel** — add env vars, set `BETTER_AUTH_URL` to the prod domain.

## Style notes

- Prefer Server Components + Server Actions; keep client components small and only
  where interactivity is needed (`"use client"`).
- Keep UI components in `components/ui/` self-contained (no shadcn CLI dependency),
  or migrate to the shadcn CLI deliberately if you'd rather manage them that way.
