/* AIBOS without internet. Business figures are never kept here: only the
   program files, the offline page, and the pages made to work without a
   connection (scanning, and a driver's own delivery). */
const FILES = "aibos-files-v1";
const PAGES = "aibos-pages-v1";
const OFFLINE = "/offline";
const KEEP = [/^\/d\/[\w-]{20,}$/, /^\/dashboard\/(inventory|sales)\/scan$/, /^\/dashboard\/procurement\/[\w-]+\/scan$/];
const keeps = (path) => KEEP.some((k) => k.test(path));

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(FILES).then((c) => c.addAll([OFFLINE, "/icons/icon-192.png"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith("aibos-") && n !== FILES && n !== PAGES).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

async function save(request, response) {
  if (response.ok && !response.redirected) await (await caches.open(PAGES)).put(new URL(request.url || request, self.location.origin).pathname, response);
}

self.addEventListener("message", (e) => {
  const { type, path, files } = e.data || {};
  if (type === "keep" && keeps(path)) {
    e.waitUntil(
      (async () => {
        await save(self.location.origin + path, await fetch(path, { credentials: "same-origin", headers: { Accept: "text/html" } }));
        const c = await caches.open(FILES);
        await Promise.all((files || []).filter((f) => new URL(f).pathname.startsWith("/_next/static/")).map(async (f) => (await c.match(f)) || c.add(f).catch(() => {})));
        // Old versions of the program pile up otherwise.
        const keys = await c.keys();
        if (keys.length > 400) await Promise.all(keys.slice(0, keys.length - 300).filter((k) => new URL(k.url).pathname.startsWith("/_next/")).map((k) => c.delete(k)));
      })().catch(() => {})
    );
  }
  // Someone signed out, or someone else signs in on this device.
  if (type === "forget") e.waitUntil(caches.open(PAGES).then(async (c) => Promise.all((await c.keys()).filter((k) => new URL(k.url).pathname.startsWith("/dashboard")).map((k) => c.delete(k)))));
});

self.addEventListener("fetch", (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    // These names change with every version, so what is kept is always right.
    e.respondWith(
      caches.match(request).then(
        (kept) =>
          kept ||
          fetch(request).then((r) => {
            if (r.ok) {
              const copy = r.clone();
              e.waitUntil(caches.open(FILES).then((c) => c.put(request, copy)));
            }
            return r;
          })
      )
    );
    return;
  }

  if (request.mode === "navigate") {
    e.respondWith(
      fetch(request)
        .then((r) => {
          if (keeps(url.pathname)) e.waitUntil(save(request, r.clone()));
          return r;
        })
        .catch(async () => (await caches.match(url.pathname, { cacheName: PAGES })) || (await caches.match(OFFLINE)) || Response.error())
    );
  }
});
