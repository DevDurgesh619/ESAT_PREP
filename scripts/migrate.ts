import "./load-env";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { resolve, join } from "node:path";

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env first.");
  }

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool);

  console.log("Running Drizzle migrations…");
  await migrate(db, { migrationsFolder: "./drizzle" });
  console.log("Drizzle migrations applied.");

  // Apply hand-rolled SQL files from drizzle/manual/ in lexicographic order.
  // These hold constraints that drizzle-kit can't (or shouldn't) generate:
  // partial unique indexes, REVOKE statements, etc.
  const manualDir = resolve("./drizzle/manual");
  if (existsSync(manualDir)) {
    const files = readdirSync(manualDir).filter((f) => f.endsWith(".sql")).sort();
    for (const f of files) {
      console.log(`Applying manual SQL: ${f}`);
      const sql = readFileSync(join(manualDir, f), "utf8");
      await pool.query(sql);
    }
  }

  await pool.end();
  console.log("Done.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
