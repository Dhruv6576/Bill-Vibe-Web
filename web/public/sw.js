// Munim offline helper. Keeps a copy of each page opened with internet, and the app's script and
// style files, so the app still opens with no internet (showing the last copy).
// Saving offline is handled by the page itself (src/lib/outbox.ts), not here.
const CACHE = 'munim-pages-v1';
// Added to a page served from the saved copy: tells the app to show its offline lock, and hides the page until unlocked.
const COPY_MARK = '<script>window.__munimCopy=1</script><style id="munim-copy-hide">body{visibility:hidden}#offline-lock{visibility:visible}</style>';

const OFFLINE_PAGE = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Munim: no internet</title>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0b0a;color:#f3efe6;font:16px system-ui,sans-serif;text-align:center;padding:24px">
<div><h1 style="font-size:22px">No internet</h1><p>This page was not saved on this phone yet.<br>Open it once with internet and it will work offline next time.</p>
<p><a href="/" style="color:#d9b26a">Go to Home</a></p></div></body></html>`;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  // ponytail: old script files from past versions stay until the browser clears them; add pruning if storage ever matters.
  if (url.pathname.startsWith('/_next/static/')) e.respondWith(fromCacheFirst(req));
  else if (req.mode === 'navigate') e.respondWith(page(req));
});

async function fromCacheFirst(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

// Internet first, so pages are always fresh when online; the saved copy only when the network fails.
async function page(req) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(req);
    const path = new URL(res.url).pathname;
    if (path.startsWith('/login')) await caches.delete(CACHE); // logged out: drop every saved page
    else if (res.ok && !res.redirected && !path.startsWith('/lock')) await cache.put(req, res.clone());
    return res;
  } catch {
    return savedCopy(cache, req);
  }
}

// No network. The lock page cannot work offline, so open the page it was protecting; the app locks it itself.
async function savedCopy(cache, req) {
  const url = new URL(req.url);
  const target = url.pathname.startsWith('/lock') ? new URL(url.searchParams.get('next') || '/', url.origin).href : req;
  const hit = (await cache.match(target)) || (await cache.match(target, { ignoreSearch: true }));
  if (!hit) return new Response(OFFLINE_PAGE, { headers: { 'content-type': 'text/html; charset=utf-8' } });
  const html = (await hit.text()).replace('<head>', '<head>' + COPY_MARK);
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } });
}
