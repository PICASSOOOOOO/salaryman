---
name: Encrypted account email lookup scope
description: Query encrypted user emails without decrypting unrelated account records.
---

Use the keyed blind-index lookup helpers when resolving a known email address or configured allowlist. Select only the fields the operation needs, usually the user ID. Do not scan and decrypt every account email to find a small set of admin, employee, or tester accounts.

**Why:** One unrelated legacy email envelope that cannot be decrypted with the active keyring can cause a broad query to fail. Broad reads also expose more personal data to application code than the lookup requires.

**How to apply:** Use `userEmailLookupCondition` or `userEmailsLookupCondition` for exact email lookups; keep legacy-plaintext matching only for the approved migration window.
