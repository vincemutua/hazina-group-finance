import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Node-only libraries used in route handlers (statement parsing, Excel export).
  serverExternalPackages: ["pdfjs-dist", "exceljs", "@electric-sql/pglite"],
  partialPrefetching: true,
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
