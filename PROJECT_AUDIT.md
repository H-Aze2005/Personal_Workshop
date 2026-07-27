# Finance Tracker — Project Audit & Roadmap

**Date:** 2026-07-28 · **Reviewer:** Senior Product Engineer pass · **Commit base:** `146c4e7`

---

## Executive summary

The Finance Tracker is a genuinely capable app — considerably more so than its own
documentation claims. `CLAUDE.md` and `README.md` describe an MVP and list budgets,
multi-currency and the edit-transaction UI as "not yet built"; all three ship today,
alongside an investments tab with live market quotes, savings goals, a six-preset
period selector with adaptive chart bucketing, and a trend chart. **This audit was
written against the code, not the docs.**

The architecture is sound and the security posture is genuinely good. The problems
were concentrated in one place: **money arithmetic**. The app had two independent
currency-conversion systems that disagreed with each other, no memory of historical
exchange rates, and headline totals derived from a query capped at 1000 rows.

### Top five risks found

| # | Risk | Severity | Status |
|---|---|---|---|
| 1 | Cash and investments used **different EUR/SEK rates** (hardcoded 10.8 vs. live ~11.04) | P0 | ✅ Fixed |
| 2 | No historical FX — past months silently re-valued as rates moved | P0 | ✅ Fixed |
| 3 | `take: 1000` silently corrupted "All time" totals with no UI signal | P0 | ✅ Fixed |
| 4 | Edit dialog could not clear a description or remove a category | P0 | ✅ Fixed |
| 5 | Pence-quoted (`GBp`) holdings valued **100× too high** | P0 | ✅ Fixed |

A sixth issue surfaced during verification: **`npm run dev` did not start at all** on
Node 20+ (`tailwind.config.ts` used CJS `require()` in an ESM-loaded file). Also
fixed, since it blocked verifying everything else.

Fourteen further findings (P1/P2) are documented below as recommendations and were
**not** changed in this pass.

---

## Step 1 — Feature inventory

### What actually ships

| Area | Implementation |
|---|---|
| **Auth** | Better Auth email+password, 7-day sessions, 5-min cookie cache ([lib/auth.ts](lib/auth.ts)); optimistic cookie gate in [middleware.ts](middleware.ts); login + signup pages |
| **Transactions** | Full CRUD via Server Actions ([app/actions/transactions.ts](app/actions/transactions.ts)); add form, edit dialog, delete; client-side search, type/category/currency filters, 4 sort modes ([transaction-list.tsx](app/dashboard/_components/transaction-list.tsx)) |
| **Categories** | Shared defaults (`userId: null`) + per-user custom; create / rename / delete ([app/actions/categories.ts](app/actions/categories.ts), [manage-categories-dialog.tsx](app/dashboard/_components/manage-categories-dialog.tsx)) |
| **Budgets** | Per-category monthly limit, upsert + delete, progress bars with over-budget state ([app/actions/budgets.ts](app/actions/budgets.ts), [budget-manager.tsx](app/dashboard/_components/budget-manager.tsx)) |
| **Investments** | Holdings CRUD, Yahoo symbol autocomplete, live quotes ([lib/market.ts](lib/market.ts)), live ECB FX ([lib/fx.ts](lib/fx.ts)), portfolio value / invested / P&L ([investments-panel.tsx](app/dashboard/_components/investments-panel.tsx)) |
| **Goals** | Savings goals with optional target, allocation against a derived savings pot ([app/actions/goals.ts](app/actions/goals.ts), [goals-panel.tsx](app/dashboard/_components/goals-panel.tsx)) |
| **Analytics** | Period selector — 6 presets + custom range — with adaptive daily/weekly/monthly bucketing ([lib/period.ts](lib/period.ts)); summary cards, spending pie, income/expense/net trend line |
| **Display currency** | SEK/EUR toggle persisted in a cookie, read server-side so all amounts convert before render ([currency-toggle.tsx](app/dashboard/_components/currency-toggle.tsx)) |
| **Data tooling** | Default-category seed ([prisma/seed.ts](prisma/seed.ts)) and a 12-month demo generator ([prisma/seed-demo.ts](prisma/seed-demo.ts)) |

### Security posture — verified, no regressions

The conventions in `CLAUDE.md` hold everywhere, and I re-verified them after my changes:

- **Every Server Action re-verifies the session** via `auth.api.getSession`. The
  middleware is correctly treated as UX-only, and says so in its own comment.
- **Ownership is enforced in the query**, not assumed from the client — every mutation
  uses `updateMany`/`deleteMany` with `userId` in the `where` clause.
