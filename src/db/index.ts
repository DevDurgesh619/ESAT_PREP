// Drizzle Postgres client — pooled. Used by app routes, scripts, and tests.
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL is not set. Copy .env.example to .env and start Postgres via docker compose.",
  );
}

declare global {
  // Reuse pool across hot reloads in dev.
  // eslint-disable-next-line no-var
  var __esat_pool: Pool | undefined;
}

const pool =
  globalThis.__esat_pool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 10,
  });

if (process.env.NODE_ENV !== "production") {
  globalThis.__esat_pool = pool;
}

export const db = drizzle(pool, { schema });
export { schema };
