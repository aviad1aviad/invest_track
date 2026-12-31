# invest_track — Claude Code Guide

## Project Overview

Personal finance tracker for Israeli users. React SPA with Hebrew RTL UI, Firebase Firestore for persistence, localStorage fallback. Deployed on Vercel via GitHub (`aviad1aviad/invest_track`).

## Commands

```bash
npm start        # dev server (http://localhost:3000)
npm run build    # production build — MUST pass before committing
```

CI (`react-scripts build` with `CI=true`) treats ESLint warnings as errors. Always run `npm run build` before committing.

## Architecture

**Auth / multi-user**: Firebase Auth with Google sign-in (`signInWithPopup`). `App` waits on `onAuthStateChanged`; signed-out → `LoginScreen`; signed-in → `<AppProvider key={user.uid} user onLogout>`. `useApp()` also exposes `user` and `logout`.

**State**: Single `useReducer` in `AppContext` (`src/context/AppContext.js`). All pages consume `const { state, dispatch } = useApp()`. Persisted per user to Firestore `users/{uid}` + localStorage key `investTrackData_{uid}` on every state change. Legacy `userData/main` is read once on a user's first login (if rules allow — owner only) and offered for migration.

**Firestore rules**: `firestore.rules` in repo root (paste into Firebase Console → Firestore → Rules; not auto-deployed). Users access only `users/{their uid}`.

**`sanitize(val)`** — strips `undefined` fields before writing to Firestore. Any new fields added to state objects must be defined (not `undefined`) or Firestore writes will throw.

**Routing**: Tab-based in `App.js` (no React Router pages). `TABS` array + `renderPage()` switch.

## Pages / Key Files

| File | Purpose |
|------|---------|
| `src/App.js` | Tab nav, DataControls (import/export JSON + Excel) |
| `src/context/AppContext.js` | Global state, reducers, Firestore sync, auto-snapshot logic |
| `src/pages/Dashboard.js` | KPIs, historical LineChart, global allocation pie, InsightsCard |
| `src/pages/Expenses.js` | Fixed monthly expenses, category pie |
| `src/pages/Incomes.js` | Income sources, category pie |
| `src/pages/Savings.js` | Pension / hishtalmut / gemel / keren-hishtalmut |
| `src/pages/Investments.js` | Securities, provident funds, USD lots |
| `src/pages/CreditTracker.js` | Credit card Excel import + transaction management |
| `src/utils/insights.js` | Domain-specific insight generators (expenses, savings, investments, dashboard) |
| `src/utils/priceService.js` | Live Israeli security prices via API |
| `src/utils/exchangeRate.js` | Live USD/ILS rate |
| `src/firebase.js` | Firebase init (Firestore + Auth with Google provider) |

## CSS Conventions

- `src/pages/Page.css` — shared across all pages: table, card, filter bar, pie/legend layout classes
- Each page has its own `.css` file for page-specific styles
- RTL everywhere (`dir="rtl"` on root `<div class="app">`)
- Responsive breakpoints: 900px (tablet), 700px (mobile), 480px (small mobile)
- Color palette: primary `#4361ee`, warn `#f7932a`, danger `#c0392b`, success `#1a7a4a`

## State Shape

```js
{
  expenses: [],          // { id, domain, name, amount, paymentMethod, paymentEntity }
  incomes: [],           // { id, domain, name, amount }
  savings: [],           // { id, name, type, managingCompany, fundNumber, currentAmount,
                         //   totalDeposits, depositFee, accumulationFee, lastUpdated }
  investments: [],       // { id, name, type, investmentHouse, securityNumber, currency,
                         //   entryType, unitCount, unitPriceAgorot, currentValue,
                         //   currentValueUSD, currentExchangeRate, totalDeposits,
                         //   accumulationFee, lots[], lastUpdated }
  snapshots: [],         // { date, totalSavings, totalInvestments, grandTotal,
                         //   savingsDetail[], investmentsDetail[] }
  creditDomainMap: {},   // { creditCategory: expenseDomain } — planned vs actual link
  creditTransactions: [] // { id, date, billingDate, description, amount, branch,
                         //   category, manual, cardName }
}
```

## CreditTracker — Excel Import

Supports Israeli credit card Excel exports (כאל, ויזה, מסטרקארד, etc.). Two-step import:
1. **Column mapping** — auto-detects columns from header row, user can override with dropdowns, 5-row highlighted preview
2. **Classify & review** — auto-classifies by RULES (keyword→category), unclassified rows shown in separate tab