- **Category IDOR is blocked** by `assertCategoryAccess` in both
  [transactions.ts](app/actions/transactions.ts) and [budgets.ts](app/actions/budgets.ts).
- **Money is `Decimal`**, converted to `number` only server-side before crossing to
  client components.
- **`nextCookies()` is last** in the Better Auth plugins array.

I tested the ownership guard directly: signed in as a second account, I attempted to
overwrite a transaction belonging to the primary user. The action returned
`"Transaction not found."` and the row was byte-for-byte unchanged.

> **One deployment caveat, not a code bug:** signup is open to anyone who can reach the
> URL, and `emailVerified` is never enforced. For a private single-user app on a public
> domain, add an allowlist or disable public signup before deploying.

---

## Step 2 — Technical & UX audit

Severity: **P0** correctness/money · **P1** robustness/performance · **P2** UX/product.

### 2.1 Currency & FX — the core problem area

#### 🔴 P0-1 · Two conversion systems that disagreed — **FIXED**

The app had two independent FX paths:

- Cash (transactions, budgets, goals) used a **hardcoded** table in `lib/currency.ts`:
  `{ SEK: 1, EUR: 10.8 }`.
- Investments used **live ECB rates** via Frankfurter in `lib/fx.ts`.

So the same €100 was worth 1 080 kr on the Overview tab and 1 104 kr on the
Investments tab. The live rate measured during this audit was **11.0448**, making the
hardcoded rate **2.3% wrong on every EUR amount in the app**.

The comment above the constant made the drift explicit — it read *"1 EUR ≈ 11.3 SEK"*
directly above a line saying `EUR: 10.8`. The two had been edited at different times.

**Root cause:** `convert()` was called *synchronously inside client components*
([transaction-list.tsx](app/dashboard/_components/transaction-list.tsx),
[budget-manager.tsx](app/dashboard/_components/budget-manager.tsx),
[goals-panel.tsx](app/dashboard/_components/goals-panel.tsx)), where an async rate
fetch is impossible. The hardcoded table wasn't laziness; it was forced by where the
conversion happened.

**Fix:** [lib/fx.ts](lib/fx.ts) is now the single rate authority for the whole app.
All conversion moved to the server in [app/dashboard/page.tsx](app/dashboard/page.tsx),
which passes pre-converted values (`amountDisplay`, `limitDisplay`, `allocatedDisplay`,
`targetDisplay`) to client components. The static table in
[lib/currency.ts](lib/currency.ts) survives **only** as an offline fallback, is
labelled as such, and its stale comment/value mismatch is corrected. The investments
panel now uses the identical converter as the cash side.

*Verified:* €100 converts to 1 104,48 kr on both sides.

#### 🔴 P0-2 · No historical FX — **FIXED**

Every amount was converted at *today's* rate, so a EUR salary recorded in 2024 changed
value whenever the rate moved. Last month's "net" was not a fact; it drifted. For
someone tracking a currency transition into SEK, that is exactly the number that must
stay still.

**Fix:** added `fxRateToSek Decimal? @db.Decimal(18,6)` to `Transaction`
(migration `20260727225801_transaction_fx_rate`). `addTransaction` and
`updateTransaction` stamp the live rate at write time; the dashboard prefers a row's
frozen rate and falls back to today's only when it's `null`.

*Verified:* a transaction of €100 with a frozen rate of 9.5 rendered as **950,00 kr**,
not the 1 104 kr today's rate would give.

> **Note on your existing 211 rows:** they were left at `fxRateToSek = null`
> deliberately. Backfilling them with today's rate would *assert* that a 2024
> transaction was recorded at a 2026 rate — inventing data. They fall back to the live
> rate, which is what they did before, only now with an accurate rate.

#### 🟡 P1-1 · Budgets and goals convert at today's rate — by design, worth knowing

Unlike transactions, budgets and goals are forward-looking targets, so they convert at
the current rate. This is correct, but means a EUR-denominated budget limit shifts
slightly in SEK terms day to day. Consider showing the native amount alongside.

### 2.2 Aggregates & data volume

#### 🔴 P0-3 · Headline totals silently truncated at 1000 rows — **FIXED**

`app/dashboard/page.tsx` loaded transactions with `take: 1000` and then derived the
summary cards, the spending pie *and* the trend chart from that array. Past 1000 rows
in a window — very reachable on "All time" — every headline number was quietly wrong,
with nothing in the UI to indicate it. The trend chart compounded this: it anchored its
first bucket on `transactions[transactions.length - 1].date`, which after truncation is
"the oldest row that survived the cap", not the oldest transaction.

