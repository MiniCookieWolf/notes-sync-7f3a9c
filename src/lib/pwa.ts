import { Capacitor } from '@capacitor/core';
import { APP_VERSION, compareVersions } from './updater';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

export interface PwaState {
  isStandalone: boolean;
  canInstall: boolean;
  installed: boolean;
}

export interface RemoteVersionMeta {
  version: string;
  buildId?: string;
  publishedAt?: string;
}

export interface PwaUpdateOutcome {
  status: 'updated' | 'up_to_date' | 'error';
  message: string;
  latestVersion?: string;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installedFlag = false;
let swReg: ServiceWorkerRegistration | undefined;
const subscribers = new Set<(state: PwaState) => void>();

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

export function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const standaloneMedia = window.matchMedia?.('(display-mode: standalone)').matches ?? false;
  const iosStandalone = Boolean((navigator as { standalone?: boolean }).standalone);
  return standaloneMedia || iosStandalone || isNativeApp();
}

export function getPwaState(): PwaState {
  const standalone = isStandaloneMode();
  return {
    isStandalone: standalone,
    canInstall: !standalone && deferredPrompt !== null,
    installed: installedFlag || standalone,
  };
}

function notifySubscribers() {
  const snapshot = getPwaState();
  for (const cb of subscribers) cb(snapshot);
}

/** Remove temporary _upd / _t cache-buster params after a forced PWA update navigation. */
export function cleanUpdateQueryParams(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('_upd') && !url.searchParams.has('_t')) return;
    url.searchParams.delete('_upd');
    url.searchParams.delete('_t');
    window.history.replaceState(window.history.state, '', url.toString());
  } catch {
    // ignore URL parse errors
  }
}

/** Build a cache-busted URL for hard-reloading the shell past browser & GitHub Pages CDN caches. */
export function buildCacheBustedUrl(currentHref: string, targetVersion?: string, nowMs = Date.now()): string {
  const url = new URL(currentHref);
  url.searchParams.set('_upd', targetVersion || String(nowMs));
  url.searchParams.set('_t', String(nowMs));
  return url.toString();
}

if (typeof window !== 'undefined') {
  setTimeout(() => {
    void clearOldDataCaches(false);
  }, 0);

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    notifySubscribers();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    installedFlag = true;
    notifySubscribers();
  });
}

export function subscribePwaState(cb: (state: PwaState) => void): () => void {
  subscribers.add(cb);
  cb(getPwaState());
  return () => {
    subscribers.delete(cb);
  };
}

export async function triggerPwaInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (!deferredPrompt) return 'unavailable';
  try {
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    deferredPrompt = null;
    if (outcome === 'accepted') {
      installedFlag = true;
    }
    notifySubscribers();
    return outcome;
  } catch {
    deferredPrompt = null;
    notifySubscribers();
    return 'unavailable';
  }
}

export function setSwRegistration(reg: ServiceWorkerRegistration | undefined): void {
  swReg = reg;
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) {
      return await navigator.storage.persist();
    }
  } catch {
    // ignore
  }
  return false;
}

export async function getStorageInfo(): Promise<{
  persisted: boolean;
  usageMb: number | null;
  quotaMb: number | null;
}> {
  let persisted = false;
  let usageMb: number | null = null;
  let quotaMb: number | null = null;
  try {
    if (navigator.storage?.persisted) {
      persisted = await navigator.storage.persisted();
    }
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      if (typeof est.usage === 'number') usageMb = Number((est.usage / (1024 * 1024)).toFixed(1));
      if (typeof est.quota === 'number') quotaMb = Number((est.quota / (1024 * 1024)).toFixed(0));
    }
  } catch {
    // ignore
  }
  return { persisted, usageMb, quotaMb };
}

