import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PDF fonts are read from disk at runtime; ship them with the PDF routes.
  outputFileTracingIncludes: { '/api/pdf/**': ['./src/pdf/fonts/**'] },
  // Speed: menu links prefetch whole pages (prefetch={true}); a prefetched or visited page is reused for 60 s
  // (30 s when only partly loaded). Every save calls revalidatePath, which clears this cache, so after a change
  // the next page is always fresh. Data changed on another phone can show up to a minute late.
  experimental: { staleTimes: { dynamic: 30, static: 60 } },
  // Offline helper: always fetch the newest version of it.
  async headers() {
    return [{ source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }] }];
  },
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
