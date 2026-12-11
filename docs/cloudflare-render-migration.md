# Cloudflare + Render hosting preparation

This branch prepares a **PTU/PU hosting path** without creating resources or changing the live Replit deployment. `render.yaml` describes two paid Node services and two isolated PostgreSQL databases. Applying it in Render can create billable resources; do not apply it until the owner approves the account, region, plan sizes, and monthly spend.

## Current deployment shape

- Each Render Node service builds the interview-helper browser bundle and serves it from the API process. The current source does not require a separate browser service. Splitting the browser into a separate service would change origin, cookie, CORS, OAuth, and WebSocket behavior; treat that as a separate design decision after auth migration.
- Each service runs one Node instance. The app keeps live chat/world WebSocket state in process memory, so horizontal scaling is not safe yet.
- Cloudflare is prepared for DNS, TLS, and R2. The app does not use Cloudflare Workers or Containers.
- Replit remains the live fallback. No Render service, database, R2 bucket, DNS record, phone route, or production data has been changed by this preparation.

## Owner setup checklist

### 1. Approve and create the Render resources

- Confirm the Render organization, Singapore region, and the initial `2c-4g` Node / `1c-4g` PostgreSQL plans. These are starting points, not a capacity guarantee.
- Confirm the projected recurring charges before applying `render.yaml`.
- Connect the repository and select the `hosting-move` branch. The blueprint disables automatic deploys; keep it disabled until a manual PTU test is approved.
- Keep the two databases isolated. PTU must not point at PU, and neither database should receive a production import before the data and capacity gate is approved.

### 2. Set non-Replit service configuration

For each service, set `PUBLIC_BASE_URL` to that service's Render HTTPS origin while it is being tested. Do not point the current production domain at Render until the separate cutover approval.

Create separate Cloudflare R2 buckets and scoped credentials for PTU and PU. Set each service's `R2_BUCKET_NAME`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, and `R2_SECRET_ACCESS_KEY`. Keep `R2_PRIVATE_PREFIX=private` and `R2_PUBLIC_PREFIXES=public` unless the bucket layout is intentionally changed.

Configure bucket CORS for browser `PUT` uploads from the matching Render origin and future approved custom origin. Allow only the required methods and headers. Private files remain private; keep access checks in the API.

### 3. Configure direct provider credentials

- Set `AI_PROVIDER_MODE=direct` and provide direct OpenAI and Anthropic credentials. Replit continues to use its managed AI integrations by default.
- Set `SESSION_SECRET`, `APP_DATA_ENCRYPTION_KEYRING`, `GUEST_TOKEN_SECRET`, and `OWNER_EMAILS` through Render's secret manager. Preserve the existing production encryption keyring when existing encrypted records must remain readable; use isolated values for PTU.
- Set Stripe credentials separately: use test-mode credentials for PTU and live credentials for PU. Configure each environment's webhook and price IDs only after the relevant endpoint is approved.
- Set the required Twilio account/API credentials per environment. Do not update Twilio webhook URLs, numbers, or routing during setup.
- Set `GITHUB_TOKEN` with only the permissions needed to create feedback issues. Set Replicate and ElevenLabs credentials only if those features are enabled.
- Keep credentials out of this file, Git, chat, and build logs.

### 4. Resolve the authentication blocker

The project instruction describes Replit-managed Clerk, while the current app still uses a Replit OIDC login path and the Clerk UI imports are not the active sign-in implementation. The managed Clerk status check succeeded, but dashboard access reports that it requires Personal Pro. No external Clerk tenant migration, user export, sign-in cutover, or Replit OIDC removal has been performed.

Render cannot be treated as ready for signed-in users until the owner approves and completes the separate Replit-auth-to-external-Clerk migration. Keep Replit as the live login path until that migration passes user mapping, login/logout, session, authorization, and account recovery tests.

### 5. Resolve the email blocker

The current Resend integration depends on Replit's connector. The protected `artifacts/api-server/src/lib/resend.ts` file was not changed. Email-dependent routes and Resend health checks are therefore not ready for Render until the owner separately approves a direct Resend implementation and verification.

### 6. Move stored files only with approval

The new R2 adapter preserves the existing `/objects/...` paths and custom ACL metadata, but it does not copy data. Before enabling R2 for migrated user data:

1. Export all private and public objects from Replit App Storage.
2. Copy them to the matching R2 bucket while preserving object keys, content type, cache policy, and ACL metadata.
3. Compare counts and checksums; test private authorization, public reads, signed uploads, downloads, copy, and deletion.
4. Keep the Replit copy intact as rollback until the owner approves a final cutover.

No export, copy, backfill, or production database import is part of this preparation.

### 7. Verify PTU without touching PU

- Verify `/api/healthz`, browser routes, sign-in after the auth migration, Stripe test flows, Twilio test paths, R2 access, and email only after its blocker is resolved.
- Run a load test against the intended signed-in workload. One in-memory WebSocket instance is the current supported shape; do not scale horizontally until world/chat state has a shared backing service.
- Demonstrate 1,000 concurrent signed-in users across API, database, and realtime paths with capacity headroom before selecting production plans or changing DNS.
- Keep the existing Replit deployment and production data untouched until PTU passes the release, security, auth, mobile, and recovery gates.

## Environment-variable notes

`render.yaml` declares the baseline variables needed to build and start the API/browser bundle. Provider-specific OAuth, Google Sheets/Calendar, Stripe price IDs, database encryption, and optional integrations may require additional environment variables. Inventory them from the current API source before enabling those features; never copy Replit-only connector metadata into Render.

The API uses verified PostgreSQL TLS in production. The Render database connection string is injected separately into each service from its matching database.
