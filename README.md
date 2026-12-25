# Pocket

A multi-user monthly budget app: Next.js 16 (App Router), Supabase (auth, Postgres, row level security), Tailwind.

## Run it

```bash
npm install
npm run dev
```

`.env.local` starts with `DEMO_MODE=true`: no sign-in, sample data held in memory. Never use demo mode on a public site, because all visitors share the data.

## Connect Supabase

1. Create a project at supabase.com.
2. Open the SQL editor and run each file in `supabase/migrations` once, in name order. Do this **before** anyone signs up: a trigger gives each new account its workspace.
3. In Authentication > URL Configuration, set the Site URL and add `<your site>/auth/callback` and `<your site>/auth/callback?next=/app/settings` as redirect URLs.
4. Set up account emails, described below.
5. Put the project URL and publishable key in `.env.local`, then restart. This turns demo mode off.

## GitHub Actions

`.github/workflows/ci.yml` lints, type checks, tests and builds every push to `main` and every pull request.

The build reads its settings from a GitHub environment named `production` (Settings > Environments). Add these there as variables or secrets:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

Until they are set the build still runs and shows a warning. Do not add the Supabase secret key here: the build does not need it. The workflow does not deploy; see below.

## Hosting on Vercel

Vercel deploys every push to `main`.

1. Add the same two values under Environment Variables **before** deploying. They are built into the site, so changing one needs a new deployment.
2. In Supabase, set the Site URL to the live address and add its `/auth/callback` and `/auth/callback?next=/app/settings` as redirect URLs.
3. Do not set `DEMO_MODE`.

## Account emails

Pocket creates each account and sends every email itself through Resend. Supabase makes and checks the codes but sends nothing.

1. Verify a domain in Resend and create an API key with sending access.
2. In Supabase, open Settings > API Keys and copy a secret key.
3. Set `SUPABASE_SECRET_KEY`, `RESEND_API_KEY` and `EMAIL_FROM` where the app runs. MariaDB is also required, because it holds the sending limits.
4. Run `npm run db:setup`, then deploy.
5. In Supabase, turn off "Allow new users to sign up". Pocket's own sign-up still works, and nobody can go around it.

`SUPABASE_SECRET_KEY` bypasses all access rules. Keep it on the server, never in Git and never with a `NEXT_PUBLIC_` name. Wording lives in `lib/email.ts`, limits in `lib/email-limit.ts`.

## How it is built

| Path | Purpose |
| --- | --- |
| `lib/budget.ts` | Every calculation. Pure functions, tested. |
| `lib/import-workbook.ts` | Reads the Excel layout and reports figures that do not add up. |
| `lib/data/repository.ts` | The interface between the app and any database. |
| `lib/data/mariadb.ts`, `supabase.ts`, `demo.ts` | The implementations, and the copy to Supabase. |
| `mariadb/schema.sql` | MariaDB tables. |
| `supabase/migrations` | Tables, access rules, sign-up trigger. |
| `app/api/v1` | REST API. |

Money is stored as whole cents. "Saved" is always income minus spending.

### MariaDB as the main database

Set the five `MARIADB_*` values from `.env.example` and budgets live in MariaDB, with Supabase as the second copy. Leave them all empty and budgets live in Supabase only.

1. Create an empty database (MariaDB 11.4 or newer) and a user with rights on that database only.
2. Put the values in `.env.local`, then run `npm run db:setup` to create the tables. Running it again is safe.
3. Set the same values on the hosting service and deploy.

- **Accounts** (sign-in, username, name, telephone) always stay in Supabase.
- **First visit:** a person's budget is copied from Supabase the first time they open the app after the switch.
- **Second copy:** every change is queued in the same MariaDB transaction, then sent to Supabase after the response. A failed copy is retried after that person's next change.
- **No automatic failover:** if MariaDB is down, budgets are unavailable. To fall back, remove the `MARIADB_*` values and deploy. Changes made after that are only in Supabase, so do not switch back without copying them.
- **Use the same setting everywhere.** A copy of the app without the `MARIADB_*` values writes to Supabase only, and MariaDB never sees those changes.
- Deleting a user in Supabase does not delete their budget in MariaDB.

## API

Use the browser session, or `Authorization: Bearer <Supabase access token>`. Amounts are integer cents. Success returns `{ "data": ... }`, failure `{ "error": { "message", "fields"? } }`.

| Method | Path | |
| --- | --- | --- |
| GET | `/api/v1/summary?month=YYYY-MM` | All figures for a month |
| GET, POST | `/api/v1/transactions?month=YYYY-MM` | List, add |
| PUT, DELETE | `/api/v1/transactions/:id` | Replace, delete |
| GET, POST | `/api/v1/categories` | List, add |
| PUT, DELETE | `/api/v1/categories/:id` | Replace, delete |
| GET, POST | `/api/v1/planned` | List, add planned bills |
| PUT, DELETE | `/api/v1/planned/:id` | Replace, delete |
| POST | `/api/v1/planned/:id/pay` | Record payment, move to next due date |
| POST | `/api/v1/import` | Add many rows, skipping duplicates |
| GET | `/api/v1/export` | CSV of all transactions |
| GET, PUT | `/api/v1/profile` | Username, full name, optional telephone |
| GET, PUT | `/api/v1/workspace` | Name, currency, time zone, targets |

## Checks

```bash
npm test
npm run typecheck
npm run lint
```

`tests/schema.test.ts` runs the real migration on an embedded Postgres and checks that one account cannot reach another's data.