export async function clearOldDataCaches(clearAllData = false): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) =>
          clearAllData
            ? k.startsWith('studypro-data-cache-')
            : k === 'studypro-data-cache-v1' ||
              k === 'studypro-data-cache-v2' ||
              k === 'studypro-data-cache-v3' ||
              k === 'studypro-data-cache-v4' ||
              k === 'studypro-data-cache-v5' ||
              k === 'studypro-data-cache-v6' ||
              k === 'studypro-data-cache-v7' ||
              k === 'studypro-data-cache-v8' ||
              k === 'studypro-data-cache-v9' ||
              k === 'studypro-data-cache-v10' ||
              k === 'studypro-data-cache-v11' ||
              k === 'studypro-data-cache-v12'
        )
        .map((k) => caches.delete(k))
    );
  } catch {
    // ignore cache cleanup errors
  }
}

/**
 * Purge Workbox app-shell precaches and data caches + unregister stale Service Workers.
 * User progress in localStorage and clinical image cache (studypro-images-cache-*) stay 100% intact.
 */
export async function purgePwaShellCachesAndUnregisterSw(): Promise<void> {
  if (typeof caches !== 'undefined') {
    try {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter(
            (k) =>
              k.startsWith('workbox-precache') ||
              k.startsWith('studypro-data-cache-') ||
              k.startsWith('vite-pwa')
          )
          .map((k) => caches.delete(k))
      );
    } catch {
      // ignore cache errors
    }
  }
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
      swReg = undefined;
    } catch {
      // ignore SW unregister errors
    }
  }
}

/** Fetch version.json bypassing browser HTTP cache, Service Worker, and CDN query cache. */
export async function fetchRemoteVersionInfo(timeoutMs = 8000): Promise<RemoteVersionMeta | null> {
  const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL || './';
  const nonce = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const url = `${base}version.json?_t=${encodeURIComponent(nonce)}`;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, {
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
      },
      signal: controller?.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<RemoteVersionMeta>;
    if (!data || typeof data.version !== 'string' || !data.version.trim()) return null;
    return {
      version: data.version.trim(),
      buildId: typeof data.buildId === 'string' ? data.buildId : undefined,
      publishedAt: typeof data.publishedAt === 'string' ? data.publishedAt : undefined,
    };
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Lightweight background check for a newer web PWA version (returns latest version if newer, else null). */
export async function checkRemotePwaVersion(): Promise<RemoteVersionMeta | null> {
  if (isNativeApp()) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  const meta = await fetchRemoteVersionInfo(6000);
  if (meta && compareVersions(meta.version, APP_VERSION) > 0) {
    return meta;
  }
  return null;
}

/** Wait for an installing/waiting Service Worker to activate and claim control (bounded by timeoutMs). */
function waitForSwActivation(reg: ServiceWorkerRegistration, timeoutMs = 6000): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      resolve(false);
      return;
    }

    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      resolve(ok);
    };

    const onControllerChange = () => finish(true);
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

    const timer = setTimeout(() => finish(false), timeoutMs);

    const activateWorker = (worker: ServiceWorker | null) => {
      if (!worker) return;
      if (worker.state === 'activated') {
        finish(true);
        return;
      }
      if (worker.state === 'installed') {
        try {
          worker.postMessage({ type: 'SKIP_WAITING' });
        } catch {
          // ignore
        }
      }
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed') {
          try {
            worker.postMessage({ type: 'SKIP_WAITING' });
          } catch {
            // ignore
          }
        } else if (worker.state === 'activated') {
          finish(true);
        } else if (worker.state === 'redundant') {
          finish(false);
        }
      });
    };

    if (reg.waiting) {
      activateWorker(reg.waiting);
    } else if (reg.installing) {
      activateWorker(reg.installing);
    } else {
      reg.addEventListener(
        'updatefound',
        () => activateWorker(reg.installing),
        { once: true }
      );
      // If no updatefound fires within 1.5s, bail early instead of stalling
      setTimeout(() => {
        if (!reg.installing && !reg.waiting) finish(false);
      }, 1500);
    }
  });
}

function reloadShellNow(targetVersion?: string): void {
  if (typeof window === 'undefined') return;
  const busted = buildCacheBustedUrl(window.location.href, targetVersion);
  window.location.replace(busted);
}

