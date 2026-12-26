# Security hardening log

## Dec 27, 2026 (owner: "Update the outdated packages. Upgrade user websites and upgrade any discrepancies")
- **Customer websites (`/sites/<slug>`) are sealed off.** They are other people's code on our address, and could read storage and act as the signed-in visitor. `sites-proxy.ts` now sends a CSP `sandbox` without `allow-same-origin` (never add it), no opener policy (browsers refuse the page otherwise) and open resource headers so the site's own files load. Proven in Chromium with a hostile page, before and after.
- **Only our own pages may call the server with the visitor's sign-in** (`lib/cors-policy.ts`). It used to answer every site with credentials.
- **No known flaws in shipped packages** (`pnpm audit --prod` = 0): axios 1.23, mammoth 1.13, resend 6, semver 7.8.6. cheerio pins flawed parsers, so the page reader uses `lib/html-query.ts` (htmlparser2 + css-select). `package-check.yml` fails a push when a serious one appears.
- **Known and open:** the server does not verify the database's certificate (`DATABASE_SSL_MODE=no-verify`, private network; needs Render's CA). Two-step login on the owner's accounts, a restore drill and spending limits are the owner's.
