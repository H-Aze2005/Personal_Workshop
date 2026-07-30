# Finance Tracker — Feature Inventory

Every capability the app ships today, with how it is implemented and which file owns it.

**Verified against the code at commit `fba6117`, 2026-07-30.** Written by reading the
source, not the other docs — `CLAUDE.md` and `PROJECT_AUDIT.md` have both been wrong
about feature status before.

Where the three docs sit:

| Doc | Answers |
|---|---|
| **This file** | *What* the app does, and how each piece works |
| `CLAUDE.md` | *Why* it's built the way it is — 20 conventions that must not regress |
| `PROJECT_AUDIT.md` | What was broken, what was fixed, what's deliberately open |

Three states are distinguished throughout, because a half-feature must not read as done:

- **Shipped** — reachable in the UI and working.
- ⚠️ **Implemented, unreachable** — server-side code exists and is correct, but nothing
  calls it.
- ⚠️ **Modelled, unenforced** — the data model supports it; no code checks it.

---

## 1. Accounts & access

| Feature | Implementation | Owner |
|---|---|---|
| Email + password signup | Better Auth `emailAndPassword`, 8-character minimum enforced both client- and server-side | [lib/auth.ts](lib/auth.ts), [app/signup/page.tsx](app/signup/page.tsx) |
| Email + password login | Better Auth React client (`signIn.email`), inline error surfacing, redirect to `/dashboard` on success | [app/login/page.tsx](app/login/page.tsx), [lib/auth-client.ts](lib/auth-client.ts) |
| Sessions | 7-day expiry with a 5-minute cookie cache, so most requests skip a DB round trip | [lib/auth.ts](lib/auth.ts) |
| Sign out | `signOut()` then push to `/login` and `router.refresh()` | [sign-out-button.tsx](app/dashboard/_components/sign-out-button.tsx) |
| Auth HTTP surface | Single catch-all route via `toNextJsHandler` | `app/api/auth/[...all]/route.ts` |
| Entry routing | `/` resolves the session server-side and redirects to `/dashboard` or `/login` — no landing page | [app/page.tsx](app/page.tsx) |
| Route protection | **Two layers.** An optimistic session-cookie check in [middleware.ts](middleware.ts) handles redirect UX only; the real authorization is `auth.api.getSession({ headers })` re-verified in the protected page *and* independently in every one of the 13 Server Actions | [middleware.ts](middleware.ts), [app/dashboard/page.tsx](app/dashboard/page.tsx), [app/actions/](app/actions/) |
| Per-user data isolation | Ownership is enforced *in the query*, never assumed from the client: every edit and delete is `updateMany`/`deleteMany` with `where: { id, userId }`, so a foreign id comes back as count 0 rather than mutating a row. Verified by direct cross-account attempt during the audit | all of [app/actions/](app/actions/) |
| Category IDOR guard | A client-supplied `categoryId` must resolve to the user's own category or a shared default before any write touches it (`assertCategoryAccess`) | [transactions.ts](app/actions/transactions.ts), [budgets.ts](app/actions/budgets.ts) |

The account surface is signup, login and sign out — there is no account settings page, so
name, email and password are fixed after signup.

⚠️ **Modelled, unenforced:** `User.emailVerified` exists on the model and defaults to
`false`, but nothing ever reads it. Public signup is also open — anyone who reaches the
URL can create an account. Both matter before a public deploy.

---

## 2. Transactions

The core ledger. Full create / read / update / delete.

