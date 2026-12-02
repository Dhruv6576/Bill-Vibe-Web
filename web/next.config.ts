import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PDF fonts are read from disk at runtime; ship them with the PDF routes.
  outputFileTracingIncludes: { '/api/pdf/**': ['./src/pdf/fonts/**'] },
  // Always-fresh data: no cacheComponents / partial prefetching for a billing app.
  turbopack: {
    // Pin root to web/: the old Vite app at repo root has its own lockfile and postcss.config.js.
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
