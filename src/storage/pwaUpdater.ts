export interface VersionInfo {
  version: string;
  builtAt: string;
  assetCount: number;
}

export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const RELOAD_GUARD_KEY = 'target1900_sw_reload_version';
const POLL_INTERVAL_MS = 60_000;

let initialVersion: string | null = null;
let swRegistration: ServiceWorkerRegistration | null = null;
let reloadScheduled = false;

async function fetchLatestVersion(): Promise<VersionInfo | null> {
  try {
    const res = await fetch(`./version.json?_=${Date.now()}`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as VersionInfo;
    if (data && typeof data.version === 'string') {
      return data;
    }
    return null;
  } catch {
    return null;
  }
}

function triggerReloadForVersion(nextVersion: string): void {
  if (reloadScheduled) return;
  try {
    const lastReloaded = sessionStorage.getItem(RELOAD_GUARD_KEY);
    if (lastReloaded === nextVersion) return;
    sessionStorage.setItem(RELOAD_GUARD_KEY, nextVersion);
  } catch {
    // ignore storage restriction
  }
  reloadScheduled = true;
  window.location.reload();
}

export async function checkForUpdates(
  onVersionDetected?: (version: string) => void,
): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }

  try {
    if (swRegistration) {
      await swRegistration.update();
      if (swRegistration.waiting) {
        swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
    }
  } catch {
    // ignore SW update check error while offline or in dev
  }

  const latest = await fetchLatestVersion();
  if (!latest) return false;

  onVersionDetected?.(latest.version);

  if (initialVersion === null) {
    initialVersion = latest.version;
    return false;
  }

  if (latest.version !== initialVersion) {
    // Clear stale caches and force reload into the latest bundle
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => !k.endsWith(latest.version))
          .map((k) => caches.delete(k)),
      );
    }
    triggerReloadForVersion(latest.version);
    return true;
  }
  return false;
}

export function initPwaUpdater(
  onVersionDetected?: (version: string) => void,
): () => void {
  if (typeof window === 'undefined') return () => {};

  const onControllerChange = () => {
    if (initialVersion) {
      triggerReloadForVersion(`sw-${Date.now()}`);
    }
  };

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        swRegistration = reg;
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
        reg.addEventListener('updatefound', () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (
              installing.state === 'installed' &&
              navigator.serviceWorker.controller
            ) {
              installing.postMessage({ type: 'SKIP_WAITING' });
            }
          });
        });
      })
      .catch(() => {
        // dev server without sw.js is fine
      });
  }

  // 1. On boot
  void checkForUpdates(onVersionDetected);

  // 2. On visibility return / window focus
  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      void checkForUpdates(onVersionDetected);
    }
  };
  const handleOnline = () => {
    void checkForUpdates(onVersionDetected);
  };
  document.addEventListener('visibilitychange', handleVisibility);
  window.addEventListener('focus', handleOnline);
  window.addEventListener('online', handleOnline);

  // 3. Every 60 seconds
  const intervalId = window.setInterval(() => {
    void checkForUpdates(onVersionDetected);
  }, POLL_INTERVAL_MS);

  return () => {
    window.clearInterval(intervalId);
    document.removeEventListener('visibilitychange', handleVisibility);
    window.removeEventListener('focus', handleOnline);
    window.removeEventListener('online', handleOnline);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.removeEventListener(
        'controllerchange',
        onControllerChange,
      );
    }
  };
}

/**
 * Manual "キャッシュ削除して強制アップデート":
 * deletes all caches, unregisters Service Workers, and performs a cache-busted reload.
 */
export async function forceHardUpdate(): Promise<void> {
  try {
    sessionStorage.removeItem(RELOAD_GUARD_KEY);
  } catch {
    // ignore
  }
  if ('caches' in window) {
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => caches.delete(k)));
  }
  if ('serviceWorker' in navigator) {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map((r) => r.unregister()));
  }
  const url = new URL(window.location.href);
  url.searchParams.set('_upd', String(Date.now()));
  window.location.replace(url.toString());
}
