# Gurusamy Cardamom Management System

This project is a web-only React + Vite application for managing cardamom stock records.

Commands:

- `npm run dev` starts the local development server.
- `npm run build` creates the production build in `dist`.
- `npm run preview` previews the production build locally.

The application runs entirely in the browser and uses `public/cardamom.jpeg` as the background image.

## Supabase environment setup

For local development, copy `.env.example` to `.env` and set:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Restart `npm run dev` after changing `.env`.

## Secure first Super Admin setup

## Deploy the manage-users Edge Function

Link and deploy the function from the project directory:

```bash
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase functions deploy manage-users
```

The function verifies the caller itself, so it does not need Supabase gateway
JWT verification. The local `supabase/config.toml` sets `verify_jwt = false`.

Check deployment and configuration:

```bash
curl -i -X OPTIONS "https://YOUR_PROJECT_REF.supabase.co/functions/v1/manage-users"
curl -i -X POST "https://YOUR_PROJECT_REF.supabase.co/functions/v1/manage-users" \
  -H "apikey: YOUR_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{"action":"invalid"}'
```

An HTTP 404 means the function is not deployed to that project. HTTP 401/403
means the function is reachable; use the app message or Edge Function logs to
resolve authentication or role configuration.

Set these secrets in **Supabase Dashboard → Edge Functions → manage-users → Secrets**:

- `SUPABASE_SERVICE_ROLE_KEY`
- `FIRST_SUPER_ADMIN_SETUP_SECRET`

Do not put either secret in Vite variables or repository files.

After running the RBAC migration and deploying the `manage-users` Edge Function,
configure this server-only Supabase Edge Function secret:

- `FIRST_SUPER_ADMIN_SETUP_SECRET`

Choose a strong random value and keep it outside source control and outside
the Vite frontend. Call the setup action once with the secret in the request
header:

```bash
curl -X POST "$SUPABASE_URL/functions/v1/manage-users" \
  -H "apikey: $SUPABASE_ANON_KEY" \
  -H "Authorization: Bearer $SUPABASE_ANON_KEY" \
  -H "x-setup-secret: $FIRST_SUPER_ADMIN_SETUP_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"action":"setup","name":"Project Owner","email":"owner@example.com","password":"replace-with-a-strong-password"}'
```

The setup endpoint creates only one Super Admin and refuses all later setup calls.
Admin and regular User accounts must be created through the authenticated app
flow or the `manage-users` Edge Function. Do not add the setup secret or
service-role key to Vite environment variables.

## Initial account bootstrap

After RBAC migration, use `supabase/bootstrap_initial_accounts.sql` in the
Supabase SQL editor if the three Auth users already exist:

- `harishhari3291@gmail.com` — Super Admin
- `8270153291@user.local` — Admin
- `9961153291@user.local` — User

Set or reset passwords in Supabase Dashboard > Authentication > Users. Do not
write passwords into SQL migration or backup scripts.

## Database backup and reset

Before any reset, run `supabase/backup_before_reset.sql` in the Supabase SQL
editor and verify the `reset_backup_20261122` schema. The destructive
`supabase/reset_after_confirmation.sql` script is disabled until the project
owner explicitly confirms it. Do not run it without a complete backup and
approval.

