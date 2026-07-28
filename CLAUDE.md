# CLAUDE.md

Project memory for the **Finance Tracker** — a private personal-finance app.
Built to manage money tactically around a move to Stockholm for a Master's degree.

---

## What this is

A single-user-focused personal finance tracker: log income and expenses, tag them
with categories, set per-category budgets, track investments and savings goals, and
analyse any time window on a tabbed dashboard. Amounts can be recorded in SEK or EUR
and displayed in either. Auth keeps each user's financial data fully private.

## Tech stack

- **Framework:** Next.js (App Router), TypeScript
- **Styling:** Tailwind CSS + shadcn-style UI components (hand-written into `components/ui/`)
- **Auth:** Better Auth (`better-auth`, `better-auth/next-js`), email + password
- **ORM:** Prisma
- **Database:** PostgreSQL — local via Docker, Neon/Supabase in production
- **Charts:** Recharts
- **Market data:** Yahoo Finance public endpoints (no key, unofficial)
- **FX:** Frankfurter (ECB reference rates, no key)
- **Deploy target:** Vercel (not deployed yet)

## Commands

```bash
docker compose up -d            # start local Postgres (required before db commands)
npm run dev                     # dev server on http://localhost:3000
npx prisma migrate dev          # create/apply a migration after schema changes
npm run db:seed                 # seed the 6 default categories
npm run db:seed:demo            # 12 months of demo history for an existing user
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
    categories.ts              create / update / delete category
    budgets.ts                 upsert / delete per-category monthly budget
    holdings.ts                add / update / delete holding + symbol search
    goals.ts                   create / update / delete savings goal
  login/, signup/              auth pages (Better Auth React client)
  dashboard/
    page.tsx                   protected; loads + converts all data server-side
    _components/
      transaction-fields.tsx   THE five transaction fields + NO_CATEGORY, shared
      add-transaction-dialog.tsx  primary action; trigger lives in the header
      transaction-list.tsx     filter / sort / edit / delete list
      edit-transaction-dialog.tsx
      manage-categories-dialog.tsx
      flow-bar.tsx             THE signature instrument — in/out split at break-even
      category-breakdown.tsx   spending by category, ranked bars (no Recharts)
      stat-row.tsx             three related figures in one hairline-split panel
      trend-chart.tsx          income / expenses / net over time (Recharts)
      budget-manager.tsx       budget bars + inline set form
      investments-panel.tsx    holdings, portfolio value, P&L
      add-holding-dialog.tsx   symbol autocomplete
      goals-panel.tsx          savings pot + goal allocation
      investments-tab.tsx      async server component (Suspense boundary)
      goals-tab.tsx            async server component (Suspense boundary)
      panel-skeleton.tsx       streaming fallback
      period-selector.tsx      presets + custom range (URL state)
      currency-toggle.tsx      SEK/EUR display (cookie state)
      theme-toggle.tsx         light/dark (cookie state, SSR-applied)
      sign-out-button.tsx
  error.tsx, global-error.tsx  error boundaries
lib/
  auth.ts                      Better Auth server instance
  auth-client.ts               Better Auth React client (signIn/signUp/signOut/useSession)
  prisma.ts                    Prisma client singleton
  fx.ts                        THE FX authority — live ECB rates, converters
  currency.ts                  supported currencies + offline fallback rates
  market.ts                    Yahoo quotes + symbol search
  period.ts                    period presets, resolution, chart bucketing
  brand.ts                     mark stops, category ramp, FLOW_HEX, categoryColor()
  utils.ts                     cn() + formatCurrency()
components/brand/logo.tsx      the mark (<Logo>) and <Wordmark>
app/icon.svg, public/logo.svg  favicon (Next auto-wires app/icon.svg) + raw asset
middleware.ts                  optimistic route protection for /dashboard
prisma/
  schema.prisma                auth models + app models
  seed.ts                      seeds default categories
  seed-demo.ts                 generates 12 months of demo transactions
```

## Data model (summary)

- **User / Session / Account / Verification** — Better Auth's core models. Do NOT
  rename their fields or `@@map` names; Better Auth's adapter expects them. To
  regenerate from auth config: `npx @better-auth/cli generate`.
- **Category** — `name`, `icon`, `color`, `isDefault`, nullable `userId`.
  A null `userId` + `isDefault: true` = a shared default category. Otherwise it's
  owned by a user. Unique on `[userId, name]`.
- **Transaction** — `amount` (Decimal 12,2), `currency` (default "SEK"), `type`
  (INCOME | EXPENSE enum), `description?`, `date`, `fxRateToSek?`, `userId`,
  `categoryId?`. Category deletion uses `onDelete: SetNull` so transactions are
  preserved. `fxRateToSek` is the SEK-per-unit rate frozen at write time (see
  convention 8); null on legacy rows, which fall back to the live rate.
