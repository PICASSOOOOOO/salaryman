# SALARYMAN Render Cutover Runbook (Fast-Path)

Branch: `v24.7`; the `hosting-move` branch is frozen as v24.6.
Keep Replit live as fallback throughout the switch.

## Current Migration Reality

1. **Object storage uses Cloudflare R2 directly on Render.** Set `OBJECT_STORAGE_PROVIDER=r2` and the R2 credentials. PTU and PU use separate buckets, `salaryman-ptu-files` and `salaryman-pu-files`. R2 upload/download and URL signing use the S3-compatible endpoint and do not call the Replit sidecar. The automated test exercises upload, download, presigned upload/download URLs, and verifies that no sidecar request is made. After Alex enters the R2 values in Render, run `pnpm --filter @workspace/api-server run smoke:r2` in the PTU service shell. This live check creates and deletes temporary test objects; it does not access PostgreSQL or Replit storage.
2. **SALARYMAN owns primary sign-in.** Email one-time codes, passkeys, and optional Google sign-in create PostgreSQL-backed sessions. Existing accounts are matched by verified email through the encrypted email blind index, preserving the existing SALARYMAN user ID. Existing users without a recorded verified email receive a one-time verification link on their first sign-in. Replit Auth is a separately gated fallback controlled by `REPLIT_AUTH_FALLBACK_ENABLED`; set it to `true` only while needed, then turn it off. Clerk is not used.
3. **Email uses direct Resend on Render.** Set `RESEND_API_KEY` and `RESEND_FROM_EMAIL`. Existing Replit email delivery remains the fallback when no direct key is configured. `artifacts/api-server/src/lib/resend.ts` stays unchanged; the direct provider selection is implemented outside that protected file. Replit AI proxy variables do not work on Render, so use `OPENAI_API_KEY` and `ANTHROPIC_API_KEY`.

## Render PTU and PU Environment Variables (Names Only)

### Render sets these from the Blueprint
- `DATABASE_URL` (Render-managed PostgreSQL connection string)
- `DATABASE_SSL_MODE` (Blueprint value: `no-verify`)
- `NODE_ENV`
- `NODE_VERSION`
- `NODE_PATH`
- `PORT`
- `RELEASE_STAGE`
- `SALARYMAN_VERSION`
- `SALARYMAN_CHANNEL` (internal deployment setting; never displayed on the site)
- `REPLIT_AUTH_FALLBACK_ENABLED` (Blueprint value: `true`)
- `OBJECT_STORAGE_PROVIDER` (Blueprint value: `r2`)
- `R2_BUCKET_NAME` (`salaryman-ptu-files` on PTU; `salaryman-pu-files` on PU)
- `R2_PRIVATE_PREFIX` (`private`)
- `R2_PUBLIC_PREFIXES` (`public`)
- `R2_ENDPOINT` (optional; defaults to the account's Cloudflare R2 endpoint)
- Health check path: `/api/healthz`

### Paste these environment variable names into both Render services
Paste secret values only into the matching Render environment fields; do not put values in this runbook or source control.

- `PUBLIC_BASE_URL` (set separately for each service)
- `REPL_ID` (only needed while Replit Auth fallback is enabled)
- `GOOGLE_CLIENT_ID` (optional)
- `GOOGLE_CLIENT_SECRET` (optional)
- `WEBAUTHN_RP_ID` (optional; defaults to the `PUBLIC_BASE_URL` host)
- `R2_ACCOUNT_ID`
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`
- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL`
- `OPENAI_API_KEY`
- `ANTHROPIC_API_KEY`
- `XAI_API_KEY` (optional; enables PABLO PRIME live web/X search)
- `SESSION_SECRET`
- `APP_DATA_ENCRYPTION_KEYRING`
- `GUEST_TOKEN_SECRET`
- `OWNER_EMAILS`
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `TWILIO_ACCOUNT_SID`
- `TWILIO_AUTH_TOKEN`
- `TWILIO_PHONE_NUMBER`
- `TWILIO_API_KEY_SID`
- `TWILIO_API_KEY_SECRET`
- `TWILIO_TWIML_APP_SID`
- `GITHUB_TOKEN`
- `REPLICATE_API_TOKEN`
- `ELEVENLABS_API_KEY`
- `VITE_ADSENSE_SLOT_ID` (optional; non-secret)

`ISSUER_URL` is optional and defaults to the Replit OIDC issuer. Set `REPLIT_AUTH_FALLBACK_ENABLED=false` to disable Replit Auth without changing the primary SALARYMAN login.

### Do NOT Copy (Replit-Only — Non-Functional on Render)
- `AI_INTEGRATIONS_OPENAI_API_KEY`, `AI_INTEGRATIONS_OPENAI_BASE_URL`
- `AI_INTEGRATIONS_ANTHROPIC_API_KEY`, `AI_INTEGRATIONS_ANTHROPIC_BASE_URL`
- `PRIVATE_OBJECT_DIR`, `PUBLIC_OBJECT_SEARCH_PATHS`, `DEFAULT_OBJECT_STORAGE_BUCKET_ID`
- `REPLIT_CONNECTORS_HOSTNAME`, `REPL_IDENTITY`, `WEB_REPL_RENEWAL` (not used for direct Resend on Render)
- `REPLIT_DEV_DOMAIN`, `REPLIT_DOMAINS`, `REPLIT_DEPLOYMENT_URL`

## Switch-Day Steps

1. **Verify PTU first:** Confirm `salaryman-ptu` deploys cleanly from `v24.7`, logs `[DB TLS]` + `[Startup] Integrations: ...`, and passes the automated smoke check:
   ```bash
   ./scripts/smoke-check-render.sh "https://salaryman-ptu.onrender.com" --expect-auth=salaryman
   ```
2. **Prepare Render PU service:** Create `salaryman-pu` (Node, branch `v24.7`, Health Check Path `/api/healthz`, auto-deploy off) and its dedicated Render PostgreSQL database. Configure all Render PU env vars listed above.
3. **Authorized cutover only:** Alex must explicitly authorize the production data transfer and DNS change. Until then, leave Replit production and `salaryman.io` unchanged; do not run the following migration commands from this workspace.
4. **Migrate database:** On Alex's separately authorized cutover, use a shell with Replit production `DATABASE_URL` set (and `pg_dump`/`pg_restore`/`psql` available) to run:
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
6. **Deploy Render PU:** After Alex authorizes the cutover, trigger a manual deploy of `salaryman-pu` from `v24.7`. Confirm the additive schema migration succeeds, `[Startup] Integrations:` shows expected enabled services, and `GET /api/healthz` returns `{"status":"ok"}`.
7. **Attach `salaryman.io` on Render PU & switch Cloudflare DNS:** Add `salaryman.io` as a custom domain in Render PU, then update Cloudflare DNS for `salaryman.io` to point to Render PU. Leave `salaryman.io` configured on Replit during the temporary Replit Auth window.
8. **Post-switch smoke checks:**
   - Run the automated read-only check against production:
     ```bash
     ./scripts/smoke-check-render.sh https://salaryman.io --expect-auth=salaryman
     ```
   - Sign in and sign out at `https://salaryman.io` (verifies Clerk or Replit Auth callback + encrypted session + `APP_DATA_ENCRYPTION_KEYRING`)
   - Load existing encrypted user/org/CRM records
   - Verify Stripe webhook delivery and Twilio voice/SMS webhooks still hit `https://salaryman.io` cleanly

## Rollback

If anything fails (especially Replit Auth callback on `salaryman.io`), point Cloudflare DNS for `salaryman.io` back to Replit immediately. Replit's deployment and database remain untouched as fallback.
