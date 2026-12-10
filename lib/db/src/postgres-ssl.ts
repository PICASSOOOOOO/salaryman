export interface DatabaseTlsOptions {
  rejectUnauthorized: true;
}

/**
 * Require encrypted PostgreSQL transport with peer verification in production.
 * Replit's local development database is colocated with the app and does not
 * use TLS, so keep that environment on its existing local connection.
 */
export function getDatabaseTlsOptions(
  nodeEnv = process.env.NODE_ENV,
): DatabaseTlsOptions | undefined {
  return nodeEnv === "production" ? { rejectUnauthorized: true } : undefined;
}
