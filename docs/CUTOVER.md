# SALARYMAN Render Cutover Runbook (Fast-Path)

Branch: `hosting-move` (do not push cutover changes to `main` until verified).
Keep Replit live as fallback throughout the switch.

## Compatibility Reality Check (Before Switch Day)

1. **Replit Object Storage will NOT work from Render.**
   `object-storage-backends.ts` authenticates and signs URLs through the Replit container sidecar at `http://127.0.0.1:1106`, which does not exist on Render. Every file upload/download against Replit storage fails off Replit with `ECONNREFUSED`.
   - Without Cloudflare R2 configured, the server still boots (`objectStorage=disabled`), but file storage endpoints will fail until R2 env vars (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`) are set and objects are copied.
2. **Authentication on Render: External Clerk (recommended) or temporary Replit Auth.**
   - **External Clerk (recommended for PTU and PU):** Set `AUTH_PROVIDER=clerk`, `CLERK_PUBLISHABLE_KEY`, and `CLERK_SECRET_KEY` from your own Clerk dashboard (do NOT copy Replit-managed Clerk keys). `/api/login` routes to `/sign-in`, verifies the Clerk session token server-side via `@clerk/backend`, matches existing SALARYMAN users by verified email (preserving `user.id`, orgs, roles, FIAT, CRM, and encrypted data), and mints the existing PostgreSQL `sid` cookie so all API routes and WebSockets work unchanged.
   - **Temporary Replit Auth fallback (PU `salaryman.io` only):** `replit.com/oidc` rejects `salaryman-ptu.onrender.com`, and only works on `salaryman.io` while `salaryman.io` remains linked on the Repl. Do not delete the Repl or remove `salaryman.io` from Replit until external Clerk is live.
3. **Replit Connectors (Resend email) and Replit AI Proxy will NOT work on Render.**
   - Replace Replit AI proxy vars with direct `OPENAI_API_KEY` and `ANTHROPIC_API_KEY`.
   - `artifacts/api-server/src/lib/resend.ts` relies on `REPLIT_CONNECTORS_HOSTNAME` + `REPL_IDENTITY`/`WEB_REPL_RENEWAL` and remains `disabled` on Render until direct Resend support is approved.

## Render PU Environment Variables (Names Only)

### Core (set in Render PU)
- `DATABASE_URL` (Render PU PostgreSQL connection string)
- `DATABASE_SSL_MODE` (`verify` default with `DATABASE_CA_CERT`, or `no-verify` for Render's private internal Postgres network)
- `DATABASE_CA_CERT` (optional PEM CA certificate when using `DATABASE_SSL_MODE=verify`)
- `PUBLIC_BASE_URL` (`https://salaryman.io`)
- `SALARYMAN_CHANNEL` (`PU`)
- `SALARYMAN_VERSION` (`24.6`)
- `NODE_ENV` (`production`)
- `PORT` (`8080`)
- `TRUST_PROXY_HOPS` (`2` on PU behind Cloudflare -> Render; `1` on PTU directly on `*.onrender.com`)
- `AUTH_PROVIDER` (`clerk` for external Clerk — recommended; or `replit` for temporary Replit Auth fallback on `salaryman.io`)
- `CLERK_PUBLISHABLE_KEY` (from your own Clerk application, when `AUTH_PROVIDER=clerk`)
- `CLERK_SECRET_KEY` (from your own Clerk application, when `AUTH_PROVIDER=clerk`)
- `REPL_ID` (only if using temporary Replit Auth fallback)
- `ISSUER_URL` (optional; defaults to `https://replit.com/oidc`)

### Copy from Replit Secrets (Required for Existing Data & Sessions)
- `APP_DATA_ENCRYPTION_KEYRING` (must match production so encrypted DB rows remain readable)
- `APP_DATA_ENCRYPTION_ACTIVE_KEY_ID` (if set in Replit)
- `SESSION_SECRET`
- `OWNER_EMAILS`

### Copy from Replit Secrets (Payments, Phone, Integrations)
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `STRIPE_PRO_PRICE_ID` (and any `STRIPE_PRICE_*` vars set in Replit)
- `TWILIO_ACCOUNT_SID`
- `TWILIO_AUTH_TOKEN`
- `TWILIO_PHONE_NUMBER`
- `TWILIO_API_KEY_SID`
- `TWILIO_API_KEY_SECRET`
- `TWILIO_TWIML_APP_SID`
- `GITHUB_TOKEN` (or `GITHUB_PUSH_TOKEN`, for feedback issue sync)
- `ELEVENLABS_API_KEY`
- `REPLICATE_API_TOKEN`
- `DISCORD_WEBHOOK_URL`
- Any active feature secrets already in use (e.g. `GUEST_TOKEN_SECRET`, `BOT_ENCRYPTION_KEY`, `ORG_RECORDS_ENCRYPTION_KEY`, `SOCIAL_CREDENTIALS_ENCRYPTION_KEY`, `OAUTH_STATE_SECRET`, `DISCORD_OAUTH_CLIENT_ID`/`SECRET`, `GITHUB_OAUTH_CLIENT_ID_PROD`/`SECRET_PROD`, `GMAIL_OAUTH_CLIENT_ID`/`SECRET`, `LINKEDIN_OAUTH_CLIENT_ID`/`SECRET`, `NANO_BANANA_API_KEY`, `FAL_KEY`, `GUSTO_API_KEY`, `OPENCLAW_GATEWAY_URL`/`TOKEN`)

### Direct Non-Replit Replacements (Add in Render)
- `OPENAI_API_KEY` (replaces `AI_INTEGRATIONS_OPENAI_*`)
- `ANTHROPIC_API_KEY` (replaces `AI_INTEGRATIONS_ANTHROPIC_*`)
- When enabling file storage on Render: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PRIVATE_PREFIX` (`private`), `R2_PUBLIC_PREFIXES` (`public`)

### Do NOT Copy (Replit-Only — Non-Functional on Render)
- `AI_INTEGRATIONS_OPENAI_API_KEY`, `AI_INTEGRATIONS_OPENAI_BASE_URL`
- `AI_INTEGRATIONS_ANTHROPIC_API_KEY`, `AI_INTEGRATIONS_ANTHROPIC_BASE_URL`
- `PRIVATE_OBJECT_DIR`, `PUBLIC_OBJECT_SEARCH_PATHS`, `DEFAULT_OBJECT_STORAGE_BUCKET_ID`
- `REPLIT_CONNECTORS_HOSTNAME`, `REPL_IDENTITY`, `WEB_REPL_RENEWAL`
- `REPLIT_DEV_DOMAIN`, `REPLIT_DOMAINS`, `REPLIT_DEPLOYMENT_URL`

## Switch-Day Steps

1. **Verify PTU first:** Confirm `salaryman-ptu` deploys cleanly from `hosting-move`, logs `[DB TLS]` + `[Startup] Integrations: ...`, and passes the automated smoke check:
   ```bash
   ./scripts/smoke-check-render.sh "https://<salaryman-ptu-url>" --expect-auth=clerk
   ```
2. **Prepare Render PU service:** Create `salaryman-pu` (Docker, branch `hosting-move`, Health Check Path `/api/healthz`, auto-deploy off) and its dedicated Render PostgreSQL database. Configure all Render PU env vars listed above.
3. **Maintenance window:** Pause writes/deploys on Replit production so no rows change during dump/restore.
4. **Migrate database:** From a shell with Replit production `DATABASE_URL` set (and `pg_dump`/`pg_restore`/`psql` available), run:
   ```bash
   ./scripts/migrate-db-to-render.sh "<RENDER_PU_EXTERNAL_DATABASE_URL>"
   ```
   Confirm the script exits 0 with `OK: Verified matching row counts across <N> public tables.`
5. **Migrate object storage to Cloudflare R2 (when R2 is configured):** From a shell inside Replit (where the Replit object-storage sidecar at `127.0.0.1:1106` is reachable) with `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_BUCKET_NAME` set, inspect first with `--dry-run`, then run the copy:
   ```bash
   ./scripts/migrate-storage-to-r2.sh --dry-run
   ./scripts/migrate-storage-to-r2.sh
   ```
   The script remaps `PRIVATE_OBJECT_DIR` to `R2_PRIVATE_PREFIX` (`private`) and `PUBLIC_OBJECT_SEARCH_PATHS` to `R2_PUBLIC_PREFIXES` (`public`), translates `custom:aclPolicy` to R2's `acl-policy` metadata key, skips already-matching objects on resume, and verifies every object's byte length in R2 before exiting 0.
6. **Deploy Render PU:** Trigger a manual deploy of `salaryman-pu` from `hosting-move`. Confirm schema push succeeds, `[Startup] Integrations:` shows expected enabled services, and `GET /api/healthz` returns `{"status":"ok"}`.
7. **Attach `salaryman.io` on Render PU & switch Cloudflare DNS:** Add `salaryman.io` as a custom domain in Render PU, then update Cloudflare DNS for `salaryman.io` to point to Render PU. Leave `salaryman.io` configured on Replit during the temporary Replit Auth window.
8. **Post-switch smoke checks:**
   - Run the automated read-only check against production:
     ```bash
     ./scripts/smoke-check-render.sh https://salaryman.io --expect-auth=clerk
     ```
   - Sign in and sign out at `https://salaryman.io` (verifies Clerk or Replit Auth callback + encrypted session + `APP_DATA_ENCRYPTION_KEYRING`)
   - Load existing encrypted user/org/CRM records
   - Verify Stripe webhook delivery and Twilio voice/SMS webhooks still hit `https://salaryman.io` cleanly

## Rollback

If anything fails (especially Replit Auth callback on `salaryman.io`), point Cloudflare DNS for `salaryman.io` back to Replit immediately. Replit's deployment and database remain untouched as fallback.
