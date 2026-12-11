export type DatabaseSslMode = "verify" | "no-verify" | "disable";

export interface DatabaseTlsOptions {
  rejectUnauthorized: boolean;
  ca?: string;
}

export interface DrizzleDatabaseCredentials {
  host: string;
  port: number;
  user?: string;
  password?: string;
  database: string;
  ssl: DatabaseTlsOptions | false;
}

function normalizeCaCert(raw: string | undefined): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  return trimmed.replace(/\\n/g, "\n");
}

export function resolveDatabaseSslMode(
  nodeEnv = process.env.NODE_ENV,
  env: Record<string, string | undefined> = process.env,
): DatabaseSslMode {
  const explicit = env.DATABASE_SSL_MODE?.trim().toLowerCase();
  if (explicit) {
    if (explicit === "verify" || explicit === "no-verify" || explicit === "disable") {
      return explicit;
    }
    throw new Error(
      `Invalid DATABASE_SSL_MODE "${env.DATABASE_SSL_MODE}". Use verify, no-verify, or disable.`,
    );
  }
  return nodeEnv === "production" ? "verify" : "disable";
}

/**
 * Configure PostgreSQL TLS transport from DATABASE_SSL_MODE and DATABASE_CA_CERT.
 * Defaults to strict verification ("verify") in production and disabled ("disable")
 * for colocated local development/test databases.
 */
export function getDatabaseTlsOptions(
  nodeEnv = process.env.NODE_ENV,
  env: Record<string, string | undefined> = process.env,
): DatabaseTlsOptions | undefined {
  const mode = resolveDatabaseSslMode(nodeEnv, env);
  if (mode === "disable") return undefined;
  if (mode === "no-verify") return { rejectUnauthorized: false };

  const ca = normalizeCaCert(env.DATABASE_CA_CERT);
  return ca ? { rejectUnauthorized: true, ca } : { rejectUnauthorized: true };
}

export function getDatabaseSslLogLine(
  nodeEnv = process.env.NODE_ENV,
  env: Record<string, string | undefined> = process.env,
): string {
  const mode = resolveDatabaseSslMode(nodeEnv, env);
  if (mode === "verify") {
    const hasCustomCa = Boolean(normalizeCaCert(env.DATABASE_CA_CERT));
    return `[DB TLS] mode=verify ca=${hasCustomCa ? "custom" : "system"}`;
  }
  if (mode === "no-verify") {
    return "[DB TLS] mode=no-verify (TLS enabled, peer verification disabled)";
  }
  return "[DB TLS] mode=disable";
}

export function getDrizzleDatabaseCredentials(
  databaseUrl: string,
  nodeEnv = process.env.NODE_ENV,
  env: Record<string, string | undefined> = process.env,
): DrizzleDatabaseCredentials {
  const parsed = new URL(databaseUrl);
  const database = decodeURIComponent(parsed.pathname.replace(/^\/+/, ""));
  const tls = getDatabaseTlsOptions(nodeEnv, env);
  return {
    host: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : 5432,
    ...(parsed.username ? { user: decodeURIComponent(parsed.username) } : {}),
    ...(parsed.password ? { password: decodeURIComponent(parsed.password) } : {}),
    database,
    ssl: tls ?? false,
  };
}
