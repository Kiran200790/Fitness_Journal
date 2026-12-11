type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
type OfflineState = {
  phase: "development" | "preparing" | "ready" | "unsupported" | "error";
  online: boolean;
  update: boolean;
  installable: boolean;
  installed: boolean;
  error?: string;
};
let state: OfflineState = {
  phase: import.meta.env.PROD ? "preparing" : "development",
  online: navigator.onLine,
  update: false,
  installable: false,
  installed:
    matchMedia("(display-mode: standalone)").matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone),
};
const listeners = new Set<() => void>();
let registration: ServiceWorkerRegistration | undefined;
let installEvent: InstallEvent | undefined;
let applyingUpdate = false;
function publish(patch: Partial<OfflineState>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}
export const offlineSnapshot = () => state;
export function subscribeOffline(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function initializeOffline() {
  window.addEventListener("online", () => publish({ online: true }));
  window.addEventListener("offline", () => publish({ online: false }));
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installEvent = event as InstallEvent;
    publish({ installable: true });
  });
  window.addEventListener("appinstalled", () => {
    installEvent = undefined;
    publish({ installed: true, installable: false });
  });
  if (!import.meta.env.PROD) return;
  if (
    !isSecureContext ||
    !("serviceWorker" in navigator) ||
    !("caches" in window)
  ) {
    publish({ phase: "unsupported" });
    return;
  }
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (applyingUpdate) location.reload();
  });
  const start = async () => {
    try {
      registration = await navigator.serviceWorker.register(
        `${import.meta.env.BASE_URL}sw.js`,
        { scope: import.meta.env.BASE_URL, updateViaCache: "none" },
      );
      if (registration.waiting) publish({ update: true });
      const watch = (worker: ServiceWorker | null) => {
        if (!worker) return;
        worker.addEventListener("statechange", () => {
          if (
            worker.state === "installed" &&
            navigator.serviceWorker.controller
          )
            publish({ update: true });
          if (worker.state === "redundant" && !registration?.active)
            publish({
              phase: "error",
              error:
                "Offline download failed. Reconnect and reload to try again.",
            });
        });
      };
      watch(registration.installing);
      registration.addEventListener("updatefound", () =>
        watch(registration!.installing),
      );
      void navigator.serviceWorker.ready
        .then(async () => {
          const indexUrl = new URL(
            `${import.meta.env.BASE_URL}index.html`,
            location.origin,
          ).href;
          for (const name of (await caches.keys()).filter((name) =>
            name.startsWith("form-offline-"),
          )) {
            if (await (await caches.open(name)).match(indexUrl)) {
              publish({ phase: "ready", error: undefined });
              return;
            }
          }
          publish({
            phase: "error",
            error: "The offline copy is missing. Reconnect and reload.",
          });
        })
        .catch(() =>
          publish({
            phase: "error",
            error: "Offline storage is unavailable in this browser.",
          }),
        );
    } catch {
      publish({
        phase: "error",
        error:
          "Unable to prepare offline access. Reconnect and reload to try again.",
      });
    }
  };
  if (document.readyState === "complete") void start();
  else
    window.addEventListener(
      "load",
      () => {
        void start();
      },
      { once: true },
    );
}

export async function installApp() {
  if (!installEvent) return;
  const prompt = installEvent;
  installEvent = undefined;
  publish({ installable: false });
  try {
    await prompt.prompt();
    await prompt.userChoice;
  } catch {
    publish({
      error: "Installation was unavailable. Use your browser's install menu.",
    });
  }
}
export function applyOfflineUpdate() {
  if (!registration?.waiting) return;
  applyingUpdate = true;
  registration.waiting.postMessage({ type: "ACTIVATE_UPDATE" });
}
export async function checkOfflineUpdate() {
  if (!registration || !navigator.onLine) {
    publish({
      error:
        "Connect to the internet to check for updates. Your saved journal remains available.",
    });
    return;
  }
  try {
    await registration.update();
    publish({ error: undefined });
  } catch {
    publish({
      error:
        "Could not check for updates. Your existing offline copy is unchanged.",
    });
  }
}
