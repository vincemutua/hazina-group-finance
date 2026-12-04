import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Node-only libraries used in route handlers (statement parsing, Excel export).
  serverExternalPackages: ["pdfjs-dist", "exceljs", "@electric-sql/pglite"],
  partialPrefetching: true,
  // Reset demo builds the demo in an in-memory PGlite (db/seed/snapshot.ts), which needs the
  // migration files and PGlite's Postgres build at run time. The Demo data badge is on every page.
  outputFileTracingIncludes: {
    "/**": ["./db/migrations/**/*", "./node_modules/@electric-sql/pglite/dist/**/*"],
  },
  // Dev only: let phones and other computers on the home/office network open the dev
  // server by IP (http://192.168.x.x:3000). Without this, Next blocks the dev JavaScript
  // for those origins, so the page never hydrates (no charts, theme toggle dead).
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