Key functions in `CreditTracker.js`:
- `detectColumns(header)` — maps header cells to `{ dateCol, billingDateCol, descCol, amountCol, branchCol }`
- `parseWithCols(allRows, headerIdx, cols)` — extracts transactions from raw rows
- `parseIsraeliDate(val)` — handles Excel serial numbers and DD/MM/YYYY strings
- `autoClassify(description)` — keyword-based category matching

## ESLint Gotchas

- **No unused imports** — removing a recharts import you don't use (`Legend`, etc.) is required
- **Regex escapes** — use `[-/.]` not `[\/\-\.]`
- **`useMemo` deps** — derived arrays used in dependency arrays must be stabilized with `useMemo`
- **No unused state vars** — if you add `useState` pairs, use both or remove

## Insights (`src/utils/insights.js`)

Four exported functions: `getExpenseInsights`, `getSavingsInsights`, `getInvestmentInsights`, `getDashboardInsights`. Each returns `[{ type, message, level }]` where `level` is `'info' | 'warn' | 'danger'`.

Israeli benchmark thresholds used:
- Savings accumulation fee: warn >0.5%, danger >1%
- Deposit fee: warn >3%, danger >5%
- Savings rate (income vs expenses): good ≥20%, warn 10–19%, danger <10%
- Stale savings data: >6 months; stale investment prices: >30 days
- Portfolio concentration: warn >50% single asset, danger >75%

## Changelog

### 2026-12-03 (session 10)
- **Multi-user** — Google sign-in (`firebase.js` exports `auth`, `googleProvider`); login screen + user box with logout in sidebar; data moved from `userData/main` to `users/{uid}`; per-uid localStorage key; one-time migration prompt from legacy doc on first login; `firestore.rules` added. Step 1 of turning the site into an installable Android app.
- **Distribution decision** — no Google Play, no APK for now: users install via Chrome "Add to home screen" (existing `manifest.json` is enough). Home-screen widget deferred (would need Capacitor + native Google sign-in with SHA-1). User declined status-bar color / install button / maskable icon polish.
- **index.html** — Hebrew meta description + Open Graph tags for link previews.

### 2026-12-07 (session 10, cont.)
- **CreditTracker: pie title total fix** — the amount next to selected categories used `totalAmount` (all-months sum from the table) while the pie shows monthly averages; now uses `selectedPieTotal` (sum of selected categories from `categoryPieData`, same basis as the legend), and is shown for a single selected category too.

