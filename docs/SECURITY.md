# Security posture

This document describes the application controls implemented for the Render cutover and the limits they do not remove. It is not a claim that every database field or network peer has post-quantum protection.

## Data at rest

The application encrypts selected sensitive fields with the keyring in `APP_DATA_ENCRYPTION_KEYRING`. The app-data envelope uses AES-256-GCM, derives context-specific keys with HKDF-SHA-384, and authenticates the field context as associated data. Ciphertext carries a key identifier so the server can keep old keys readable during rotation.

Encrypted data includes Data Vault entries and protected records, encrypted ORM fields such as user/contact data, SMS recipients, PABLO persistent-memory records, social OAuth credentials, connected-app credentials, broker credentials and tokens, and platform webhook signing secrets. API keys that are only needed for verification are stored as hashes where supported.

PABLO's stored memory and prior direct-chat history are not decrypted into model prompts. A user's current request can still be sent to the selected AI provider when they invoke an AI feature; users should not include information they do not want that provider to process.

Encryption applies to selected application fields, not every database column or database backup. Database-host encryption and access controls remain separate layers. Service-owned Twilio routing numbers remain plain routing identifiers so the application can match provider callbacks and purchase records; personal contact and SMS-recipient numbers use encrypted storage.

## Key rotation

The rotation command is a controlled operator tool. It defaults to a dry run and reports counts, not field values:

```sh
pnpm --filter @workspace/api-server run rotate:data-keys
```

To apply a rotation, the operator must explicitly pass `--apply`:

```sh
pnpm --filter @workspace/api-server run rotate:data-keys -- --apply
```

Before rotation, add the new key through the hosting provider's secret manager, select it as active, and retain all old keys in the keyring. Run a dry run against a non-production database first. Take and verify a database backup before any authorized apply run. Keep old keys until the backfill and application validation finish; removing an old key makes data encrypted only with that key unreadable. This migration work did not run the rotation command against production or any live Replit database.

The application never prints key values. Do not paste key material into source control, chat, logs, or this document.

## Network protection

Node outbound TLS prefers `X25519MLKEM768` and falls back to `X25519`. Startup reports the configured curve preference, not the negotiated curve for each connection. A remote peer, TLS library, or custom transport that does not support the hybrid group can negotiate a classical group instead.

The web server sets HSTS for one year on secure production requests, plus content-type, frame, referrer, and permissions headers. HSTS omits `includeSubDomains` because the service shares the hosting provider's domain. Production session cookies use `Secure`, `HttpOnly`, and `SameSite=Lax`. Proxy trust must match the Render/Cloudflare hop count configured for each deployment. Cloudflare should use Full (strict) TLS to the origin.

## Logs and AI boundaries

Structured logs redact common secret and personal-data fields. Error serializers omit raw exception messages and stacks. The provider, broker, and trading failure paths covered by the security tests use static messages instead of logging raw exceptions. Redaction covers common API-key/token formats, email, phone, SSN, and payment-card patterns; it cannot identify every arbitrary name or every possible secret format.

Stored PABLO memory and history remain available to the application but are withheld from AI context. User-authored current prompts and tool calls are still processed by the AI provider selected for that feature.

## Post-quantum limits

The hybrid curve is a preference for outbound Node TLS, not an end-to-end guarantee. Connections use classical X25519 when the peer or transport does not negotiate the hybrid group. Inbound TLS is terminated by the configured edge/origin providers.

ESP32 devices and other embedded clients are not upgraded by this server change. Their TLS stacks and firmware remain classical unless separately updated and tested. This project does not claim post-quantum protection for stored data against future cryptanalysis, third-party provider storage, or device-to-device traffic outside the Node server.
