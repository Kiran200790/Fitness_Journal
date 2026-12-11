const CACHE_NAME = "FORM_CACHE_PLACEHOLDER";
const ASSET_PATHS = ["FORM_ASSETS_PLACEHOLDER"];
const shell = new URL("index.html", self.registration.scope).href;

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        await cache.addAll(
          ASSET_PATHS.map(
            (path) =>
              new Request(new URL(path, self.registration.scope), {
                cache: "reload",
              }),
          ),
        );
      } catch (error) {
        await caches.delete(CACHE_NAME);
        throw error;
      }
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const previous = (await caches.keys()).filter(
        (name) => name.startsWith("form-offline-") && name !== CACHE_NAME,
      );
      await Promise.all(
        previous.slice(0, -1).map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "ACTIVATE_UPDATE")
    event.waitUntil(self.skipWaiting());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (
    request.method !== "GET" ||
    new URL(request.url).origin !== self.location.origin
  )
    return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      if (request.mode === "navigate") {
        const cachedShell = await cache.match(shell, { ignoreVary: true });
        if (cachedShell) return cachedShell;
      }
      const cached = await cache.match(request, { ignoreVary: true });
      if (cached) return cached;
      for (const name of (await caches.keys()).filter(
        (name) => name.startsWith("form-offline-") && name !== CACHE_NAME,
      )) {
        const previous = await (
          await caches.open(name)
        ).match(request, { ignoreVary: true });
        if (previous) return previous;
      }
      try {
        return await fetch(request);
      } catch {
        return new Response("This resource is unavailable offline.", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
      }
    })(),
  );
});
