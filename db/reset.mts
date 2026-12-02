// Deletes the local PGlite database so `db:setup` can rebuild it from scratch.
// Refuses to touch a real database: when DATABASE_URL is set it exits without changing anything.

import { config } from "dotenv";
import { rmSync } from "node:fs";
import { resolve } from "node:path";

config({ path: ".env.local" });

if (process.env.DATABASE_URL) {
  console.error("db:reset only works on the local PGlite database. DATABASE_URL is set, so nothing was changed.");
  process.exit(1);
}

const dir = resolve(process.env.PGLITE_DIR ?? ".data/pglite");
rmSync(dir, { recursive: true, force: true });
console.log(`Removed ${dir}`);