### 2026-12-31 (session 11)
- **Save safety** — if the Firestore read fails, `AppContext` sets `cloudError` and never syncs (no localStorage→cloud overwrite); `CloudErrorBanner` in `App.js` shows "אין חיבור לענן… שינויים לא יישמרו" + retry.
- **Refunds kept with minus sign** — `parseAmount` returns a signed amount (`-120`, `120-`, `(120)` → negative; previously `Math.abs` turned refunds into charges). `parseWithCols` keeps negatives (drops only empty/zero). User chose NOT to auto-drop them (fear of losing real charges): refunds show in green with a "זיכוי" tag (`fmtAmount`), "↩️ זיכויים בלבד" filter toggle (`filterRefunds`), import alert with the refund count; user deletes manually. Negatives reduce totals. Transaction form accepts negative amounts. Refunds imported before this change remain as positive amounts.
- **Duplicate import guard: not wanted** (user decision) — importing the same file twice still adds duplicates.
- **Dashboard: מאזן חודשי table** — replaces the single balance KPI. Columns כולל/ללא חיסכון; rows: fixed incomes, fixed expenses, actual credit (monthly avg), מאזן קבוע (incomes − fixed), מאזן אמיתי (incomes − actual credit, incl. savings only), פער בפועל מול מתוכנן (credit − fixed). `isSavingsCategory` accepts both `חיסכון` (expenses domain) and `חסכון` (credit category).
- **CreditTracker: anomalies card** — categories in the selected/latest month ≥ ₪200 and ≥ 25% above their average in other months (or new); click filters to that category.
- **Mobile fixes** — ✏️ edit button on credit mobile cards; Savings mobile list uses `filteredSavings`.
- **Not done (user deferred)**: card-charge rows in bank imports double-counting card transactions.
- **Planned**: align category lists across incomes, fixed expenses and credit so comparisons can be made per category, not only totals (note the current `חיסכון`/`חסכון` spelling mismatch).
- **Dashboard redesign v2** (second user mockup + spec; UI only, same data/logic) — header: range picker (6/12 months/all; drives the chart + sparklines) and "+ הוספה מהירה" dropdown that navigates to the relevant tab (`Dashboard` gets `onNavigate` from `App`). KPI row of 4 (`KpiCard`): סה"כ נכסים (+% since the 1st, blue sparkline), חסכונות (grey mini bars), תיק השקעות (green profit pill, green sparkline), מאזן חודשי (incomes − fixed, pill with % of income). Main grid 2fr/1fr: area chart "צמיחת נכסים לאורך זמן" with legend + current amounts; summary card with progress bars (`BarRow`) for incomes/expenses and the 3 balance rows. Every amount/percent goes through `Num`/`Money` (`dir="ltr"`, `.num-ltr` = isolate + tabular-nums).
- **Look & feel (global)** — added `lucide-react`; sidebar emojis → lucide icons, sidebar `#0f172a`, active `#2f5bea`, content bg `#f8fafc`; `.card` = 16px radius + `#eef2f7` border + faint shadow (affects all pages); `InsightsCard` (all pages) uses lucide icons and pastel bordered rows. No Tailwind — spec classes implemented as plain CSS.
- **Planned vs. actual per category (mapping approach, user chose)** — new state `creditDomainMap` `{ creditCategory: expenseDomain }` (`''` = explicitly not linked), saved via `APPLY_CREDIT_SETTINGS` (`domainMap`). `src/utils/categoryMap.js`: `EXPENSE_DOMAINS` (now also used by Expenses.js), `getExpenseDomains` (only domains actually used in fixed expenses; suggestion list only if none), `guessDomain` (keyword guesses, e.g. מזון/מסעדות→אוכל, חסכון→חיסכון), `resolveDomain` (saved choice if that domain still exists, else guess). Settings modal ⚙️ has a "שיוך להוצאות הקבועות" section (pre-filled with guesses). CreditTracker card "מתוכנן מול בפועל לפי קטגוריה": per domain planned (fixed expenses) vs actual (selected month, or monthly avg), gap red if over plan, contributing credit categories listed under each row, "לא משויך" row last. Dashboard version: maybe later (user will decide).

### 2026-12-01 (session 9)
- **Snapshots: one per change-day in DB, monthly in UI** — removed the 20th-of-month schedule (`getScheduledSnapshotDate`/`isSnapshotDue`, which also had a UTC bug storing the 19th). `rootReducer` in `AppContext` upserts today's snapshot (local date) whenever `savings` or `investments` change; on load, a snapshot is taken if none exists for today. `TAKE_SNAPSHOT` upserts today's.
- **`src/utils/snapshots.js`** — `toMonthlySnapshots(snapshots)` returns one point per month (first snapshot month → current month): the latest snapshot dated ≤ the 1st of the month, falling back to the earliest one in that month; adds `label` (e.g. "נוב׳ 26"). Used by Dashboard, Savings, Investments history charts and per-item history modals.
- **CreditTracker: two monthly bar charts** — "ללא חסכון" (excludes category `חסכון`, green) above "הכל" (as before); `monthlyData` now has `totalNoSavings`.

### 2026-06-28 (session 5)
- **CreditTracker: multi-category filter** — replaced single category select with `MultiCategoryFilter` dropdown (checkboxes); clicking pie slices/legend rows toggles selection; pie dims non-selected; title shows combined total; table footer shows filtered total; filterCategories is `string[]`

### 2026-06-28 (session 4)
- **CreditTracker: unclassified filter** — toggle button "⚠️ לא מסווגים בלבד" in filter bar; filters table to show only transactions without category
- **CreditTracker: category rename** — ✏️ button per chip in CategorySettingsModal; inline input to rename; updates branchMap values + tracks renames object; `handleSaveSettings` applies renames to existing transactions before re-classifying
- **CreditTracker: bank Excel import** — source type toggle (💳/🏦) at top of ImportModal; stamps `sourceType: 'credit'|'bank'` on transactions; label changes; source type filter in filter bar; 💳/🏦 icon shown in table