For GitHub Pages, configure repository Actions variables/secrets named `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. The included deployment workflow passes them into `npm run build`; Vite replaces them in the hosted JavaScript bundle.

## Cloudflare Workers deployment

The repository includes `wrangler.toml` and `.github/workflows/deploy-workers.yml`.
Add these GitHub Actions secrets:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `VITE_APP_UPDATE_MANIFEST_URL` (optional)

The workflow builds Vite with the Supabase values before deploying `dist` to the Worker.
Run the workflow manually once from the Actions tab after adding the secrets.

## Customer selection and manual WhatsApp notifications

Run `supabase/customer_selection_ownership_migration.sql` in the Supabase SQL
editor after the RBAC migration. It updates the stock ownership trigger to
respect the selected registered customer profile ID; it does not create tables,
change customer records, or rewrite historical stock records.

After that migration, apply `supabase/customer_stock_isolation_migration.sql`.
It requires a registered USER profile ID on every new stock insert, stores that
ID in both `owner_id` and `user_id`, and scopes USER reads to the canonical
customer ID. It does not update historical stocks. Before any historical
ownership correction, run `supabase/inspect_customer_stock_isolation.sql` and
confirm the transaction ID and linked profile with the owner. Never reassign
the reported 2026-11-24 row without explicit confirmation.

Then apply `supabase/stock_admin_managed_customer_read_migration.sql`. It
allows an Admin to read stock rows linked by customer ID to profiles assigned
to that Admin (`profiles.created_by`), while retaining rows explicitly managed
by that Admin (`stocks.admin_id`). The earlier stock read policy did not include
the customer-profile assignment relationship, so RLS could return zero visible
rows without an error. Super Admin access is based on the `SUPER_ADMIN` profile
role, and regular User access is limited to the canonical customer ID
(`coalesce(owner_id, user_id)`). The policy does not depend on `round_id`, so
historical rows without a round remain visible. This migration changes
visibility only and does not modify stock data. Supabase SQL migrations are
separate from `npm run build` and `npx wrangler deploy`; apply this policy
migration in the Supabase SQL Editor after the ownership migrations.

Add Stock, Stock In, and Stock Out load customers from the existing `profiles`
table. After a successful insert, an Admin can open the customer's official
`wa.me` chat with a prefilled English, Tamil, or Malayalam message. The Admin
must press Send in WhatsApp. No WhatsApp/SMS provider, paid API, Edge Function,
or additional secret is required for this click-to-chat flow, and the app does
not report message delivery.

The existing provider-based notification Edge Function and notification
database tables are separate legacy functionality; stock forms do not invoke
them for these transactions.

## Customer-specific rounds and PDF reports

The existing `stock_rounds` table stored customer names and phone numbers but
not a customer profile ID, and stock records had no round ID. The Admin round
view also treated all loaded rounds as the selected customer's rounds, which
could expose another customer's active round to the start/finish logic.

After the RBAC and customer-selection ownership migrations, and after reviewing
any historical stock ownership that must not be changed without approval, apply
`supabase/customer_rounds_and_stock_report_migration.sql` in the Supabase SQL
Editor. It adds `customer_id` and `round_id`, backfills only unambiguous
historical matches by registered mobile number, removes global unique indexes
on open status/round number, and adds customer-specific constraints and an
atomic round-start RPC. It also repairs legacy stock customer IDs only when a
valid profile ID or unique registered mobile identifies the customer. Stock
inserts are linked to that customer's active round. Existing stock and round
rows are not deleted.

Apply `supabase/stock_movement_type_migration.sql` to persist each stock row's
movement as `in` or `out`. It backfills the legacy Stock Out indicator from the
existing required reason (or negative after-dry weight) without changing stock
weights, bag counts, or ownership. Reports use this explicit movement type for
classification and colour styling; older schemas continue using the legacy
indicator until the migration is applied. The Report page and PDF share the
same customer-, date-, and round-filtered transaction set and summary totals.

The migration stops if it finds duplicate historical round numbers, multiple
active rounds for one customer, or an active round it cannot match to a
registered profile. Resolve those exact conflicts without deleting history,
then rerun the migration. Historical finished rounds with no unique mobile
match remain intact but unassigned; do not identify a customer by name alone.
Customer-selected PDFs filter stock and round rows by their database IDs.
Stock rows whose owner cannot be resolved from an existing user ID or unique
registered mobile remain unchanged and are not attributed to a selected
customer.

## Android / APK build

The existing React, Supabase, authentication, roles, and database data are shared by both the website and Android app.

From the project folder, run these commands one at a time:

```bash
npm install
npm run build
npx cap sync android
npx cap open android
```

In Android Studio, use **Build > Build Bundle(s) / APK(s) > Build APK(s)**.
The debug APK will be written to:

`android/app/build/outputs/apk/debug/app-debug.apk`

Keep `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env` or `.env.production` for local builds. Never add a Supabase service-role or secret key to Vite environment variables.

