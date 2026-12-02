// Applies the SQL migrations in db/migrations to whichever database db/client.ts selects.
// Usage: npm run db:migrate

import { config } from "dotenv";
config({ path: ".env.local" });

const { closeDb, getDb, usingPglite, PGLITE_DIR } = await import("./client");

const db = await getDb();
const migrationsFolder = "db/migrations";

if (usingPglite()) {
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  await migrate(db as never, { migrationsFolder });
  console.log(`Migrations applied to PGlite (${PGLITE_DIR}).`);
} else {
  const { migrate } = await import("drizzle-orm/postgres-js/migrator");
  await migrate(db as never, { migrationsFolder });
  console.log("Migrations applied to DATABASE_URL.");
}

await closeDb();