### 2026-06-28 (session 3)
- **CreditTracker: custom categories + branch mapping** — new `⚙️ קטגוריות` modal; user defines category list (add/remove chips) and maps each known branch value to a category; saving re-classifies all existing transactions automatically (branch map → keyword fallback); categories + branchMap persisted in Firestore via `creditCategories` + `creditBranchMap` state fields
- **CreditTracker: month tabs** — pill-style tabs by billing month replace the month filter dropdown; all grouping (bar chart, pie, filter) now uses `billingDate` with `date` as fallback
- **CreditTracker: autoClassify** — split into `autoClassifyKeyword` (keyword-only) + `autoClassify(description, branch, branchMap)` (branch map takes priority); `parseWithCols` now accepts `branchMap` so imported transactions are classified immediately

### 2026-08-03 (session 8)
- **CreditTracker: edit + manual add** — new `TransactionFormModal` component (shared for add/edit); ✏️ button per row opens pre-filled form; "➕ הוסף הוצאה" button in page header opens blank form; all fields editable: description, amount, תאריך עסקה, תאריך חיוב, ענף, קטגוריה, כרטיס/חשבון, sourceType; edit dispatches `UPDATE_CREDIT_TRANSACTION`, add dispatches `ADD_CREDIT_TRANSACTIONS` with single-item array

### 2026-07-05 (session 7)
- **CreditTracker: bank import — correct Israeli date parsing** — Mizrahi bank exports numeric date cells with Excel format code `m/d/yy`. On Hebrew Windows this displays as D/M/YY (June 10) but XLSX parses the same serial as October 6 (American M/D/YY). Fix: `loadRawFile` now preprocesses numeric cells where `cell.z === 'm/d/yy'` by replacing the raw serial with its `XLSX.SSF.format` string (e.g. `"10/6/26"`), which `parseIsraeliDate` then reads correctly as June 10. Removed `skipFutureDates` flag and `swapDayMonth` checkbox — no longer needed.

### 2026-06-30 (session 6)
- **CreditTracker: date format toggle** — `parseIsraeliDate` now accepts `swapDayMonth` param; ImportModal adds "MM/DD/YYYY (אמריקאי)" checkbox in column mapping step (fixes Mizrahi bank date reversal); preview table also reflects the toggle
- **CreditTracker: KPI "הוצאה חודשית"** — replaced "סה"כ חיובים" with current/selected month total (`currentMonthTotal` useMemo); subtitle shows month name
- **CreditTracker: pie avg when all months** — `categoryPieData` divides by `allMonths.length` when no month filter; pie title shows "ממוצע חודשי לפי קטגוריה"; legend total shows "ממוצע חודשי"
- **Multi-category filter** — checkbox dropdown for selecting multiple categories to see combined totals
- **Bank Excel import** — multi-sheet detection; חובה column auto-detection; income rows auto-filtered
- **Category rename** — inline ✏️ edit per chip in settings modal; renames applied to existing transactions on save
- **Month tabs** — pill-style tabs by billing month replacing month filter dropdown
- **Unclassified filter** — toggle button to show only uncategorized transactions

### 2026-06-25 (session 2)
- **CreditTracker: Diners/Mastercard Excel fix** — `detectColumns` now strips `\r\n` from header cells (Mizrahi bank exports use multi-line cell headers); `loadRawFile` extracts global billing date from pre-header row `"עסקאות לחיוב ב-DD/MM/YYYY"`; `parseWithCols` accepts `globalBillingDate` fallback; UI shows green notice when billing date auto-detected; preview table renders Excel serial numbers as real dates
- **CLAUDE.md** — created this file (session 1)
- **CreditTracker: branch/domain column** — `detectColumns` now returns `branchCol`; stored on each transaction; shown in table and mobile cards
- **CreditTracker: billing date vs transaction date** — separate `billingDate` field; column mapping has optional "תאריך חיוב" selector; table shows billing date as primary with transaction date as small secondary when different
- **CLAUDE.md** — created this file

### Prior sessions
- **CreditTracker** — new 💳 tab: Excel import (2-step: column mapping → classify/review), auto-classify by Hebrew keywords, monthly bar chart, category pie, transactions table, bulk select/delete
- **Dashboard** — removed sub-pies; kept KPIs + historical LineChart + global allocation pie
- **Expenses / Incomes** — added category pie to each page
- **insights.js** — full rewrite: fixed `'תיק השקעות'` → `'חיסכון'` domain bug; added stale-price, same-company, concentration, savings-rate insights

## Deployment

Push to `master` → Vercel auto-deploys. Build must be clean (`npm run build` exits 0) for deployment to succeed.
