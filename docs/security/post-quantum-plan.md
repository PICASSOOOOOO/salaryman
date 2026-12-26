# Post-quantum security plan

Status (Dec 27, 2026; live v25.7): **code complete.** What is left is outside the code:

| Step | State |
|---|---|
| 1. Hybrid TLS | Measured from the running test server: 9 of 10 connections use X25519MLKEM768 (site edge, salaryman.io, file storage, OpenAI, Anthropic, Twilio, Stripe, ElevenLabs, Resend). **Not the database:** Render's Postgres refuses the group, so that link stays classical TLS until Render upgrades it. |
| 2. Signed desktop releases | **Done** (Dec 23). The owner's key is set (secret in GitHub, public key in the repo) and `pq-signing-check.yml` proves the pair on GitHub: a signed receipt is accepted, a changed one refused. |
| 3. No `SESSION_SECRET` fallback | Done. Production refuses to start without a valid key. |
| 4. Version and key ID | Done for every new write when the keyring is set. |

**Live has all of it** (owner's yes, Dec 27, 2026: v25.7, commit 91f98696 on `hosting-move`, security files only). Measured from the live server: 8 of 9 connections use X25519MLKEM768; the ninth is Render's Postgres. The live database also takes no connections from the internet since Dec 27 (its open `0.0.0.0/0` rule was removed). The hop from Render's edge
to our container is inside Render and cannot be measured or set by us. Sign-in providers' own
signatures depend on them.

History: audit of `ptu` at commit `87269c8f`, 2026-12-11. Step 1 check script added 2026-12-15 (`pnpm --filter @workspace/scripts check-pq-tls`).
Owner priority: #1 in `CLAUDE.md` — this work comes before all other work.

## Why, and what "post-quantum" means here

A large quantum computer would break **public-key** cryptography: RSA, elliptic
curves (ECDSA, Ed25519) and key exchange (ECDH, X25519). It does **not** break
symmetric encryption (AES-256) or hashes (SHA-256) at the sizes salaryman uses.

The urgent risk is *harvest now, decrypt later*: traffic recorded today can be
decrypted once such a computer exists. So the priority is the connections that
carry user data, then anything that relies on signatures for trust.

NIST standards used in this plan:

- **ML-KEM** (FIPS 203) for key exchange, deployed as the hybrid **X25519MLKEM768**
  TLS group (classical + post-quantum, safe if either holds).
- **ML-DSA** (FIPS 204) for signatures.

## Audit: what the code uses today

| Area | Implementation | Quantum status |
|---|---|---|
| Stored credentials (bots, Plaid) | AES-256-GCM, key via HMAC-SHA256 — `artifacts/api-server/src/lib/bot-crypto.ts` | Safe. No version marker (see step 4) |
| Protected org records | AES-256-GCM, `v1` format — `lib/org-protected-records-crypto.ts` | Safe |
| Social OAuth credentials | AES-256-GCM, `v1` envelope — `lib/social-credentials-crypto.ts` | Safe |
| Door access codes | scrypt, `scrypt$` format — `lib/access-code.ts` | Safe |
| Desktop-link tokens, feedback IDs | SHA-256 | Safe |
| Twilio webhook check | HMAC-SHA1 (Twilio's required scheme) | Not a quantum issue; set by Twilio |
| Sessions | `httpOnly`, `secure`, `sameSite=lax` cookies | Only as safe as the TLS that carries them |
| Public-key crypto in app code | **None** in `artifacts/` | Nothing to migrate in code |

Where the exposure actually is:

1. **TLS** between browsers, the edge, the origin server, Postgres and third-party APIs.
   Controlled by hosting (Replit today; Cloudflare + Render after the move), not by app code.
2. **Sign-in** (Replit OIDC via `openid-client`, GitHub, Discord) relies on the
   providers' RSA/EC signatures. We can't upgrade these ourselves; track providers.
3. **Desktop releases are not signed.** `lib/desktop-release-verification.ts` compares
   the archive's SHA-256 with a `.verified.json` receipt stored beside it. Whoever can
   replace the archive can replace the receipt, so this proves integrity, not origin.
   `.github/workflows/desktop-native-releases.yml` has no signing step.
4. **Key hygiene:** all three encryption helpers fall back to `SESSION_SECRET` when
   their own key is missing, so one leaked secret exposes sessions *and* every stored
   credential.

## The plan

### Step 1 — Hybrid post-quantum TLS (part of the Cloudflare + Render move)

- **Edge:** confirm Cloudflare negotiates `X25519MLKEM768` with browsers on the
  salaryman domains (both deployments).
- **Edge → origin:** enable post-quantum origin connections from Cloudflare to Render,
  and require TLS 1.3 on the origin.
- **Origin → outside:** Node's TLS client (OpenSSL 3.5+) offers `X25519MLKEM768` by
  default; confirm the Node version in `Dockerfile` does, and set `sslmode=require`
  (or stricter) on the Postgres connection.
- **Check:** add a script (e.g. `scripts/src/check-pq-tls.ts`) that connects to each
  deployment and reports the negotiated group, run after every deploy.

**Done when:** the check script reports `X25519MLKEM768` for browser→edge and
edge→origin on both deployments.

**Progress (Dec 22, 2026):** `lib/pq-tls-check.ts` runs 45 seconds after boot and daily. It offers
only X25519MLKEM768 to each host the server talks to (Postgres included) and logs one line,
`[PQ TLS] X25519MLKEM768: n/m | yes: … | no: …`. The app's own connections prefer the same group.

- Database link: encrypted, not post-quantum, and `DATABASE_SSL_MODE=no-verify` does not check the
  server's identity. It runs on Render's private network. Checking the identity needs Render's CA
  certificate, a deployment setting (owner's go-ahead).

### Step 2 — Sign desktop releases with ML-DSA

- Generate an ML-DSA-65 release key pair. Private key lives only in CI secrets;
  public key is committed to the repo.
- Add a signing step to `desktop-native-releases.yml` that signs each archive's
  receipt (including its SHA-256 and size).
- Change `verifyDesktopRelease` to verify the signature with the committed public key
  and reject unsigned or wrongly signed releases. Keep the SHA-256 and size checks.
- Confirm the Node version supports ML-DSA in `node:crypto` without extra libraries;
  if not, use a vetted library (e.g. `@noble/post-quantum`) pinned in the lockfile.

**Done when:** a tampered archive or receipt is rejected in a test, and CI publishes
signed receipts.

**Progress (Dec 18, 2026):**

- Done: `lib/desktop-release-signature.ts` signs and verifies receipts with ML-DSA-65
  (`@noble/post-quantum`, pinned; Node 22 in tests has no built-in ML-DSA). The signed
  bytes are a domain line plus the receipt's fields in sorted order.
- Done: `verifyDesktopRelease` requires a valid signature as soon as a public key is
  configured (`security/desktop-release-mldsa65.pub` or `DESKTOP_RELEASE_PUBLIC_KEY`).
  Tests: a correctly signed receipt passes; unsigned, tampered or other-key receipts fail.
- Done: CI signs every receipt (`scripts/desktop-release/sign-receipts.mjs`, step in
  `desktop-native-releases.yml`) and refuses to publish unsigned ones.
- Done (owner, Dec 23): the key pair was made with `setup-key.ps1`. The old desktop client is retired (browser only until Steam); the key waits for the Steam build. The one-time step was: run `node scripts/desktop-release/generate-key.mjs <path outside
  the repo>`, commit `security/desktop-release-mldsa65.pub`, and save the secret as the
  GitHub Actions secret `DESKTOP_RELEASE_SIGNING_KEY`.

### Step 3 — Remove the `SESSION_SECRET` fallback

- `bot-crypto.ts`, `org-protected-records-crypto.ts` and `social-credentials-crypto.ts`
  each require their own key (`BOT_ENCRYPTION_KEY`, `ORG_RECORDS_ENCRYPTION_KEY`,
  `SOCIAL_CREDENTIALS_ENCRYPTION_KEY`) and fail clearly at startup if it's missing.
- Migration for existing data: for one release, decrypt with the old
  `SESSION_SECRET`-derived key when the new key fails, then re-encrypt with the new key
  (a one-off script is safer than lazy re-encryption). Remove the fallback afterwards.
- Set the three keys on both deployments **before** deploying this change.

**Done when:** no encryption helper reads `SESSION_SECRET`, all stored rows decrypt
with their own key, and the server refuses to start without the keys.

**Progress (v24.7):**

- Done: each helper requires its own key via `lib/encryption-keys.ts`; new data is
  never encrypted with `SESSION_SECRET`.
- Done: old data still decrypts. `SESSION_SECRET` is tried read-only, after the
  dedicated key, and such data is flagged for re-encryption
  (`decryptCredentialsWithStatus`, `decryptProtectedRecordWithStatus`, and
  `needsEncryption` for social credentials).
- Done: missing keys are logged at startup (`[Security] Missing encryption keys`).
  The server still starts, so a deployment without the keys degrades instead of
  going down. Switch this to a hard failure once every deployment has its keys.
- Done: tests in `lib/encryption-keys.test.ts`, `lib/bot-crypto.test.ts`, and the
  org-records and social-credentials tests.
- Done (Dec 18, 2026, v25.5 live): the legacy read path is removed. `decryptionKeys`
  no longer reads `SESSION_SECRET`. Live was checked first: every encrypted table
  (bot credentials, broker connections, social, CRM sources, org and Vault protected
  records, GitHub, bank and trading-provider credentials) held 0 rows in an old format,
  so nothing needed re-encrypting. The test database could not be checked (it allows
  no outside connections); any old test credentials there need reconnecting.
- Fixed: `rotate-app-data-keys.ts` used `jsonb_object_length`, which Postgres does not
  have; it now compares against `'{}'::jsonb`.
- Done (v76.3): production refuses to start without a valid keyring or all three keys
  (`assertEncryptionReady`).
- **Step 3 is done.** New data uses the app-data keyring (`app:v2`) or a dedicated key.

### Step 4 — Make stored encryption agile

- ~~Give `bot-crypto.ts` a version prefix like the other two helpers~~ — done in
  v24.7: new data is `v1:<iv>:<tag>:<data>`; unversioned data still reads and is
  flagged for re-encryption.
- Done (v76.3): with `APP_DATA_ENCRYPTION_KEYRING` set, all three helpers write `app:v2:<keyId>:…`.
  Data under a helper's own key still reads and is flagged for re-encryption.
- Done: `scripts/rotate-app-data-keys.ts` moves stored data from one key to another, with tests.

**Done when:** every stored ciphertext carries a version and key ID, and a rotation
test re-encrypts data from one key to another.

## Order and rollout

1. Step 3 and step 4 together (same files, same migration), deployed to the testing
   deployment first, then to live once stable.
2. Step 1 during the Cloudflare + Render move.
3. Step 2 before the next desktop release.

Out of scope for now: replacing third-party sign-in signatures (depends on providers)
and quantum-safe end-to-end encryption for chat (no E2E exists today).
