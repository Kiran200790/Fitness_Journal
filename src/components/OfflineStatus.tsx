import { useSyncExternalStore } from "react";
import { Button } from "@walmart/ld-kit";
import {
  applyOfflineUpdate,
  checkOfflineUpdate,
  installApp,
  offlineSnapshot,
  subscribeOffline,
} from "../offline";

export default function OfflineStatus({ disabled }: { disabled: boolean }) {
  const state = useSyncExternalStore(subscribeOffline, offlineSnapshot);
  const label = {
    development: "Development preview",
    preparing: "Preparing offline copy...",
    ready: "Ready offline",
    unsupported: "HTTPS required for offline installation",
    error: "Offline setup incomplete",
  }[state.phase];
  return (
    <section
      className="offline-status"
      aria-label="Installation and offline access"
    >
      <h2>Install / offline access</h2>
      <p role="status">
        <strong>{label}</strong> ·{" "}
        {state.online ? "Network connected" : "No network connection"}
      </p>
      {state.phase === "development" && (
        <p className="muted">
          Offline caching is enabled in the production build, not this
          development preview. iPhone installation needs a one-time HTTPS visit.
        </p>
      )}
      {state.phase === "unsupported" && (
        <p className="muted">
          Open the HTTPS version to install. A local-network HTTP address cannot
          prepare an offline app on iPhone.
        </p>
      )}
      {state.phase === "preparing" && (
        <p className="muted">
          Keep this page open until the offline copy is ready.
        </p>
      )}
      {state.phase === "ready" && (
        <>
          <p className="muted">
            Entries, photos, and charts work on this device without your Mac or
            an internet connection. First installation and app updates need a
            connection. Keep a backup: browsers can clear local storage.
          </p>
          <p className="muted">
            {state.installed
              ? "Opened as an installed app."
              : "iPhone: open this HTTPS address in Safari, then Share > Add to Home Screen > Open as Web App > Add. Reopen it once while connected and check this status before going offline."}
          </p>
          <div className="button-row">
            {state.installable && (
              <Button
                disabled={disabled}
                onClick={() => {
                  void installApp();
                }}
              >
                Install Form
              </Button>
            )}
            {state.update ? (
              <Button disabled={disabled} onClick={applyOfflineUpdate}>
                Update app & reload
              </Button>
            ) : (
              <Button
                variant="secondary"
                disabled={disabled || !state.online}
                onClick={() => {
                  void checkOfflineUpdate();
                }}
              >
                Check for updates
              </Button>
            )}
          </div>
        </>
      )}
      {state.error && <p role="status">{state.error}</p>}
      <p className="caption">
        A new address or browser has separate storage. Export a backup from the
        old address, then restore it in the installed app.
      </p>
    </section>
  );
}
