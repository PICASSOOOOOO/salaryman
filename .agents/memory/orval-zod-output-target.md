---
name: Orval Zod output target
description: Keep generated validators compatible with the workspace's Zod runtime.
---

Pin Orval's Zod output to version 4 while `@workspace/api-zod` uses Zod 4.

**Why:** Zod 3 had a high-severity denial-of-service advisory with no patched Zod 3 release. The workspace intentionally migrated to Zod 4; leaving Orval's target on 3 makes generated coercion schemas incompatible with Zod 4, while relying on auto-selection can emit output that does not match the installed runtime.

**How to apply:** Keep the explicit Zod 4 version in the Orval config. After changing the OpenAPI spec, regenerate the clients, run workspace typecheck and API-Zod tests, then smoke-start the API server.