- **Budget** — `amount` (Decimal 12,2), `currency`, `userId`, `categoryId`.
  Unique on `[userId, categoryId]`. Always evaluated against the *current calendar
  month*, independent of the dashboard's selected period.
- **Holding** — one purchased lot: `symbol` (Yahoo format, e.g. "IWDA.AS"), `name?`,
  `quantity` (Decimal 18,6), `buyPrice`, `buyCurrency`, `buyDate`, `userId`. Multiple
  rows per symbol are allowed and aggregated in the UI. Live price is fetched at
  render time, never stored.
- **Goal** — `name`, `targetAmount?`, `allocatedAmount`, `currency`, `color?`,
  `userId`. The savings "pot" is derived from the cash ledger (all-time net); a goal
  only records how much is earmarked.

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

8. **`lib/fx.ts` is the ONLY source of exchange rates.** It fetches live ECB rates
   (Frankfurter, cached daily). The static table in `lib/currency.ts` is an *offline
   fallback only* — never read it directly for conversion. The app previously had two
   rate systems that disagreed (cash used a hardcoded 10.8 EUR/SEK, investments used
   live rates), so the same €100 was worth different amounts on different tabs. Do not
   reintroduce a second rate path.

9. **All currency conversion happens SERVER-SIDE, in `app/dashboard/page.tsx`.**
   Client components receive pre-converted values (`amountDisplay`, `limitDisplay`,
   `allocatedDisplay`, `targetDisplay`) and must never call a converter themselves —
   they can't await a rate fetch, which is precisely what forced the hardcoded table.

10. **Transactions freeze their FX rate at write time** into `fxRateToSek`, so a past
    month keeps the value it had. Transactions convert at their stored rate; budgets
    and goals are forward-looking targets and convert at today's rate.

11. **Dashboard aggregates come from `groupBy`, never from a capped `findMany`.**
    Summary cards, the pie and the trend are all evaluated by Postgres over the whole
    window, grouped by `fxRateToSek` so historical rates survive aggregation. The
    transaction *list* is capped for payload size and tells the user when that bites.
    Deriving totals from the capped list silently corrupted them before.

12. **Market quotes are normalised to major currency units** in `lib/market.ts`.
    Yahoo reports London stocks in `GBp` (pence); FX providers only know `GBP`, so an
    unnormalised quote passes through unconverted and reads 100× high.

13. **All date boundaries are UTC.** Dates come from date-only inputs, which parse to
    UTC midnight, so `lib/period.ts` builds every window with `Date.UTC` and labels
    buckets with UTC accessors. Display uses `formatDate()` from `lib/utils.ts`, not
    `toLocaleDateString` — the latter renders the previous day west of UTC. Never
    reintroduce a local-time date constructor in query or bucket logic.

14. **Destructive actions go through `ConfirmDialog`** (`components/ui/confirm-dialog.tsx`),
    and must name any collateral damage in `consequences`. Deleting a category cascades
    to its budget (`Budget.category` is `onDelete: Cascade`) while preserving its
    transactions (`SetNull`) — that asymmetry is invisible unless the dialog says so.

15. **Slow tabs are async server components behind `<Suspense>`.** Radix renders every
    tab's children server-side even though it only mounts the active panel, so anything
    awaiting an external API must sit behind its own boundary or it blocks first paint.
    See `investments-tab.tsx` / `goals-tab.tsx`. `getRates()` is deduplicated by Next's
    fetch cache, so multiple tabs calling it cost one request.

16. **Theme is a cookie read server-side in `app/layout.tsx`** — the same pattern as the
    currency toggle. This is deliberate: it puts the `dark` class in the first HTML byte,
    which a `localStorage` toggle cannot do without a flash of the wrong theme.

17. **The logo's spectrum is the app's VALUE AXIS, not an accent.** The mark is a ring
    whose gradient runs red → purple → violet → blue. That maps onto cash flow: red is
    money leaving (`--flow-out`), blue is money arriving (`--flow-in`), violet is
    break-even and the brand colour (`--flow-mid`). Income is therefore **blue, not
    green** — deliberate, because red↔blue is a continuous spectrum through purple
    where red↔green is not, and red/green is the worst pair for the commonest colour
    vision deficiency. Use `text-flow-in` / `text-flow-out`; never reintroduce raw
    `text-green-600` / `text-red-600`, which had no dark-mode variant.

18. **The gradient touches data instruments only** — the flow bar, budget and goal
    bars, the mark. Never a button, a heading, or a card border. That discipline is the
    whole reason the identity reads as an encoding rather than as generic gradient SaaS.