**Fix:** all aggregates now come from `groupBy` queries evaluated by Postgres over the
whole window, grouped by `fxRateToSek` so per-row historical rates survive aggregation.
The trend groups by `date` (which collapses to one row per day, since dates come from a
date-only input) and the "All time" anchor is a dedicated `findFirst`. The list keeps a
cap for payload size but now reports the true count and warns when it bites:
*"showing the 1000 most recent of 1202 in this period"*.

*Verified:* seeded 1202 rows; expenses rendered **12 042,00 kr** — the exact
full-dataset total — while the list correctly received 1000 rows and `total: 1202`.

Sorting by amount was also fixed: it sorted on the raw number, so 100 EUR ranked below
200 SEK. It now sorts on the converted value.

#### 🟡 P1-2 · No pagination on the transaction list

The cap is now honest but still a cap. Filters run client-side over the loaded page, so
proper server-side pagination means moving filters server-side too. Worth doing once
history is long enough to matter — not before.

### 2.3 Investments

#### 🔴 P0-5 · Pence-quoted holdings valued 100× too high — **FIXED**

Yahoo reports London-listed securities in **`GBp` (pence)**, not `GBP`. Frankfurter has
no `GBp` rate, so `lib/fx.ts` fell through to its final branch — `return amount` — and
the price passed through unconverted. A holding of `VOD.L` would have been valued at
**100× its true worth**, silently inflating portfolio value and P&L.

**Fix:** normalised at the source in [lib/market.ts](lib/market.ts) — `GBp`, `ZAc`
(South African cents) and `ILA` (Israeli agorot) are divided by 100 and reported in
their major unit.

*Verified:* `VOD.L` now returns **1.2015 GBP** instead of 120.15 GBp. `IWDA.AS`
(already major-unit) is unaffected at 124.75 EUR.

#### 🟡 P1-3 · Unbatched quote requests, blocking render

`getQuotes` issues one HTTP request per symbol and the dashboard `await`s all of them
before first paint — even when you're looking at the Overview tab. Yahoo's
`/v7/finance/quote` endpoint accepts comma-separated symbols; one call would do.
Better still, wrap the investments panel in `<Suspense>` so the page paints immediately.

#### 🟡 P1-4 · Unofficial, unauthenticated market data

`lib/market.ts` uses Yahoo's undocumented endpoints with a spoofed User-Agent. The file
already acknowledges this. It will break without warning eventually; the abstraction
behind `getQuote`/`searchSymbols` is the right shape to swap providers.

#### 🟠 P2-1 · No holding edit UI

`updateHolding` exists in [app/actions/holdings.ts](app/actions/holdings.ts) and is
fully wired for ownership — but nothing calls it. Same gap the edit-transaction UI used
to have.

#### 🟠 P2-2 · `buyCurrency` is a free-text field server-side

Zod validates it as `z.string().min(1).max(8)`. The UI offers a fixed list, so this
isn't reachable through the app, but a crafted request could store `"ABCD"`, which
would throw a `RangeError` inside `Intl.NumberFormat` when rendered. Validate against
an enum.

### 2.4 Transactions & categories

#### 🔴 P0-4 · Edit could not clear a field — **FIXED**

`updateTransaction` read optional fields as `formData.get(x) || undefined`. Prisma
treats `undefined` as *"leave unchanged"*, so emptying a description and saving did
nothing — silently. There was also no way to remove a category once set, since the
`Select` had no empty option.

**Fix:** a dedicated update schema now distinguishes *absent* from *cleared*, mapping
`""` to `null` (a real SQL `NULL`). The edit dialog gained a **"No category"** option,
using a sentinel value because Radix `Select` reserves `""`.

*Verified end-to-end through the real Server Action:* a row went from
`description: "please clear me", categoryId: <id>` to `description: null,
categoryId: null`.

#### 🟡 P1-5 · Unhandled DB errors crash the page

Only `categories.ts` wraps its write in `try/catch`. An amount exceeding
`Decimal(12,2)` threw a raw Prisma error with no `error.tsx` anywhere in `app/` to
catch it — an unstyled Next.js crash screen. I added a `MAX_AMOUNT` bound to the Zod
schema so this specific case now returns a field error, **but the general gap remains**:
add `app/error.tsx` and `app/global-error.tsx`, and wrap the remaining writes.

