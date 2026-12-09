# Hazina

Hazina (Swahili for "treasury") is a funds management app for a church youth group. The treasurer uses it to record M-PESA and cash transactions, match payments to members and activities, check the books against the real M-PESA balance each month, and produce reports for the leaders' meeting.

The full scope and rules are in [docs/requirements.md](docs/requirements.md), which is the source of truth for this project. Read it before you change anything.

## Features

- **Group wallet.** Record money in (from members, guardians or church bank transfers) and money out (Send Money, Pochi la Biashara, Paybill, Buy Goods, cash). M-PESA entries need a receipt number, so the same transaction can't be recorded twice.
- **SMS paste.** Paste one or more M-PESA SMS messages and the form fills itself: receipt, amount, name, masked phone, date and type. If Hazina doesn't recognise a message, you get the manual form with the text kept as a note.
- **Members and payers.** A member can pay for themselves, or a parent or guardian can pay for one or more members. One payment can be split across members and activities.
- **Activities.** Each activity has a fee per member, a deadline and an optional budget (fixed and per-member costs, church support). Hazina suggests the fee from the budget. For each participant it shows Paid, Partial, Not paid or Late, plus collected vs expected and spent vs budget.
- **Kitty.** The reserve fund is calculated, never stored: wallet balance + cash on hand − money held for open activities. Closing an activity moves its surplus into the kitty or takes its shortfall from it.
- **Cash.** Cash entries count as cash on hand until a deposit to the group line is linked to them. A deposit is a transfer, never new income.
- **Monthly balance check.** The treasurer types in the actual M-PESA balance and cash count. Hazina compares them with its own figures and flags any difference.
- **Reports.** A monthly meeting report, activity reports and a handover report, downloadable as PDF and Excel.
- **Spreadsheet import.** CSV or Excel templates for one-off backfills of members, guardians and past transactions. Nothing is saved until you have seen a preview and its errors.
- **Demo data.** A believable year of invented data (about 40 members, registration, a closed camp, an open team building) with a "Demo data" badge and a Reset demo action.

