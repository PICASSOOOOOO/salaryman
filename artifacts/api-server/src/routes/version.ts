import { Router } from "express";
import { createRequire } from "node:module";

declare const __BUILD_VERSION__: string;
declare const __BUILD_LABEL__: string;

function getBuildMetadata() {
  if (
    typeof __BUILD_VERSION__ !== "undefined" &&
    typeof __BUILD_LABEL__ !== "undefined"
  ) {
    return {
      version: __BUILD_VERSION__,
      label: __BUILD_LABEL__,
    };
  }
  try {
    // Keep this lazy: the production API is bundled as CommonJS, where
    // esbuild replaces import.meta.url with undefined. Production builds use
    // the constants above; this loader is only needed by the dev fallback.
    const require = createRequire(import.meta.url);
    const versionUtils = require("../../../../version-utils.cjs");
    const identity = versionUtils.getBuildIdentity({
      defaultChannel: process.env.NODE_ENV === "production" ? "PU" : "DEV",
    });
    return { version: identity.version, label: identity.label };
  } catch {
    return { version: "dev", label: "DEV" };
  }
}

const BUILD_METADATA = getBuildMetadata();

const router = Router();

router.get("/version", (_req, res) => {
  res.json(BUILD_METADATA);
});

export default router;