#### 🟠 P2-3 · Destructive deletes have no confirmation and no undo

Transactions, categories, holdings and goals all delete on a single click. Deleting a
category *also* silently deletes its budget — `Budget.category` is `onDelete: Cascade`
in [prisma/schema.prisma](prisma/schema.prisma), while transactions are correctly
preserved via `SetNull`. That asymmetry is invisible to the user. Add a confirm dialog
that names the collateral damage.

#### 🟠 P2-4 · No upper bound on transaction dates

You can record a transaction dated year 3000, which would stretch every chart axis.

### 2.5 Budgets & goals

#### 🟠 P2-5 · Budgets ignore the selected period

Budgets always evaluate against the current calendar month — deliberate, and commented
as such — but the tab header reads "Monthly budgets · this month" while the page header
shows the *selected* period. Selecting "Last 6 months" leaves two different time
concepts on screen with no explanation.

#### 🟠 P2-6 · "Savings pot" conflates cash with investments

The pot is all-time cash net. It ignores the investment portfolio entirely and assumes
every krona you've ever held was logged as income — so a pre-existing bank balance
makes it read low, while money moved into ETFs is double-counted as still-available
cash. A true net-worth figure (cash + portfolio) would be more honest, and it's a small
change given both numbers are already computed on the same page.

#### 🟠 P2-7 · Goal allocation replaces rather than adds

`saveAllocation` sets the absolute value, but the input is labelled only
"New amount (SEK)". Users will read that as "add this much". Either relabel to
"Set total allocated" or make it additive.

#### 🟡 P1-6 · `deleteBudget` always reports success

Every sibling action checks `result.count` and returns "not found" on zero.
`deleteBudget` returns `{ success: true }` unconditionally, so a no-op looks like a
success. Two-line fix, kept out of this pass to hold scope.

### 2.6 Cross-cutting

#### 🔴 Dev server did not start — **FIXED**

`tailwind.config.ts` used `plugins: [require("tailwindcss-animate")]`. Node 20+ loads
the `.ts` config as ESM, where `require` is undefined, so `next dev` crashed on first
CSS compile with `ReferenceError: require is not defined`. The production build was
unaffected, which is why it went unnoticed. Converted to a static `import`.

#### 🟡 P1-7 · No tests, no CI

Zero test files in a repo doing money arithmetic across currencies. The pure functions
in `lib/` — `bucketsFor`, `resolvePeriod`, `sekPerUnit`, `normaliseQuote` — are
side-effect-free and would be cheap, high-value unit tests. **This is the single
highest-leverage P1.** Every P0 above would have been caught by one.

#### 🟡 P1-8 · Whole dashboard computes on every load

All five tabs' data is fetched and computed server-side on every request, then Radix
mounts only the active panel — so you pay for the Investments tab (including two
external API calls) while looking at Overview. `<Suspense>` boundaries per tab would
fix both latency and the external-API coupling.

#### 🟡 P1-9 · Period boundaries are server-timezone dependent

`resolvePeriod` builds boundaries with local-time constructors (`new Date(y, m, 1)`)
while dates are stored at UTC midnight. On a UTC host (Vercel) this aligns; in a
negative-offset timezone, boundary-day transactions fall outside their own month.
Normalise to UTC in `lib/period.ts`.

#### 🟠 P2-8 · Dark mode is fully built and unreachable

`globals.css` defines a complete `.dark` variable set and `tailwind.config.ts` sets
`darkMode: ["class"]` — but nothing ever adds the class. A toggle is nearly free.

#### 🟠 P2-9 · `formatCurrency` hardcodes the `sv-SE` locale

Every currency renders with Swedish conventions regardless of which it is.
Reasonable for a Sweden-based user; worth knowing it's a deliberate-looking accident.

#### 🟠 P2-10 · Accessibility and empty states

Transaction rows are `div`s rather than a semantic list/table; charts have no text
alternative; and a brand-new account sees empty cards with no onboarding cue.

---

## Step 3 — Roadmap

### Quick Wins

| Feature | Effort | Impact | Touches |
|---|---|---|---|
| **Net-worth card** (cash + portfolio in one figure) | ~half day | High | `dashboard/page.tsx` — both numbers are already computed on the same render; this is mostly presentation, and it fixes the P2-6 confusion |
| **Recurring transactions** | 1–2 days | High | New `RecurringRule` model + a "due" list with one-click confirm. Rent, tuition and utilities are most of a student's ledger; typing them monthly is the main reason finance apps get abandoned |
| **CSV import / export** | 1–2 days | High | New action + upload UI, reusing the existing Zod schemas. Export is your escape hatch from vendor lock-in; import is how a Swedish bank's statement gets in without manual typing |
| **Unit tests for `lib/`** | ~1 day | High | Vitest over `bucketsFor`, `resolvePeriod`, `sekPerUnit`, `normaliseQuote`. Would have caught all five P0s |
| **Delete confirmations + dark-mode toggle** | ~half day | Medium | The CSS already exists; the guardrails don't |