PDF statement import is parked (see the decision in the requirements, section 1).

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router), React 19, TypeScript |
| UI | Tailwind CSS 4, shadcn/ui (Base UI), Recharts |
| Database | PostgreSQL on Supabase; [PGlite](https://pglite.dev) for local development and tests |
| ORM | Drizzle |
| Auth | Supabase Auth with an email allow-list |
| Reports | @react-pdf/renderer (PDF), exceljs (Excel) |
| Import | papaparse (CSV), exceljs (xlsx) |
| Hosting | Vercel (app) and Supabase (data) |

> **Note:** this version of Next.js has breaking changes compared with older releases. Before you write Next.js code, read the relevant guide in `node_modules/next/dist/docs/` (see [AGENTS.md](AGENTS.md)).

## Getting started

You need Node.js 20.9 or later and npm.

```bash
npm install
cp .env.example .env.local
```

### Option A: fully local (no accounts needed)

If `DATABASE_URL` is unset, Hazina runs a real Postgres in-process with PGlite and stores it in `.data/pglite`. To skip sign-in as well, edit `.env.local`: comment out `DATABASE_URL` and add:

```bash
AUTH_DISABLED=true
```

Then create the database, load the demo data and start the app:

```bash
npm run db:setup   # apply migrations + load demo data
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

PGlite allows only one process at a time, so stop `npm run dev` before you run any `db:*` or `seed` script.

### Option B: Supabase

1. Create a Supabase project.
2. Fill in `.env.local` with the project's URL, publishable key, secret key and the **session pooler** connection string (port 5432) as `DATABASE_URL`. If the password contains special characters, URL-encode them.
3. Set `AUTH_ALLOWED_EMAILS` to the treasurer's email, and create that user in Supabase (Authentication > Users).
4. In Supabase, turn off new sign-ups (Authentication > Sign In / Providers).
5. Apply the migrations with `npm run db:migrate`.
6. Optional: load demo data with `SEED_ALLOW_REMOTE=1 npm run seed`. **This replaces every record in that database.**

## Environment variables

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key |
| `SUPABASE_SECRET_KEY` | Supabase secret key (server only) |
| `AUTH_ALLOWED_EMAILS` | Emails allowed to sign in, comma-separated. If unset, nobody can sign in. |
| `AUTH_DISABLED` | `true` turns sign-in off everywhere. Use only while the database holds demo data. |
| `DATABASE_URL` | Postgres connection string. If unset, the local PGlite database is used. |
| `DATABASE_POOL_MAX` | Optional override for the connection pool size |
| `PGLITE_DIR` | Optional PGlite folder (default `.data/pglite`) |
| `HAZINA_DEMO` | `true` allows Reset demo on a production deployment that holds demo data |
| `SEED_ALLOW_REMOTE` | `1` lets `npm run seed` replace the records in a remote database |

`DARAJA_*` and `ANTHROPIC_API_KEY` in `.env.example` are reserved for later phases and are not used yet. Never commit `.env.local`.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript check with no output |
| `npm test` | Unit and service tests (Node test runner on in-memory PGlite) |
| `npm run db:generate` | Generate a new migration from `db/schema.ts` |
| `npm run db:migrate` | Apply migrations to the selected database |
| `npm run db:setup` | Migrate, then load demo data |
| `npm run db:reset` | Delete the local PGlite database and set it up again (refuses if `DATABASE_URL` is set) |
| `npm run seed` | Replace all records with the demo scenario |
| `npm run db:studio` | Open Drizzle Studio |

## Project structure

```
app/
  (dashboard)/        Home, transactions, members, activities, kitty, reports
  api/                Report downloads (PDF/Excel) and import templates
  login/              Sign-in page
components/           UI: shadcn/ui primitives (ui/), dashboard cards, forms, charts (viz/)
db/
  schema.ts           Drizzle schema
  migrations/         SQL migrations
  seed/               Demo seed script; data/ holds the scenario as plain data
lib/
  services/           Business rules (recordPayment, recordExpense, closeActivity, kitty…)
  repositories/       Drizzle queries
  data/               Read models for pages (each read checks the session)
  */actions.ts        Server actions called by forms
  sms/                M-PESA SMS parser and its tests
  import/             CSV/Excel import
  reports/            PDF and Excel report builders
  auth/               Session check and email allow-list
proxy.ts              Session refresh and sign-in redirects
tests/                Service tests
docs/requirements.md  Spec
```

### Layers

UI components → server actions → services → repositories → database.

- Business rules live **only** in `lib/services/`.
- The seed uses the same services as the forms, so demo data goes through the same validation.
- Totals such as balances, kitty, paid/owing and surplus are always calculated from stored events and never typed in by hand.
- Money is stored as integers (Ksh × 100), never as floats. Times are shown in East Africa Time.
- A payment's allocations must add up to its amount.
- An M-PESA entry counts as a duplicate only when its receipt, type, amount and direction all match an existing entry. The receipt alone is not enough, because one receipt can cover several rows.

### Security

`proxy.ts` redirects signed-out users, but it is not the real security check. Every data read (`lib/data/`) and every server action calls `requireUser()` in [lib/auth/session.ts](lib/auth/session.ts). That function verifies the Supabase session and checks the email against `AUTH_ALLOWED_EMAILS`.

## Deployment

The app is deployed on Vercel from GitHub, in the `fra1` region (see [vercel.json](vercel.json)), with data on Supabase.

- On Vercel, set `DATABASE_URL` to Supabase's **transaction pooler** (port 6543), not the session pooler. Serverless functions would quickly use up the session pooler's 15 connections. [db/client.ts](db/client.ts) adjusts the pool settings based on the port.
- PGlite can't run on Vercel. If `DATABASE_URL` is missing there, the app fails with a clear error.
- Set `HAZINA_DEMO=true` only on a deployment that holds demo data, and remove it before real records go in.

## Data and privacy

Use invented names and numbers only in seed data, fixtures and tests. Never commit real M-PESA statements or SMS messages. They contain other people's names and partial phone numbers.
