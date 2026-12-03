# Hazina

Hazina (Swahili for "treasury") manages a group's shared money: a club, a chama, a team, a welfare or savings group, or any group whose members pay in for activities and contributions. The treasurer records what comes in and what goes out, links each payment to the members and activity it's for, and gets reports ready for the group's meetings.

The full spec is in [docs/requirements.md](docs/requirements.md), and it's the source of truth for scope and rules.

## Where the project is

The prototype runs on manual entry and a demo dataset (spec §10). It's deployed on Vercel with a Supabase database, and sign-in is on.

| Phase (spec §11) | Status |
| --- | --- |
| 1. Scaffold and UI | Done: dashboard, light and dark theme, phone layout with a bottom tab bar |
| 2. Schema and seed | Done: schema and migrations, services layer, a demo year loaded through the services |
| 3. Manual entry | Done: members and payers, activities, money in and out, cash entries and deposits, the To sort inbox |
| 4. Activity status and kitty | Done: participants and who has paid, collected vs expected, budget vs actual, closing an activity, the kitty page |
| 5. Reports | Done: monthly meeting report, activity report and handover report, each viewable on screen or downloadable as PDF or Excel |
| 6. Statement import | Not started. Needs an anonymised M-PESA statement to test with, plus the open questions in spec §12 |
| 7. Matching automation | Not started |

What the app does today:

- **Home:** the group wallet with its kitty, held and not-sorted split, money in and out, the current activity, registration, recent transactions and the To sort queue.
- **Transactions:** the To sort inbox, where Hazina suggests and the treasurer confirms who paid and what for. Also add an entry (M-PESA, cash or bank transfer, money in or out) and record a cash deposit.
- **Members:** members and the payers linked to them: the member themselves, or someone paying on their behalf, such as a relative.
- **Activities:** fee suggested from the budget, fee locked once collection starts, expected participants, each member's standing (paid, late, partial or not paid), and close or reopen.
- **Kitty:** how the kitty is worked out, this year's totals, and a history with a running balance that always ends at the kitty figure.
- **Reports:** monthly (summary, then every transaction), per activity, and handover, each checking its own arithmetic.
- **Demo data:** a labelled demo year. Where it's allowed, clicking the **Demo data** badge offers **Reset demo**.

## Run it locally

You need Node 20.9 or newer (it's developed on Node 24).

```bash
npm install
cp .env.example .env.local   # then fill it in (see below)
npm run db:setup             # migrations + demo data
npm run dev                  # http://localhost:3000
```

**Without a Supabase database:** leave `DATABASE_URL` unset (or comment it out) and Hazina uses PGlite, a real Postgres running in-process and stored in `.data/pglite`. Sign-in still goes through Supabase Auth, so the `NEXT_PUBLIC_SUPABASE_*` keys and `AUTH_ALLOWED_EMAILS` are needed either way.

### Environment variables

| Variable | What it's for |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase Auth (Project Settings → API) |
| `AUTH_ALLOWED_EMAILS` | Emails allowed to sign in, separated by commas. Anyone else is turned away, even with a Supabase account. Empty means nobody can sign in. |
| `DATABASE_URL` | Supabase Postgres. Use the session pooler (port 5432) locally and for the scripts, and the transaction pooler (port 6543) on Vercel. Unset means local PGlite. |
| `HAZINA_DEMO` | `true` allows **Reset demo** on a production deployment. Always allowed in development. Remove it before real records go in. |

`.env.local` holds secrets and is never committed. [.env.example](.env.example) explains each value.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` / `npm run lint` | TypeScript and ESLint |
| `npm run db:migrate` | Apply `db/migrations` to whichever database `DATABASE_URL` selects |
| `npm run seed` | Replace every record with the demo year. Refuses a remote database unless `SEED_ALLOW_REMOTE=1` is set. |
| `npm run db:setup` | Migrate, then seed |
| `npm run db:reset` | Delete the local PGlite database and set it up again. Never touches a remote database. |
| `npm run db:generate` / `npm run db:studio` | Drizzle Kit: generate a migration from `db/schema.ts`, or browse the data |

## Deployment

- **Vercel:** deploys from `main`. Functions run in Frankfurt (`fra1`, set in [vercel.json](vercel.json)), next to the Supabase database in `eu-central-1`.
- **Vercel environment variables:** the same as above, with `DATABASE_URL` on the **transaction pooler (6543)**. The session pooler allows only 15 connections, which serverless functions use up.
- **Supabase:** keep sign-ups off (Authentication → Sign In / Providers). Create the treasurer's user by hand with **Auto Confirm User** ticked, and put that email in `AUTH_ALLOWED_EMAILS`. Row Level Security is on for every table, so the public key can't read data. All access goes through the server.
- **Changing an environment variable on Vercel:** redeploy afterwards. A deployment keeps the values it was built with.

## How the code is organised

```
app/                    pages (App Router); (dashboard)/ holds the signed-in screens
  api/reports/          PDF and Excel downloads
components/             UI, grouped by screen (dashboard, activities, members, reports…)
lib/
  services/             business rules: payments, expenses, activities, kitty, reports, demo
  repositories/         Drizzle queries, no rules
  data/                 read models for pages (sign-in check + request-time reads)
  */actions.ts          server actions: check the session, call a service, refresh the page
  reports/              PDF (@react-pdf/renderer) and Excel (exceljs) builders
  auth/                 Supabase sign-in, allow-list, session check
db/
  schema.ts, migrations/
  seed/                 demo scenario (data/) and its loader, used by npm run seed and Reset demo
proxy.ts                refreshes the session and sends signed-out visitors to /login
```

The rules the code relies on:

- **Layers:** UI → server actions → services → repositories → database. Business rules live only in services, and the seed goes through the same services as the forms.
- **Money:** stored as integer cents and never as floats. Times are shown in East Africa Time.
- **Store events, calculate totals.** Balances, the kitty, who owes what, and surpluses are always calculated, never stored. The one exception is an activity's result, which is fixed when it closes.
- **Checks:** every data read and every server action checks the signed-in user, so data stays protected even if the proxy is bypassed.
- **Self-checks:** the kitty history, the monthly report (start + in − out = end) and the activity report check their own sums and show a warning if they don't add up. The seed fails if the kitty doesn't reconcile.

## Next steps

1. **Phase 6, statement import:** upload a password-protected M-PESA statement PDF, parse and classify its rows (spec §5), and match them against the payments already recorded.
2. **Settle the open items in spec §12:** the wording for bank transfers, vendor Pochi payments and cash deposits.
3. **Before real records go in:** add a way to clear the demo data and start real books (not built yet), then remove `HAZINA_DEMO`.