### Moonshots

| Feature | Effort | Impact | Notes |
|---|---|---|---|
| **AI auto-categorisation** | 1–2 weeks | High | Classify from the `description` field at write time, with a confidence threshold and a one-tap correction that feeds back. The `Category` model and the description field already exist — this is the single biggest reduction in manual effort, and the most natural fit for this codebase |
| **Bank sync** | 3–6 weeks | Very High | Tink or GoCardless Bank Account Data both have strong Nordic coverage — realistic for Swedish banks in a way Plaid isn't. Needs a `BankAccount` model, OAuth flow, encrypted token storage, and a dedupe strategy against manual entries. This is the feature that turns the app from a diary into a dashboard |
| **Envelope budgeting (YNAB-style)** | 2–3 weeks | High | Give every krona a job; roll unspent budget forward month to month. Requires a monthly budget-period model rather than today's single row per category, plus a rollover ledger |
| **"Stockholm runway" forecaster** | 1–2 weeks | Very High | Project months-of-cash-remaining from the trend the app already computes, with SEK/EUR sensitivity. Directly serves the reason this app exists: knowing whether the money lasts through the degree |

---

## Suggested sequencing

1. **Add `app/error.tsx` + `app/global-error.tsx`** — the last unguarded crash path (P1-5).
2. **Unit-test `lib/`** — lock in the five P0 fixes before building on them (P1-7).
3. **Fix `deleteBudget`'s return and normalise period boundaries to UTC** — small, contained (P1-6, P1-9).
4. **`<Suspense>` per tab + batched quote call** — biggest perceived-performance win (P1-3, P1-8).
5. **Net-worth card**, then **recurring transactions** — the two highest impact-to-effort features.
6. **Close the signup hole**, then deploy.
7. **CSV import/export**, then reassess whether bank sync is worth the integration cost.

---

## Appendix — changes made in this pass

| File | Change |
|---|---|
| [lib/fx.ts](lib/fx.ts) | Rewritten as the single FX authority: `getRates`, `sekPerUnit`, `makeConverter` |
| [lib/currency.ts](lib/currency.ts) | Static table demoted to documented offline fallback; stale 10.8/11.3 mismatch corrected |
| [lib/market.ts](lib/market.ts) | `normaliseQuote` for `GBp`/`ZAc`/`ILA` minor units |
| [lib/period.ts](lib/period.ts) | Extracted `granularityFor` so bucket edges and labels can't drift |
| [prisma/schema.prisma](prisma/schema.prisma) | `Transaction.fxRateToSek` (migration `20260727225801_transaction_fx_rate`) |
| [app/actions/transactions.ts](app/actions/transactions.ts) | Freeze FX rate on write; nullable update schema so fields can be cleared; `MAX_AMOUNT` bound |
| [app/dashboard/page.tsx](app/dashboard/page.tsx) | All aggregates via `groupBy`; all conversion server-side; true list count |
| [transaction-list.tsx](app/dashboard/_components/transaction-list.tsx) | Consumes pre-converted amounts; truncation notice; sorts by converted value |
| [budget-manager.tsx](app/dashboard/_components/budget-manager.tsx) · [goals-panel.tsx](app/dashboard/_components/goals-panel.tsx) | Consume pre-converted amounts |
| [edit-transaction-dialog.tsx](app/dashboard/_components/edit-transaction-dialog.tsx) | "No category" option; sends explicit clears |
| [tailwind.config.ts](tailwind.config.ts) | ESM `import` instead of `require()` — unblocks `npm run dev` |

**Verification performed:** `npx tsc --noEmit` and `npm run build` clean; live FX and
market-data calls exercised against the real providers; aggregate parity checked
against an uncapped brute-force scan of all 211 real rows (exact match); a throwaway
account seeded with 1202 rows confirmed the aggregate and truncation behaviour; field
clearing and FX stamping verified end-to-end through the real Server Action; and the
cross-user ownership guard re-confirmed. All test data and scratch files were removed —
the database is back to its original 211 transactions, 1 user, 8 categories.