/**
 * Reliable PWA update check & apply:
 * 1. Fetches fresh `version.json` bypassing CDN & SW caches.
 * 2. Checks SW `reg.update()` and waits properly for installation/activation (not a blind 900ms timer).
 * 3. If a newer version exists on the server but the old SW stayed stuck (e.g. CDN cached sw.js),
 *    safely purges Workbox precache + unregisters old SW (preserving all user progress in localStorage)
 *    and performs a cache-busted hard navigation straight into the latest version!
 */
export async function checkAndApplyPwaUpdate(
  onProgress?: (step: string) => void
): Promise<PwaUpdateOutcome> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      status: 'error',
      message: 'Perangkat sedang offline. Sambungkan internet lalu coba cek pembaruan lagi.',
    };
  }

  try {
    onProgress?.('Memeriksa versi terbaru di server...');
    const remote = await fetchRemoteVersionInfo(8000);
    const hasNewerRemoteVersion = Boolean(
      remote && compareVersions(remote.version, APP_VERSION) > 0
    );
    const remoteVersion = remote?.version || APP_VERSION;

    let hasSwUpdate = false;
    let reg: ServiceWorkerRegistration | undefined;
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      try {
        reg = swReg ?? (await navigator.serviceWorker.getRegistration());
        if (reg) {
          await reg.update();
          if (reg.waiting || reg.installing) {
            hasSwUpdate = true;
          }
        }
      } catch {
        // SW check can fail on transient network/localhost errors; version.json check still works
      }
    }

    if (hasNewerRemoteVersion) {
      onProgress?.(`Versi baru v${remoteVersion} ditemukan! Membersihkan cache lama & memuat v${remoteVersion}...`);
      await purgePwaShellCachesAndUnregisterSw();
      reloadShellNow(remoteVersion);
      return {
        status: 'updated',
        latestVersion: remoteVersion,
        message: `Memuat versi terbaru v${remoteVersion}...`,
      };
    }

    if (hasSwUpdate) {
      onProgress?.('Pembaruan aplikasi ditemukan! Mengaktifkan versi terbaru...');
      await clearOldDataCaches(true);

      let swActivated = false;
      if (reg) {
        swActivated = await waitForSwActivation(reg, 6000);
      }

      if (!swActivated) {
        onProgress?.('Membersihkan cache aplikasi lama & memuat ulang...');
        await purgePwaShellCachesAndUnregisterSw();
      }

      reloadShellNow(remoteVersion);
      return {
        status: 'updated',
        latestVersion: remoteVersion,
        message: `Memuat pembaruan v${remoteVersion}...`,
      };
    }

    if (!remote && !reg) {
      return {
        status: 'error',
        message:
          'Tidak dapat menghubungi server pembaruan. Coba lagi beberapa saat atau gunakan Paksa Muat Ulang.',
      };
    }

    await clearOldDataCaches(false);
    return {
      status: 'up_to_date',
      latestVersion: remoteVersion,
      message: `Aplikasi web sudah versi terbaru (v${APP_VERSION}).`,
    };
  } catch {
    return {
      status: 'error',
      message: 'Gagal memeriksa pembaruan. Pastikan internet aktif lalu coba lagi.',
    };
  }
}

/**
 * Guaranteed manual escape hatch: clears app shell precache & data cache, unregisters stale SW,
 * keeps 100% of user progress in localStorage intact, and hard-loads fresh index.html from network.
 */
export async function forceHardRefreshPwa(
  onProgress?: (step: string) => void
): Promise<PwaUpdateOutcome> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      status: 'error',
      message: 'Perangkat sedang offline. Sambungkan internet sebelum memuat ulang paksa.',
    };
  }
  try {
    onProgress?.('Membersihkan cache Service Worker & memuat ulang dari server...');
    const remote = await fetchRemoteVersionInfo(5000);
    await purgePwaShellCachesAndUnregisterSw();
    reloadShellNow(remote?.version);
    return {
      status: 'updated',
      latestVersion: remote?.version,
      message: 'Memuat ulang aplikasi dari server...',
    };
  } catch {
    return {
      status: 'error',
      message: 'Gagal membersihkan cache aplikasi. Coba tutup lalu buka ulang browser.',
    };
  }
}
