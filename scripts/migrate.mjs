// Custom migration runner for the Neon HTTP driver (runs one statement per call).
// Usage: pnpm db:migrate
//
// - Creates _migrations(name pk, applied_at) if needed.
// - Reads lib/db/migrations/*.sql in name order and skips files already applied.
// - Splits each file on "--> statement-breakpoint" and runs its statements AND the
//   _migrations insert together in one sql.transaction([...]). Safe to run again.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { neon } from "@neondatabase/serverless";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

try {
  process.loadEnvFile(path.join(root, ".env.local"));
} catch {
  // Fall back to the real environment (for example on Vercel).
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Add it to .env.local first.");
  process.exit(1);
}

const sql = neon(url);
const dir = path.join(root, "lib", "db", "migrations");

await sql.query(
  "CREATE TABLE IF NOT EXISTS _migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
);

const applied = new Set((await sql.query("SELECT name FROM _migrations")).map((r) => r.name));
const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();

let count = 0;
for (const file of files) {
  if (applied.has(file)) continue;
  const text = await readFile(path.join(dir, file), "utf8");
  const statements = text
    .split("--> statement-breakpoint")
    .map((s) => s.trim())
    .filter(Boolean);

  await sql.transaction([
    ...statements.map((s) => sql.query(s)),
    sql.query("INSERT INTO _migrations (name) VALUES ($1)", [file]),
  ]);
  console.log(`Applied ${file} (${statements.length} statements)`);
  count += 1;
}

console.log(count === 0 ? "Nothing to apply. The database is up to date." : `Done. Applied ${count} file(s).`);
