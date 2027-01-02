import type { NextConfig } from "next";

// What a page may load and where it may send data: only this site and our own database. Next needs inline scripts.
const db = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const dev = process.env.NODE_ENV === 'development';
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${db}`,
  `connect-src 'self' ${db}${dev ? ' ws:' : ''}`,
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // PDF fonts are read from disk at runtime; ship them with the PDF routes.
  outputFileTracingIncludes: { '/api/pdf/**': ['./src/pdf/fonts/**'] },
  // Speed: menu links prefetch whole pages (prefetch={true}); a prefetched or visited page is reused for 60 s
  // (30 s when only partly loaded). Every save calls revalidatePath, which clears this cache, so after a change
  // the next page is always fresh. Data changed on another phone can show up to a minute late.
  experimental: { staleTimes: { dynamic: 30, static: 60 } },
  // Offline helper: always fetch the newest version of it.
  async headers() {
    return [
      { source: '/(.*)', headers: [
        { key: 'Content-Security-Policy', value: CSP },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'same-origin' },
        { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
        { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
      ] },
      { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }] },
    ];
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
