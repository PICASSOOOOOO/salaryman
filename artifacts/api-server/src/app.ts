import express, { type ErrorRequestHandler, type Express } from "express";
import { randomUUID } from "node:crypto";
import cors from "cors";
import cookieParser from "cookie-parser";
import path from "path";
import pinoHttp from "pino-http";
import { authMiddleware } from "./middlewares/authMiddleware";
import { logger } from "./lib/logger";
import { isPabloRequestId, safePabloErrorFields } from "./lib/pablo-chat-diagnostics";
import router from "./routes";
import { isLocalDevLoginEnabled, localDevLoginRouter } from "./lib/local-dev-login";
import sitesProxyRouter from "./sites-proxy";
import { corsPolicy } from "./lib/cors-policy";

declare global {
  namespace Express {
    interface Request {
      rawBody?: Buffer;
    }
  }
}

const app: Express = express();
app.disable("x-powered-by");

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(self), microphone=(self), display-capture=(self), geolocation=()");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  res.setHeader("Cross-Origin-Resource-Policy", "same-site");
  res.setHeader("X-Permitted-Cross-Domain-Policies", "none");
  res.setHeader(
    "Content-Security-Policy",
    "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'",
  );
  if (process.env.NODE_ENV === "production" && req.secure) {
    // Do not use includeSubDomains on the shared *.onrender.com PTU host.
    res.setHeader("Strict-Transport-Security", "max-age=31536000");
  }
  next();
});

// Trust the configured number of reverse-proxy hops (1 for Render/Replit, 2 for
// Cloudflare -> Render) so req.protocol, req.secure, and req.ip are accurate
// without allowing arbitrary client-spoofed X-Forwarded-For headers.
const parsedTrustProxyHops = Number(process.env.TRUST_PROXY_HOPS ?? "1");
app.set(
  "trust proxy",
  Number.isInteger(parsedTrustProxyHops) && parsedTrustProxyHops >= 0
    ? parsedTrustProxyHops
    : 1,
);

// Keep detailed access logs scoped to Pablo chat. The validated request ID is
// echoed to the browser so client diagnostics can be matched without logging
// request bodies, cookies, or query strings.
app.use("/api/chat/pablo", pinoHttp({
  logger,
  genReqId(req, res) {
    const incomingId = req.headers["x-request-id"];
    const requestId = isPabloRequestId(incomingId) ? incomingId : randomUUID();
    res.setHeader("X-Request-Id", requestId);
    return requestId;
  },
  serializers: {
    req(req) {
      return {
        id: req.id,
        method: req.method,
        url: req.url?.split("?")[0],
      };
    },
    res(res) {
      return { statusCode: res.statusCode };
    },
  },
}));

app.use(cors(corsPolicy));
app.use(cookieParser());
app.use((req, res, next) => {
  if (req.originalUrl === "/api/stripe/webhook") {
    next();
  } else if (req.originalUrl.startsWith("/api/bots/webhook/")) {
    express.json({
      limit: "50mb",
      verify: (_req, _res, buf) => {
        req.rawBody = buf;
      },
    })(req, res, next);
  } else {
    express.json({ limit: "50mb" })(req, res, next);
  }
});
app.use(express.urlencoded({ extended: true, limit: "50mb" }));
// Default req.body to {} for any request that didn't carry a parseable body
// (missing/incorrect Content-Type, empty payload, scanner traffic). Without
// this, route handlers that destructure req.body crash with the production
// error: "Cannot destructure property 'X' of 't.body' as it is undefined".
app.use((req, _res, next) => {
  if (req.body == null) req.body = {};
  next();
});

// Lightweight health probes — answered before auth so platform cold-boot
// probes get an immediate 200 even while seeders are running in the background.
app.get("/api/healthz", (_req, res) => {
  res.json({ status: "ok" });
});
app.get("/api", (_req, res) => {
  res.json({ status: "ok" });
});
// Plain HTTP GET /ws probe (non-WebSocket-upgrade) returns OK for health checks.
app.get("/ws", (_req, res) => {
  res.json({ status: "ok" });
});

app.use(authMiddleware);

// Local machines only (LOCAL_DEV_LOGIN=1, no Replit env): Replit OIDC cannot call back to localhost.
if (isLocalDevLoginEnabled()) app.use("/api", localDevLoginRouter());

app.use("/api", router);

const logUnhandledPabloError: ErrorRequestHandler = (error, req, _res, next) => {
  const path = req.originalUrl.split("?")[0];
  if (path.startsWith("/api/chat/pablo/") && req.log) {
    req.log.error(
      { phase: "unhandled-route-error", ...safePabloErrorFields(error) },
      "Unhandled Pablo chat API error",
    );
  }
  next(error);
};
app.use(logUnhandledPabloError);

// Public reverse-proxy for org Framer sites at /sites/<slug>. Must sit ABOVE the
// production static middleware + SPA splat so it isn't swallowed by index.html.
app.use("/sites", sitesProxyRouter);

if (process.env.NODE_ENV === "production") {
  const staticPath = path.resolve(__dirname, "../../interview-helper/dist/public");
  app.use(
    express.static(staticPath, {
      setHeaders(res, filePath) {
        if (filePath.endsWith(".html")) {
          res.setHeader("Cache-Control", "no-cache");
        } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        }
      },
    }),
  );
  app.get("/{*splat}", (req, res) => {
    // A missing hashed asset (stale tab after a deploy) must 404, not get
    // index.html, which the browser rejects as a bad JavaScript MIME type.
    if (req.path.startsWith("/assets/")) {
      res.status(404).setHeader("Cache-Control", "no-store");
      res.type("text/plain").send("Not found");
      return;
    }
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile(path.join(staticPath, "index.html"));
  });
}

export default app;
