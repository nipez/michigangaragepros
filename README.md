# Michigan Garage Pros

Two-sided local marketplace connecting Michigan homeowners with garage-door service companies.

## Stack

- **Next.js 16** (App Router) + TypeScript + Tailwind CSS v4
- **Deploy target: Cloudflare Workers** via [`@opennextjs/cloudflare`](https://opennext.js.org/cloudflare) (not classic Pages static hosting)
- **Database: Cloudflare D1** for leads, claim requests, and company profiles

## Cloudflare Workers Builds

This app must be a **Worker** with OpenNext — not a classic Pages static project.

Workers Builds is wired to GitHub (`main` + preview branches). Required commands:

| Setting | Value |
|---|---|
| **Build command** | `npm run cf:build` |
| **Deploy command (main)** | `npx wrangler deploy && npm run indexnow:postdeploy` |
| **Deploy command (other branches)** | `npx wrangler versions upload` |
| **Root directory** | `/` (repo root) |

If Git deploys fail with `Could not find compiled Open Next config`, the build command is missing or empty — set it to `npm run cf:build` and retry.

### IndexNow

After each production deploy, `indexnow:postdeploy` diffs the live sitemap against `data/indexnow-snapshot.json` and POSTs new/changed URLs to [IndexNow](https://www.indexnow.org/). It always exits 0 so a submit failure never fails the deploy.

| Item | Value |
|---|---|
| **Key file** | `https://michigangaragepros.com/427fa9d9fd78243932aba8b20d6f7afd.txt` (also `public/427fa9d9fd78243932aba8b20d6f7afd.txt`) |
| **Snapshot** | `data/indexnow-snapshot.json` (committed; refreshed locally after a successful submit) |

Manual runs:

```bash
# Diff sitemap and submit (writes snapshot on success)
npm run indexnow

# Dry-run: print JSON payload only
npm run indexnow -- --dry-run

# One-time full sitemap submit after the key file is live
npm run indexnow -- --force-all

# Single new blog article (or any URL)
npm run indexnow -- https://michigangaragepros.com/blog/your-slug/

# Helper unit checks
npm run test:indexnow
```

Set the Workers Builds **Deploy command (main)** to `npx wrangler deploy && npm run indexnow:postdeploy` (dashboard) so production deploys notify search engines automatically. After the first production deploy that publishes the key file, run `npm run indexnow -- --force-all` once, then commit the refreshed `data/indexnow-snapshot.json`.

Do **not** use classic Pages defaults like “framework: Next.js” + output directory `.next` / `out`.

### D1

```bash
npx wrangler login
npx wrangler d1 create michigangaragepros
```

Copy the returned `database_id` into `wrangler.jsonc` → `d1_databases[0].database_id`, commit, then:

```bash
npm run db:migrate:remote
```

Confirm **Bindings** shows `DB` → D1 `michigangaragepros` and `MEDIA` → R2 `michigangaragepros-media`.

### R2 media bucket (company logos + profile photos + lead photos)

One-time setup (Nick):

```bash
npx wrangler r2 bucket create michigangaragepros-media
```

The bucket stays **private**. The Worker binding `MEDIA` is already in `wrangler.jsonc`. Company media reads go through `GET /api/media/<key>`; homeowner lead photos use the same bucket under a `leads/` prefix and are served only via token-gated `GET /api/leads/photos/<id>/` (manage / admin / tracker / per-photo access token). After creating the bucket, redeploy so the binding attaches.

Company image columns use migration `0020_company_media.sql` (`companies.logo_key`, `companies.photo_key`). Lead photo metadata uses migration `0040_lead_photos.sql`. After deploy:

```bash
npm run db:migrate:remote
```

Company uploads apply **live** for claimed companies (no `listing_edit_requests` queue for binaries). Validation: JPEG/PNG/WebP only; logo ≤512KB (roughly square); photo ≤1.5MB.

Lead photos are optional on quote forms (up to 3, ≤2MB after client compression). Retention: **180 days** (hourly cron + `POST /api/admin/lead-photos/cleanup/`). Staging uploads that never attach expire after 24 hours.

### Trust credentials (self-reported)

Claimed companies can set licensed (optional license #), insured, bonded, family-owned, and years in business on `/manage/<token>/`. Values apply **live** and show on public profiles + listing cards, always labeled **self-reported** (no verification). Columns use migration `0021_company_trust.sql`. After deploy:

```bash
npm run db:migrate:remote
```

### Secrets (operator alerts + admin inbox + Stripe)

Email alerts already use Resend. Set secrets on the Worker:

```bash
npx wrangler secret put RESEND_API_KEY
# optional override (defaults in wrangler.jsonc vars):
# npx wrangler secret put NOTIFY_EMAIL
# Default from address: Michigan Garage Pros <notifications@michigangaragepros.com>
# npx wrangler secret put NOTIFY_FROM_EMAIL
# npx wrangler secret put NOTIFY_WEBHOOK_URL

# Required for /admin/leads/, /admin/claims/, /admin/featured/, and /admin/reviews/ login
npx wrangler secret put ADMIN_TOKEN

# Stripe Featured Checkout (test mode first: sk_test_… / whsec_…)
npx wrangler secret put STRIPE_SECRET_KEY
npx wrangler secret put STRIPE_WEBHOOK_SECRET
# Optional — Checkout Sessions redirect does not need a publishable key today:
# npx wrangler secret put NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
```

Without `ADMIN_TOKEN`, the admin inboxes return unauthorized / 503 on login. Leads, claims, and Featured interest still save and email notify still works when Resend is configured.

Without `STRIPE_SECRET_KEY`, `/api/featured/checkout` returns 503 and the form’s “talk to us” interest path still works.

**Stripe webhook endpoint** (Dashboard → Developers → Webhooks, or Stripe CLI):

- URL: `https://michigangaragepros.com/api/stripe/webhook/`
- Events: `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`
- Signing secret → `STRIPE_WEBHOOK_SECRET`

**Stripe Customer Portal** (Dashboard → Settings → Billing → Customer portal): enable so claimed companies can update cards / view invoices / cancel from `/manage/<token>/`.

Featured Stripe columns use migrations `0011_featured_stripe.sql` + `0024_company_stripe_billing.sql`. After deploy, Nick must run:

```bash
npm run db:migrate:remote
```

Lead routing (claimed-company notify) uses migration `0012_lead_routing.sql` (`companies.notify_email`, `leads.routed_at` / `routed_to`, `lead_routings`). After deploy, Nick must run:

```bash
npm run db:migrate:remote
```

Company reviews use migration `0010_company_reviews.sql` (table `company_reviews`). Review moderation adds `moderated_at` via `0013_review_moderation.sql`. Shareable review-request links add `companies.review_token` via `0015_review_request_token.sql`. After deploy, Nick must run:

```bash
npm run db:migrate:remote
```

Seed columns `companies.rating` / `companies.reviews` remain unused for display — averages and counts come only from `company_reviews`.

**Moderation choice:** new reviews are inserted as `pending` and only become public when an operator Approves them to `status = 'visible'` in `/admin/reviews/`. Hide → `hidden`, Spam → `spam`. Public profiles and rating aggregates still query `status = 'visible'` only (unchanged from PR 30). Existing already-visible reviews are not backfilled, so they stay public after the migration.

**Review request links:** claimed companies get a regenerable `/review/<token>/` URL (shown on `/manage/<token>/` and in `/admin/claims/`). Customers submit anonymously through that link; company context is locked from the token. Submissions still insert as `pending` and use the same IP rate limits + honeypot as `POST /api/reviews`.

### Weekly performance digest (claimed companies)

Cron Trigger `0 14 * * 1` (Monday 14:00 UTC ≈ 9am Eastern Standard / 10am Eastern Daylight) runs from `custom-worker.ts` and emails each claimed company that has a notification email, has not opted out, and has activity in the prior Mon–Sun UTC window (profile views / contact clicks / leads / reviews). Sends are recorded in `weekly_digest_sends` (migration `0023_weekly_digest.sql`) so the same company is never emailed twice for the same `week_start`.

Requires `RESEND_API_KEY` (same as other company emails). Without it the scheduled handler logs and skips — it never throws. Opt-out: manage page toggle or unsubscribe link in the email (`/api/manage/<token>/digest/?action=unsubscribe`).

Admin (cookie + `ADMIN_TOKEN`):

```bash
# Preview one company (no send)
# GET /api/admin/weekly-digest?slug=<company-slug>

# Dry-run all eligible (default) or one slug
# POST /api/admin/weekly-digest  {"dryRun":true,"slug":"optional-slug"}
```

After deploy, apply the migration:

```bash
npm run db:migrate:remote
```

### Lead preferences (claimed companies)

Claimed companies can set **Lead preferences** on `/manage/<token>/` (`#lead-preferences`):

- **Cities / areas** — optional allow-list of city slugs (empty = all matching leads, same as today)
- **Service types** — optional allow-list of quote service types (empty = all)
- **Pause new leads** — temporarily skip the company in routing (vacation / full schedule), with an optional resume date (YYYY-MM-DD; auto-resumes on that day UTC)

Routing respects preferences everywhere leads are matched: direct company leads, general area matching, hourly unanswered-lead fallback, and homeowner check-in “not yet” re-routes. Paused or out-of-preference companies are skipped and the next eligible pro is used. Schema: migration `0032_lead_preferences.sql` (safe defaults for existing rows).

Admin `/admin/leads/` shows which claimed companies are paused or city/service-limited so unrouted leads are explainable. No new secrets or bindings.

After deploy:

```bash
npm run db:migrate:remote
```

### Available today (same-day / emergency)

Claimed companies can toggle **Available today** on `/manage/<token>/` (`#available-today`): optional short note, after-hours/24-7 flag, and duration (rest of day America/Detroit, next 2h/4h, or until 6pm). Status auto-expires so stale claims do not linger. One-click re-enable from the manage page, weekly digest, and new-lead emails: `GET /api/manage/<token>/available-today/?action=enable`.

Public “Available today” badges hydrate client-side from `/api/companies/available-today/` (short CDN TTL) on company pages, listing cards (city hubs, city×service, companies hub), and compare — never for unclaimed companies or after expiry. Listing grids can filter to available-today pros when any are live.

Urgent quote timing (`Today / Emergency`) prefers available-today claimed pros after Featured precedence and before the responsiveness tie-breaker. `leads.routed_available_today` records whether any recipient was available at routing time. Admin `/admin/metrics/` shows usage + outcomes; `POST /api/admin/available-today` with `{ slug, action: "clear" }` clears a pro. Toggle rate limits match manage-page abuse guards. Schema: migration `0044_available_today.sql`.

After deploy:

```bash
npm run db:migrate:remote
```

### Unanswered lead fallback

Hourly Cron Trigger `0 * * * *` (same `custom-worker.ts` scheduled handler, branched by `controller.cron`) finds open leads where every routed claimed pro has neither viewed nor acted for ~24 hours (`UNANSWERED_LEAD_FALLBACK_HOURS` in `src/lib/lead-fallback.ts`), then:

1. Sends a one-time reminder nudge to the original unresponsive pro(s) (`lead_routings.nudge_sent_at`)
2. Routes to the next best eligible claimed local pro (same Featured-first / service / metro matching as initial area routing), skipping companies already on the lead, up to `LEAD_ROUTE_TOTAL_CAP` (4) total — stamped `reason = 'fallback'`
3. If nobody eligible remains (or the cap is full with still no engagement), sets `leads.needs_admin_attention` for the admin inbox (no homeowner email)

Idempotent via `UNIQUE(lead_id, company_slug)`, one-time nudge, and one-time admin flag. Missing `RESEND_API_KEY` logs and continues (routing rows still insert with `emailed = 0`). Schema: migration `0030_unanswered_lead_fallback.sql`.

Admin:

```bash
# Counts
# GET /api/admin/lead-fallback?days=30

# Dry-run (default) or live cron-equivalent pass
# POST /api/admin/lead-fallback  {"dryRun":true}
```

After deploy:

```bash
npm run db:migrate:remote
```

### Pro quote responses

Claimed companies can send one structured response per lead from `/manage/<token>/` (message + optional estimate + optional earliest availability, or decline “not a fit”). Responses stamp `first_acted_at` (responsiveness + unanswered-fallback), notify the homeowner on first quote (soft-fail Resend), and appear on the private `/request/<token>/` tracker with **Choose this pro** (reuses the hired → review-invite path and emails the chosen / other quoting pros). Editable until the homeowner acts. Schema: migration `0041_lead_quote_responses.sql`. No new secrets.

After deploy:

```bash
npm run db:migrate:remote
```

### Public URL

Worker → **Settings → Domains & Routes**: enable **workers.dev**, and optionally add `michigangaragepros.com`.

## Local develop

```bash
npm install
npm run db:migrate:local
# optional for local admin inboxes:
# export ADMIN_TOKEN=dev-token
npm run dev
```

Preview in the Workers runtime:

```bash
npm run preview
```

## Routes

| Path | Page |
|---|---|
| `/` | Homepage + lead modal |
| `/garage-door-repair/` (+ 5 other services) | Service template |
| `/cities/[slug]/` | City listings |
| `/companies/[slug]/` | Company profile |
| `/for-companies/` | Contractor acquisition |
| `/for-companies/featured/success/` | Stripe Checkout success (verifies session) |
| `/for-companies/featured/cancel/` | Stripe Checkout cancel return |
| `/get-a-quote/` | 5-step lead flow (`?company=slug` when started from a listing) |
| `/admin/leads/` | Token-protected lead inbox (triage `new` / `contacted` / `closed`) |
| `/admin/claims/` | Token-protected claim inbox (triage `pending` → `approved` / `rejected`; approve sets `companies.claimed` + `notify_email`) |
| `/admin/featured/` | Token-protected Featured interest inbox (triage `new` / `contacted` / `checkout_pending` / `paid` / `won` / `closed`; won sets `companies.featured`) |
| `/admin/reviews/` | Token-protected review moderation inbox (triage `pending` → `visible` / `hidden` / `spam`) |
| `/manage/<token>/` | Claimed-company listing self-manage + logo/photo + trust credentials + review-request link |
| `/review/<token>/` | Shareable customer review form locked to one claimed company (`noIndex`) |
| `GET/POST/DELETE /api/manage/<token>/media` | Claimed company upload/replace/remove logo or profile photo (R2) |
| `GET/PUT /api/manage/<token>/trust` | Claimed company self-reported trust credentials (live) |
| `GET/PUT /api/manage/<token>/digest` | Weekly digest opt-out (`?action=unsubscribe` HTML link) |
| `GET/PUT /api/manage/<token>/lead-preferences` | Claimed company lead city/service filters + pause |
| `GET/POST /api/manage/<token>/leads/response` | Pro quote/decline response for a routed lead |
| `/request/<token>/` | Private homeowner request tracker (`noIndex`) + pro responses |
| `GET/POST /api/admin/weekly-digest` | Admin preview / dry-run (or single live send with slug) |
| `GET/POST /api/admin/lead-fallback` | Unanswered-lead fallback stats / dry-run (or live cron pass) |
| `GET /api/media/<key>` | Public read proxy for company media objects in private R2 |
| `GET /api/companies/media` | Public logo/photo URLs by `slug` or batch `slugs` |
| `GET /api/companies/trust` | Public trust credentials by `slug` or batch `slugs` |
| `POST /api/leads` | Persist quote leads to D1; notify operator + route to claimed companies |
| `POST /api/claims` | Persist profile claim requests to D1 |
| `POST /api/featured` | Persist Featured interest to D1 (offline / talk-to-us fallback) |
| `POST /api/featured/checkout` | Create Stripe Checkout Session (subscription) for Featured |
| `GET /api/featured/checkout/verify` | Verify Checkout Session + activate Featured (success page) |
| `POST /api/stripe/webhook` | Stripe webhooks (`checkout.session.completed`, `customer.subscription.updated|deleted`) |
| `GET/POST /api/manage/<token>/billing` | Featured plan status + Stripe Customer Portal session |
| `GET/POST /api/reviews` | List/submit homeowner reviews (D1); new submissions start as `pending` |
| `POST /api/review/<token>` | Submit review via shareable review-request token (company locked server-side) |
| `POST /api/manage/<token>/review-token` | Claimed company ensure/regenerate review-request link |
| `POST /api/admin/review-token` | Admin regenerate/revoke review-request link |
| `GET/PATCH /api/admin/leads` | List / update leads (admin cookie) |
| `GET/PATCH /api/admin/claims` | List / update claim requests (admin cookie); approve flips `companies.claimed` |
| `GET/PATCH /api/admin/featured` | List / update Featured requests (admin cookie); won flips `companies.featured` |
| `GET/PATCH /api/admin/reviews` | List / moderate reviews (admin cookie); approve → `visible` |
| `POST/DELETE /api/admin/session` | Admin token login / logout |

## Why builds fail (checklist)

1. Building `main` before the app is merged → only `test` file present  
2. Classic Pages build settings instead of `npm run cf:build` + `wrangler deploy`  
3. Placeholder D1 `database_id` still in `wrangler.jsonc`  
4. `workers.dev` disabled → no public URL even after a successful deploy  