19. **Category colour is hashed from the category id, never from sort rank.** See
    `categoryColor()` in `lib/brand.ts`; a stored `Category.color` wins. The old pie
    indexed a palette by position in a sorted list, so a category changed colour
    whenever its spending rank moved. `npm run db:seed` re-applies the default
    categories' brand colours to existing rows, not just to new ones.

20. **Recharts needs literal colours.** It writes `stroke`/`fill` as SVG presentation
    attributes on the rendered path, which a Tailwind class on the wrapping `<g>` does
    not reliably override. The dashboard already resolves the theme server-side, so it
    passes `theme` down and the chart reads `FLOW_HEX[theme]` from `lib/brand.ts`. Keep
    those hexes in sync with the `--flow-*` variables in `globals.css`.

## Gotchas already hit

- Decimal -> number conversion must happen server-side; passing a Prisma Decimal
  straight to a client component will break serialization.
- On first `docker compose up -d`, Postgres may not be ready for a second or two
  before `prisma migrate` connects.
- If port 5432 is taken, remap to `5433:5432` in compose and update the URL ports.
- `tailwind.config.ts` must use ESM `import`, not `require()` — Node 20+ loads the
  `.ts` config as ESM and `next dev` crashes on first CSS compile otherwise. The
  production build does not surface this.
- Radix `Select` rejects `value=""`, so an explicit "clear this" option needs a
  sentinel value — `NO_CATEGORY`, exported once from `transaction-fields.tsx` and
  imported by both the add and the edit dialog.
- Radix `Tabs` does not mount inactive panels, but the server still computes every
  tab's data on each request. Inactive panels are also absent from the SSR HTML, so
  you cannot verify the Budgets/Goals panels by curling the page — only Overview.
- The flow bar animates its split with a CSS keyframe fed by an inline `--split`
  custom property. That is what keeps it a *server* component: a `useState`-driven
  animation would need `"use client"` and would flash on hydration.

## Status

Built and running locally: auth (signup/login/logout); full transaction CRUD with
filtering, sorting and search; default + custom categories with a management dialog;
per-category monthly budgets; investments with live quotes and P&L; savings goals;
a period selector with adaptive trend bucketing; and a SEK/EUR display toggle.

Visually it now has an identity derived from the personal mark rather than stock
shadcn slate — see conventions 17–20, and the type/colour tokens in `globals.css`.

See `PROJECT_AUDIT.md` for a full audit, open findings and a prioritised roadmap.

## Testing

**There is no test suite, by explicit choice.** Both remediation passes were verified
with throwaway scripts and a disposable account, deleted afterwards. If you add tests
later, the pure functions in `lib/` — `bucketsFor`, `resolvePeriod`, `sekPerUnit`,
`normaliseQuote` — are the highest-value targets: every money-math bug found in the
audit would have been caught by one. Until then, verify money and date changes against
real data before trusting them, and never leave seeded test data behind.

## Next up (not yet built)

- **Holding edit UI** — `updateHolding` exists but nothing calls it.
- **Net worth** — combine the cash pot with portfolio value into one figure. Also
  resolves the "savings pot ignores investments" confusion.
- **List pagination** — the list is capped at 1000 rows and now says so; filters are
  client-side, so paginating means moving filters server-side too. Not needed yet.
- **Recurring transactions** and **CSV import/export** — see the roadmap in
  `PROJECT_AUDIT.md`.
- **Deploy to Vercel** — add env vars, set `BETTER_AUTH_URL` to the prod domain, and
  close public signup first (anyone who can reach the URL can create an account).

## Style notes

- Prefer Server Components + Server Actions; keep client components small and only
  where interactivity is needed (`"use client"`).
- Keep UI components in `components/ui/` self-contained (no shadcn CLI dependency),
  or migrate to the shadcn CLI deliberately if you'd rather manage them that way.
- **Type has two roles and only two.** Familjen Grotesk (a Swedish grotesque — apt,
  given what the money is for) carries display and body; IBM Plex Mono carries every
  *figure*. Any amount, date, ticker, quantity or percentage gets `.num`, which sets
  the mono and `tabular-nums` so columns align. Section headings are `.eyebrow`
  (uppercase mono, 11px), not another size of the body face.
- **No drop shadows except on true overlays** (`shadow-overlay`, for dialogs and the
  select popover). Panels separate from the ground by a hairline border plus the fact
  that `--background` is tinted and `--card` is not.
- Radius comes from three tokens: `rounded-panel` (14px) for surfaces, `rounded-lg`
  (10px) for controls, `rounded-sm` (8px) for chips. `Card` used to hardcode
  `rounded-xl` while controls derived from `--radius`; don't reintroduce that split.
