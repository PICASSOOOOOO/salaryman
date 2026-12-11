import pino from "pino";
import { PINO_REDACT_PATHS, sanitizeLogFields } from "./sensitive-redaction";

const isProduction = process.env.NODE_ENV === "production";

export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  redact: PINO_REDACT_PATHS,
  formatters: {
    log: (object) => sanitizeLogFields(object),
  },
  ...(isProduction
    ? {}
    : {
        transport: {
          target: "pino-pretty",
          options: { colorize: true },
        },
      }),
});