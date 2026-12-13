// Scoped to /blender/native/; does not control the launcher or other repositories.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;
  if (request.cache === 'only-if-cached' && request.mode !== 'same-origin') return;
  event.respondWith((async () => {
    const response = await fetch(request, request.mode === 'navigate' ? { cache: 'no-cache' } : undefined);
    if (response.type === 'opaque' || response.status === 0) return response;
    const headers = new Headers(response.headers);
    // DIP isolates this document even inside a non-isolated editor webview.
    // Keep COOP/COEP for top-level browsers without DIP support.
    headers.set('Document-Isolation-Policy', 'isolate-and-require-corp');
    headers.set('Cross-Origin-Opener-Policy', 'same-origin');
    headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
    headers.set('Cross-Origin-Resource-Policy', 'same-origin');
    // Fetch already decoded the body. Do not advertise the original encoding.
    headers.delete('Content-Encoding');
    headers.delete('Content-Length');
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  })());
});
