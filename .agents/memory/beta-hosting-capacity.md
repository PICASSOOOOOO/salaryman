---
name: Beta hosting capacity
description: SALARYMAN's GitHub-based deployment move and minimum concurrent signed-in user capacity for beta.
---

The user selected Cloudflare for DNS, SSL, and R2 object storage, with Render for
always-on Node hosting and managed PostgreSQL. PTU and PU must run as separate
Render services. Do not target Cloudflare Workers or Cloudflare Containers.

**Why:** the user explicitly chose Cloudflare plus Render as the final hosting
layout.

**How to apply:** prepare Render web services and isolated PTU/PU databases,
Cloudflare DNS/SSL/R2 integrations, and a safe Replit fallback. Do not change DNS,
Twilio settings, or production data without separate approval.

The app must be prepared to support at least 1,000 concurrent signed-in users.
This is an application capacity target, not a count of organization members or a
requirement that all users share one city/realm.

Each city is its own server.

**Why:** the user clarified the city-to-server boundary.

**Why:** The user set the first beta day as December 25, 2026, and clarified that
the 1,000-user minimum means people must be able to sign in and use the app
concurrently, not that they are literal organization members.

**How to apply:** Evaluate deployment and scaling work against a minimum of
1,000 concurrent authenticated app users across sign-in, sessions, API, database,
and realtime services. Treat GitHub as the code source; use Render for Node
hosting and Cloudflare for DNS, SSL, and R2. Account for each city having its own
server when reasoning about game-server capacity and isolation.
Require a Render startup smoke test in addition to image construction; pass
the eagerly imported AI provider settings even when the smoke test uses dummy
values and exercises only health/static routes.