| Feature | Implementation | Owner |
|---|---|---|
| Add transaction | Dialog triggered from the page **header**, so it's reachable from any tab rather than only Overview. Resets to a clean slate on close; on a server error it stays open with the message rather than discarding what was typed | [add-transaction-dialog.tsx](app/dashboard/_components/add-transaction-dialog.tsx) |
| Edit transaction | Per-row dialog, prefilled with the amount in its **native** currency | [edit-transaction-dialog.tsx](app/dashboard/_components/edit-transaction-dialog.tsx) |
| Delete transaction | Gated by `ConfirmDialog`, which names the description, converted amount and date | [transaction-list.tsx](app/dashboard/_components/transaction-list.tsx) |
| The five fields | Type (INCOME/EXPENSE), amount, currency, category, description, date — defined **once** in a shared component so the add and edit dialogs cannot drift. Three Radix `Select`s are controlled by the calling dialog; amount/description/date stay uncontrolled with `defaultValue`, which is what lets edit prefill without a second layer of state | [transaction-fields.tsx](app/dashboard/_components/transaction-fields.tsx) |
| Uncategorised transactions | Supported. `categoryId` is nullable, and a `NO_CATEGORY` sentinel provides an explicit "No category" option — Radix `Select` rejects `value=""` | [transaction-fields.tsx](app/dashboard/_components/transaction-fields.tsx) |
| Validation | Zod on every field before any DB write: positive amount, `MAX_AMOUNT` of 9,999,999,999 to fit `Decimal(12,2)`, currency enum, description ≤200 chars, date no more than one year ahead (post-dated entries allowed, typo'd years not). The specific message surfaces ("Amount is too large"), not a blanket "Invalid input." | [app/actions/transactions.ts](app/actions/transactions.ts) |
| Clearing a field on edit | A separate update schema accepts explicit `null`, mapping `""` → SQL `NULL`. Necessary because Prisma reads `undefined` as "leave unchanged", so emptying a description used to silently no-op | [app/actions/transactions.ts](app/actions/transactions.ts) |
| FX rate freezing | `sekPerUnit` is stamped onto the row as `fxRateToSek` at write time and re-stamped on edit, so a past month keeps the value it had as rates move. See §8 | [app/actions/transactions.ts](app/actions/transactions.ts) |
| Money precision | `Decimal(12,2)` in Postgres throughout — never `Float`. Converted to `number` only server-side, immediately before crossing to a client component | [prisma/schema.prisma](prisma/schema.prisma) |
| Error handling | Every write wrapped in `try/catch` returning a friendly message instead of an unstyled Prisma crash | [app/actions/transactions.ts](app/actions/transactions.ts) |

### Transaction list

| Feature | Implementation |
|---|---|
| Free-text search | Client-side, over description **and** category name concatenated |
| Filters | Type (all/income/expense), category (including an explicit "Uncategorized"), currency — all client-side over the loaded page |
| Sorting | Four modes: newest, oldest, amount high→low, amount low→high. Amount sorts on the **converted** value, so 100 EUR correctly outranks 200 SEK |
| Row display | Description (falling back to category name, then "Transaction"), date, category; amount signed and coloured by direction (`text-flow-in` / `text-flow-out`), with the **native** amount in small type underneath whenever it differs from the display currency |
| Volume cap | Capped at 1000 rows for payload size, and the UI says so when it bites: *"showing the 1000 most recent of 1202 in this period"*. Aggregates are never derived from this capped array — see §7 |
| Counts | "N of M transactions", plus the true period total |
| Empty states | Distinguishes "No transactions in this period" from "No transactions match these filters" |

Scope of a transaction, precisely: one amount, one currency, one type, at most one
category, an optional 200-character description, and a date. Filters and search run
client-side over the loaded page, which is what couples them to the 1000-row cap.

---

## 3. Categories

| Feature | Implementation | Owner |
|---|---|---|
| Six shared defaults | Rent, Groceries, Food, Hobbies, Utilities, Transport — stored as `userId: null, isDefault: true`, each with a `lucide` icon name and a brand-ramp hex. Re-running the seed **re-applies** icon and colour to existing rows rather than skipping them | [prisma/seed.ts](prisma/seed.ts) |
| Custom categories | Create, inline rename (Enter to save, Escape to cancel), delete — per user | [app/actions/categories.ts](app/actions/categories.ts), [manage-categories-dialog.tsx](app/dashboard/_components/manage-categories-dialog.tsx) |
| Defaults are read-only | `isDefault: false` in the `where` clause of both update and delete makes shared defaults structurally unmatchable, and the UI marks them with a "default" chip and hides the edit controls | [app/actions/categories.ts](app/actions/categories.ts) |
| Name uniqueness | `@@unique([userId, name])`; the constraint violation is caught and rendered as "You already have a category with that name." | [prisma/schema.prisma](prisma/schema.prisma) |
| Honest delete confirmation | The dialog states real collateral damage from server-computed counts: how many transactions will become Uncategorised (they are preserved via `onDelete: SetNull`) and whether the category's budget is deleted with it (`onDelete: Cascade`). That asymmetry is invisible unless the dialog says so | [manage-categories-dialog.tsx](app/dashboard/_components/manage-categories-dialog.tsx), [app/dashboard/page.tsx](app/dashboard/page.tsx) |
| Stable colour | Hashed from the category **id**, never from sort rank, so a category can't change colour when its spending rank moves. A stored `Category.color` wins when present | `categoryColor()` in [lib/brand.ts](lib/brand.ts) |

Scope: the model carries `icon` and `color` and the seed populates both, but the manage
dialog only edits the **name**. Categories are flat and untyped — any category can be
used for income or expense.

---

## 4. Budgets

| Feature | Implementation | Owner |
|---|---|---|
| Per-category monthly limit | One budget row per `[userId, categoryId]`, each with its own currency; `upsert` so setting and changing are the same action | [app/actions/budgets.ts](app/actions/budgets.ts) |
| Fixed to the calendar month | Always evaluated against the **current** calendar month, deliberately independent of the dashboard's selected period. UTC month boundaries, matching how dates are stored. A line under the heading states this, so two time concepts aren't left unexplained on screen | [app/dashboard/page.tsx](app/dashboard/page.tsx) |
| Spend vs limit bar | Progress bar with the gradient scaled to the **track**, not the fill — so the colour at the fill's edge reports how close you are to the limit. Runs violet → red (spending is money going out) | [budget-manager.tsx](app/dashboard/_components/budget-manager.tsx) |
| Over-budget state | Bar switches to solid red at 100%, the figure turns red, and a line prints the exact overage | [budget-manager.tsx](app/dashboard/_components/budget-manager.tsx) |
| Inline set form | Categories without a budget show an amount input + currency select + Set button in the same row, so there's no separate "create budget" flow | [budget-manager.tsx](app/dashboard/_components/budget-manager.tsx) |
| Remove budget | `ConfirmDialog`, stating that transactions are unaffected. The action checks `result.count` and reports "Budget not found." on a no-op | [app/actions/budgets.ts](app/actions/budgets.ts) |
| Current-month spend | A `groupBy` on `[categoryId, currency, fxRateToSek]` over EXPENSE rows in the month — evaluated by Postgres, not derived from the list | [app/dashboard/page.tsx](app/dashboard/page.tsx) |
| Conversion timing | Limits convert at **today's** rate, because a budget is a forward-looking target — unlike a transaction, which keeps the rate it was recorded at | [app/dashboard/page.tsx](app/dashboard/page.tsx) |

Scope: one row per `[userId, categoryId]`, always the current month. There is no
per-month budget history — changing a limit overwrites it, so last month's limit isn't
retained — and no overall/total budget alongside the per-category ones.

---

## 5. Investments

| Feature | Implementation | Owner |
|---|---|---|
| Holdings as lots | Each row is one purchased lot — symbol, quantity (`Decimal(18,6)`), buy price, buy currency, buy date. Multiple rows per symbol are allowed and aggregated in the UI | `Holding` in [prisma/schema.prisma](prisma/schema.prisma), [app/actions/holdings.ts](app/actions/holdings.ts) |
| Symbol autocomplete | Debounced 250 ms search against Yahoo's `/v1/finance/search`, exposed to the client through a Server Action (which itself requires a session), showing symbol + name + exchange | [add-holding-dialog.tsx](app/dashboard/_components/add-holding-dialog.tsx), `searchSymbols` in [lib/market.ts](lib/market.ts) |
| Live quotes | Yahoo `/v8/finance/chart` per symbol, ~15-minute revalidate, browser-like UA. Requests run in parallel via `Promise.all` and are de-duplicated by symbol. Prices are **never stored** — fetched at render time | [lib/market.ts](lib/market.ts) |
| Minor-unit normalisation | `GBp` (pence), `ZAc` (SA cents) and `ILA` (agorot) are divided by 100 and reported in their major unit, matched case-sensitively. FX providers only know the major code, so an unnormalised London quote would read 100× high | `normaliseQuote` in [lib/market.ts](lib/market.ts) |
| Per-holding figures | Cost basis, current value, absolute P&L and P&L% — all converted into the display currency | [investments-tab.tsx](app/dashboard/_components/investments-tab.tsx) |
| Portfolio totals | Three figures in one panel: portfolio value, invested, profit/loss with percentage. Value and P&L count only holdings with a **known price**, while `invested` counts all — so an unpriced holding can't silently inflate return | [investments-tab.tsx](app/dashboard/_components/investments-tab.tsx), [stat-row.tsx](app/dashboard/_components/stat-row.tsx) |
| Graceful quote failure | A failed fetch returns `null` rather than throwing; the row renders "price unavailable" and falls back to cost basis | [lib/market.ts](lib/market.ts), [investments-panel.tsx](app/dashboard/_components/investments-panel.tsx) |
| Wider buy currencies | EUR, USD, SEK, GBP, CHF — a broker can settle in a currency you don't keep a ledger in. The Server Action validates against the `BUY_CURRENCIES` enum, which is what closes the hole (an unvalidated code reaches `Intl.NumberFormat` and throws at render time). **Note:** the add-holding form does *not* import it — [add-holding-dialog.tsx:25](app/dashboard/_components/add-holding-dialog.tsx#L25) declares its own identical literal, so the two match by coincidence rather than by construction, contrary to what `PROJECT_AUDIT.md` P2-2 claims | [lib/currency.ts](lib/currency.ts), [app/actions/holdings.ts](app/actions/holdings.ts) |
| Buy-date bound | Cannot be in the future, with a 24-hour grace window for timezone skew | [app/actions/holdings.ts](app/actions/holdings.ts) |
| Delete holding | `ConfirmDialog` naming quantity, buy price and buy date | [investments-panel.tsx](app/dashboard/_components/investments-panel.tsx) |
| Streaming | The whole tab is an async server component behind its own `<Suspense>`, so two external APIs don't block first paint | [investments-tab.tsx](app/dashboard/_components/investments-tab.tsx) |

⚠️ **Implemented, unreachable:** `updateHolding` in
[app/actions/holdings.ts:67](app/actions/holdings.ts#L67) is complete and correctly
enforces ownership, but **nothing calls it** — verified, zero callers. There is no edit
UI for a holding; correcting a typo means deleting and re-adding.

Scope: a holding is only ever a **buy**. There is no disposal side, so no realised gains,
no closed positions and no cost-basis method; dividends and fees aren't modelled. Cash
and portfolio are never combined into a single net-worth figure, though both are computed
on the same render.

**Provider risk (documented, accepted):** Yahoo's endpoints are undocumented and
unauthenticated, accessed with a spoofed User-Agent. `getQuote`/`searchSymbols` are the
right shape to swap for a keyed provider when it breaks.

---

## 6. Savings goals

| Feature | Implementation | Owner |
|---|---|---|
| Create goal | Name, optional target amount, currency. Optional target is a real feature — an open-ended pot with no target renders without a progress bar | [app/actions/goals.ts](app/actions/goals.ts), [goals-panel.tsx](app/dashboard/_components/goals-panel.tsx) |
| Derived savings pot | The pot is **not stored**. It's all-time cash net (income − expenses) from a `groupBy` over the entire ledger, grouped on `fxRateToSek` so each row keeps its historical rate. A goal only records how much is earmarked | [goals-tab.tsx](app/dashboard/_components/goals-tab.tsx) |
| Three-figure summary | Savings pot ("all-time cash net"), allocated across goals, and unallocated ("free to assign") | [goals-panel.tsx](app/dashboard/_components/goals-panel.tsx) |
| Over-allocation warning | When goals exceed available cash, unallocated turns red and an explicit line tells you to reduce a goal | [goals-panel.tsx](app/dashboard/_components/goals-panel.tsx) |
| Allocation | Sets the **absolute total**, not an increment. The control is labelled "Total allocated", the button "Set total", with an inline "replaces, doesn't add" hint — because "New amount" read as an increment | [goals-panel.tsx](app/dashboard/_components/goals-panel.tsx) |
| Progress bar | Violet → blue as the target approaches: the deliberate mirror of the budget bar's violet → red. Same value axis, opposite pole | [goals-panel.tsx](app/dashboard/_components/goals-panel.tsx) |
| Delete goal | `ConfirmDialog` listing consequences: the allocation returns to unallocated, and no transactions are affected | [goals-panel.tsx](app/dashboard/_components/goals-panel.tsx) |
| Rename / retarget | `updateGoal` handles name, target, allocated amount and colour with one schema — though the UI only wires up the allocated amount | [app/actions/goals.ts](app/actions/goals.ts) |
| Conversion timing | Goals convert at today's rate, being forward-looking targets | [goals-tab.tsx](app/dashboard/_components/goals-tab.tsx) |
| Streaming | Async server component behind its own `<Suspense>` boundary | [goals-tab.tsx](app/dashboard/_components/goals-tab.tsx) |

**Known modelling limit** (open by decision, see `PROJECT_AUDIT.md` P2-6): the pot is
cash-only. It ignores the investment portfolio entirely and assumes every krona ever
held was logged as income — so a pre-existing bank balance makes it read low, while
money moved into ETFs is double-counted as still-available cash.

Scope: a goal is a name, an optional target and an allocated number. It has no date
dimension, so there's no deadline and no derived monthly contribution. `updateGoal`
accepts `name`, `targetAmount` and `color`, but the panel only ever sends
`allocatedAmount` — so rename, retarget and colour are ⚠️ **implemented but unreachable**
through the UI.

---

## 7. Analysis & dashboard

| Feature | Implementation | Owner |
|---|---|---|
| Period selector | Six presets — This month, Last 3 / 6 / 12 months, Year to date, All time — plus a custom from/to range. State lives in the **URL**, so the server resolves the window and refetches; presets navigate immediately, custom applies on submit with each input bounding the other | [period-selector.tsx](app/dashboard/_components/period-selector.tsx), `resolvePeriod` in [lib/period.ts](lib/period.ts) |
| Flow bar | The signature instrument: the brand mark's ring unrolled and cut at break-even. Money in occupies the blue left end, money out the red right end, the seam sits at `income / (income + expenses)`, and a tick at 50% marks break-even — so the **net is read as a position**, not merely printed. A *server* component: the seam animates from centre via a CSS keyframe fed by an inline `--split` property, so there's no client bundle and no hydration flash. Geometry is floored at 2%/98% so a sliver stays visible, while the printed figures always state the real numbers | [flow-bar.tsx](app/dashboard/_components/flow-bar.tsx) |
| Trend chart | Income / expenses / net as three lines over the period. Recharts, with a hand-rolled tooltip and legend (the defaults couldn't be themed or set in the mono, and rendered a white box in dark mode), compact axis ticks (`12k`), horizontal grid rules only | [trend-chart.tsx](app/dashboard/_components/trend-chart.tsx) |
| Adaptive bucketing | Granularity follows the span so short ranges still show a trend: ≤62 days daily, ≤140 days weekly, else monthly. Month labels gain a year suffix when the range crosses years. On "All time" the first bucket is anchored by a dedicated `findFirst` for the earliest transaction | `granularityFor` / `bucketsFor` in [lib/period.ts](lib/period.ts) |
| Category breakdown | Spending by category as **ranked bars, not a donut** — lengths against a shared baseline are the easiest encoding to compare, arc angles the hardest. Top 8 with the remaining tail collapsed into one "N smaller categories" row. Bars scale against the **largest category**, not the total, because a share-of-total scale flattens everything when spending is spread evenly. Each row shows amount and share-of-total. A server component | [category-breakdown.tsx](app/dashboard/_components/category-breakdown.tsx) |
| Stat rows | Three related figures split by hairlines in one panel rather than three separate cards — three cards read as three unrelated things. Used by Investments and Goals; Overview deliberately has none, because the flow bar says it with geometry | [stat-row.tsx](app/dashboard/_components/stat-row.tsx) |
| Correct aggregates | **Every** aggregate — summary figures, category breakdown, trend — is a Postgres `groupBy` over the whole window, grouped on `fxRateToSek` so per-row historical rates survive aggregation. Nothing is derived from the 1000-row list, which used to silently corrupt totals | [app/dashboard/page.tsx](app/dashboard/page.tsx) |
| Server-side conversion | All conversion happens in the dashboard page; client components receive pre-converted values (`amountDisplay`, `limitDisplay`, `allocatedDisplay`, `targetDisplay`) and never call a converter | [app/dashboard/page.tsx](app/dashboard/page.tsx) |
| UTC date boundaries | Every window boundary and bucket edge is built with `Date.UTC` and labelled with UTC accessors, matching how date-only inputs parse. Proven byte-identical across five timezones | [lib/period.ts](lib/period.ts) |
| Empty & first-run states | A first-run card on Overview when the account has no transactions at all (distinguished from "nothing in this period" using an all-time count that's already being fetched), plus dedicated copy in the flow bar, the breakdown, the trend (which needs ≥2 points), the list and the holdings panel | [app/dashboard/page.tsx](app/dashboard/page.tsx) and each panel |

Layout is a five-tab dashboard — Overview, Transactions, Budgets, Investments, Goals —
with the add-transaction button, period selector, currency toggle, theme toggle and sign
out all in the header.

Scope: the category breakdown is **expenses only**. Each view shows one window at a time —
there is no comparison against a previous period and no projection beyond it. Charts have
no text alternative, and transaction rows are `div`s rather than a semantic list or table
(deliberately deferred as low-value for a private single-user app).

---

## 8. Currency handling

The most differentiated part of the app, and the area that took two remediation passes.

| Feature | Implementation | Owner |
|---|---|---|
| Record in SEK or EUR | Per-transaction currency, defaulting to SEK. Budgets and goals each carry their own currency too | [lib/currency.ts](lib/currency.ts), [prisma/schema.prisma](prisma/schema.prisma) |
| Display in either | A SEK/EUR toggle persisted in a cookie that the **server** reads, so every amount is converted before render. Changing it triggers `router.refresh()` | [currency-toggle.tsx](app/dashboard/_components/currency-toggle.tsx) |
| Single rate authority | `lib/fx.ts` is the only source of exchange rates for the whole app — cash, budgets, goals and investments alike. Live ECB reference rates from Frankfurter (free, no key), cached 24 hours. `getRates`, `sekPerUnit` and `makeConverter` are the three in active use | [lib/fx.ts](lib/fx.ts) |
| Historical FX accuracy | A transaction freezes SEK-per-unit into `fxRateToSek` at write time, so a past month keeps the value it had instead of silently re-valuing as rates move. Rows predating the column fall back to the live rate rather than being backfilled with an invented one | [app/actions/transactions.ts](app/actions/transactions.ts), migration `20260727225801_transaction_fx_rate` |
| Forward-looking amounts | Budgets and goals convert at **today's** rate, deliberately — they're targets, not records | [app/dashboard/page.tsx](app/dashboard/page.tsx), [goals-tab.tsx](app/dashboard/_components/goals-tab.tsx) |
| Offline fallback | A static table in `lib/currency.ts` is used **only** when Frankfurter is unreachable, and is documented as such. Never read directly for conversion | [lib/currency.ts](lib/currency.ts) |
| Provider failure | `getRates()` returns `null` rather than throwing, pushing callers onto the fallback instead of failing the render. An unknown currency with no rate is treated 1:1 rather than crashing | [lib/fx.ts](lib/fx.ts) |
| Native amount visible | The transaction list shows the amount as recorded underneath the converted one whenever they differ, so the conversion is never opaque | [transaction-list.tsx](app/dashboard/_components/transaction-list.tsx) |
| Formatting | `formatCurrency` uses `Intl.NumberFormat` with the `sv-SE` locale for **all** currencies (intentional for a Sweden-based user); `formatDate` renders stored dates in UTC via `Intl.DateTimeFormat`, because `toLocaleDateString` shows the previous day west of UTC | [lib/utils.ts](lib/utils.ts) |

Scope: the ledger supports exactly two currencies (SEK, EUR); holdings can be bought in
five. The rate itself is never shown or overridable, and freezing uses the rate *at write
time*, not at the transaction's date — so a backdated entry stamps today's rate.

⚠️ **Unreachable code in this area:** `getFxConverter` ([lib/fx.ts:64](lib/fx.ts#L64)),
`getSekRatesForSupported` and `convert()` in [lib/currency.ts](lib/currency.ts) are all
exported with zero callers. `rateInSek` is the only part of the fallback table still
wired in, reached through `sekPerUnit`.

---

## 9. Platform, design system & tooling

| Area | Implementation |
|---|---|
| Framework | Next.js App Router + TypeScript. Server Components by default; `"use client"` only where interaction demands it. Every mutation is a Server Action followed by `revalidatePath("/dashboard")` |
| Streaming | Investments and Goals are async server components behind their own `<Suspense>` boundaries with skeleton fallbacks ([panel-skeleton.tsx](app/dashboard/_components/panel-skeleton.tsx)) — necessary because Radix renders every tab's children server-side even though it mounts only the active panel. `getRates()` is de-duplicated by Next's fetch cache, so multiple tabs cost one request. Measured TTFB ~0.23s |
| Light/dark theme | Cookie read server-side in [app/layout.tsx](app/layout.tsx), so the `dark` class is in the first HTML byte — no flash of the wrong theme, which a `localStorage` toggle cannot avoid. The toggle also applies the class optimistically for instant feel ([theme-toggle.tsx](app/dashboard/_components/theme-toggle.tsx)) |
| Visual identity | The brand mark's gradient (red → purple → violet → blue) **is** the app's value axis: red is money leaving, blue money arriving, violet break-even. Income is therefore blue, not green — deliberate, since red↔blue is continuous through purple and red/green is the worst pair for the commonest colour vision deficiency. The gradient touches data instruments only — flow bar, budget and goal bars, the mark — never a button or heading ([lib/brand.ts](lib/brand.ts), [components/brand/logo.tsx](components/brand/logo.tsx)) |
| Typography | Familjen Grotesk (a Swedish grotesque) for display and body; IBM Plex Mono for **every figure** via a `.num` class that sets `tabular-nums` so amount columns align. Section headings are an uppercase-mono `.eyebrow` |
| Surface treatment | No drop shadows except on true overlays; panels separate by a hairline border plus a tinted `--background` against an untinted `--card`. Three radius tokens: 14px surfaces, 10px controls, 8px chips |
| UI primitives | Hand-written and self-contained in [components/ui/](components/ui/) — Button, Card, Dialog, Input, Label, Select, Tabs, ConfirmDialog. No shadcn CLI dependency |
| Destructive-action guard | All five delete paths (transaction, category, holding, goal, budget) go through [ConfirmDialog](components/ui/confirm-dialog.tsx), which takes a `consequences` list for effects the user can't see coming. Built on the existing `Dialog` rather than adding `alert-dialog` |
| Error boundaries | [app/error.tsx](app/error.tsx) with a `reset()` retry, plus [app/global-error.tsx](app/global-error.tsx) for root-layout failures |
| Responsive | Mobile-first: dialogs stack their field grids below `sm`, the header wraps, the add-transaction label collapses to an icon |
| Database | PostgreSQL via Prisma. Local Postgres in Docker; Neon/Supabase in production with a pooled `DATABASE_URL` and a direct `DIRECT_URL` for migrations. Five migrations to date |
| Data tooling | `db:seed` (six default categories, idempotent and colour-refreshing), `db:seed:demo` (12 months of generated history for an existing user, [prisma/seed-demo.ts](prisma/seed-demo.ts)), `db:studio`, `db:migrate` |
| Metadata | `Metadata` export in the root layout; favicon auto-wired from `app/icon.svg` |
| Testing | **No test suite, by explicit choice.** Both remediation passes were verified with throwaway scripts and a disposable account. `PROJECT_AUDIT.md` flags this as the highest-leverage open item — the pure functions in `lib/` (`bucketsFor`, `resolvePeriod`, `sekPerUnit`, `normaliseQuote`) would have caught every money-math bug found |
| Deployment | Vercel is the target; **not yet deployed**. Public signup must be closed first |

Delivery is a responsive web app only: one Next.js surface, no native or installable
client, no notification channel, no public API, and no data-export path. The UI is English
throughout with Swedish number and date formatting.

---

## Quick reference

| Area | What ships |
|---|---|
| **Accounts** | Email + password signup/login, 7-day sessions, sign out, two-layer route protection, query-level per-user isolation |
| **Transactions** | Full CRUD in a header dialog + list; search, 3 filters, 4 sort modes; Zod-validated; FX frozen per row; confirmed deletes; 1000-row cap declared in-UI |
| **Categories** | 6 seeded shared defaults + unlimited custom; create, rename, delete; defaults read-only; id-hashed stable colours; delete dialog names collateral damage |
| **Budgets** | Per-category monthly limit in any supported currency; track-scaled progress bar; over-budget state with overage; inline set form |
| **Investments** | Holdings as lots; Yahoo symbol autocomplete; live quotes with minor-unit normalisation; per-holding and portfolio value/cost/P&L; graceful quote failure |
| **Goals** | Named goals with optional targets; savings pot derived from all-time cash net; allocated/unallocated split with over-allocation warning |
| **Analysis** | 6 period presets + custom range; flow bar; income/expense/net trend with adaptive bucketing; ranked category breakdown; all aggregates via Postgres `groupBy` |
| **Currency** | Record and display in SEK or EUR; single live-ECB rate authority; per-transaction historical rate freezing; offline fallback |
| **Platform** | Five-tab dashboard, streaming slow tabs, no-flash dark mode, error boundaries, confirmed destructive actions, hand-written UI kit, brand-encoded colour system |
