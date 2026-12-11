# Security Sweep

**Date:** 2026-12-12  
**Branch:** `security-sweep`, based on `hosting-move` at `877e8698`  
**Status:** Partial; unresolved findings below still need review before security sign-off.

## Findings and fixes

### Dependencies

- `pnpm audit` found **0 high and 0 critical npm advisories**.
- It found three moderate advisories for `css-what@6.2.2`; the available fix is `8.1.0`, a major-version upgrade. It was not upgraded in this sweep.
- The Replit/OSV dependency scan also reported two high-severity records, `CVE-2026-103111` and `CVE-2026-89161`, with ecosystem `GIT` but blank package names and versions and no fix versions. They cannot be mapped to a dependency from the scan output.

### Authentication and access control

- Reviewed representative authentication, organization membership/role, account, connector, storage, and user-owned data routes.
- No confirmed IDOR or missing server-side ownership/membership check was found in the reviewed routes. This is not a claim that every route received a full manual audit.

### Webhooks

- Stripe verifies `stripe-signature` against the raw request body and rejects missing or invalid signatures.
- Twilio routes already used signature validation except the campaign SMS inbound and status callbacks. Those callbacks now reject missing or invalid signatures using the shared validator.

### SQL, file paths, and SSRF

- Replaced three dynamically interpolated admin ID-list filters with parameterized `inArray` filters.
- The general safe-fetch helper previously checked DNS results and then allowed the HTTP client to resolve the host again. It now pins each connection to the validated public IP and revalidates every redirect hop.
- The organization-site proxy already pinned validated addresses and rejected private or metadata destinations. Other reviewed URL-fetching routes use one of these safe-fetch helpers.
- Reviewed object and repository file paths. Object keys remain under configured storage namespaces; no confirmed local filesystem traversal path was found.
- Remaining admin `sql.raw` uses are limited to fixed SQL and reset tooling that constructs table/column identifiers from database metadata with quoting and literal escaping; they are restricted to the platform-admin reset flow.

### Uploads

- Business-data uploads now allow known document/media MIME types, reject active/executable types, enforce a 2 GiB declared-size ceiling, and compare the stored size and MIME type at completion. Mismatched objects are deleted and their records hidden.
- Business-data downloads send `X-Content-Type-Options: nosniff`. Organization-document upload flows also apply explicit type/size limits and verify stored metadata.
- Generic per-user upload requests now allow only audio/image MIME types and enforce declared-size limits (25 MiB for images, 512 MiB for audio). Private-object reads send `X-Content-Type-Options: nosniff`.
- **Still unresolved:** generic per-user presigned uploads and the document-tool upload endpoint do not bind the declared size and MIME type to the signed PUT request or verify them through a completion step. A client can ignore the declared size when uploading; strict provider-enforced limits are not established for these paths.

### PABLO and AI tools

- Reviewed the PABLO chat workbench and agent tool sets. No tool that sends messages, buys items, or deletes records was found in the inspected paths.
- Repository, spreadsheet, and uploaded-file content is treated as untrusted data. CRM import skips existing records; organization-scoped tools rely on server-side access checks. Publishing pages and enabling automations require a follow-up confirmation naming the target.
- **Still unresolved:** this was a focused review of the inspected tool sets, not a full review of every AI-backed route and connector.

### Rate limits

- Added per-user request limits for direct SMS sends, SMS campaign requests, Pablo command generation, and Pablo agent/orchestration. Public email screening now has a per-IP limit. The main Pablo chat already uses usage quotas and the guest path has a cap.
- The application has no local email OTP or password-reset endpoints on this branch; those flows are handled by the configured identity provider.
- **Still unresolved:** the new limiter is in-memory and per process. Multiple Render instances do not share counters. Identity-provider OTP/password-reset limits must be confirmed in provider settings.

### Secrets and privacy scans

- Scanned the current worktree and Git history for common private-key and API-token patterns. No matching paths were found. `gitleaks` and `trufflehog` were not installed, so this was a pattern-based scan rather than a dedicated secret scanner. No secret values were printed.
- The automated static scan reported 13 medium findings; the privacy scan reported 2 medium and 8 low findings. The reviewed phone-snapshot result was not reproducible because the stored snapshot sanitizer clears phone and name fields.

## Commits pushed to `security-sweep`

- `b0b63b79` — Pin safe fetch connections to validated IPs.
- `11190101` — Restrict business file uploads to safe types and verify stored metadata.
- `90a46816` — Verify signatures on campaign SMS webhooks.
- `fab8dab6` — Rate limit SMS and Pablo action endpoints.
- `8b9ae210` — Parameterize admin ID list filters.
- `4cedb377` — Limit generic user upload types and declared sizes.

## Remaining before sign-off

1. Map or dismiss the two unclassified high OSV records.
2. Decide whether to take the major `css-what` upgrade for the three moderate advisories.
3. Add provider-enforced or completion-verified limits to generic presigned upload paths.
4. Use a shared rate-limit store if the Render deployment runs multiple instances; verify identity-provider OTP/reset throttles.
5. Complete a route-by-route review of AI tools, access control, and upload handlers beyond the representative paths reviewed here.
