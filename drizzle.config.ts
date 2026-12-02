import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

config({ path: ".env.local" });

export default defineConfig({
  schema: "./db/schema.ts",
  out: "./db/migrations",
  dialect: "postgresql",
  dbCredentials: {
    // Use the Supabase *direct* or *session* connection string for migrations.
    url: process.env.DATABASE_URL!,
  },
  strict: true,
  verbose: true,
});
