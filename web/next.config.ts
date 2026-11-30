import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Always-fresh data: no cacheComponents / partial prefetching for a billing app.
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
