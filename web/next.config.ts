import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
