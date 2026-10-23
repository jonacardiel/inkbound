// Registers the service worker that keeps the web app working offline (and
// lets iPhones "Add to Home Screen" as an app). Production builds only: in
// development it would cache stale code.
import { useUpdates } from '@/state/updates';

export function registerOffline() {
  if (__DEV__ || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  const base = process.env.EXPO_PUBLIC_BASE_URL ?? '';
  const register = () =>
    navigator.serviceWorker
      .register(`${base}/sw.js`, { scope: `${base}/` })
      .then(watchForUpdates)
      .catch(() => undefined);
  // Wait for the page to finish loading so caching doesn't compete with it,
  // unless it already has (the app bundle often runs after the load event).
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register);
}

/**
 * A new version downloads in the background and then waits. When it's ready,
 * the update screen offers "Reload now"; nothing switches without asking.
 */
function watchForUpdates(registration: ServiceWorkerRegistration) {
  const offer = (worker: ServiceWorker) =>
    useUpdates.getState().show({
      kind: 'web',
      apply: () => {
        navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true });
        worker.postMessage('SKIP_WAITING');
      },
    });

  // Downloaded on an earlier visit and still waiting.
  if (registration.waiting && navigator.serviceWorker.controller) offer(registration.waiting);
  registration.addEventListener('updatefound', () => {
    const worker = registration.installing;
    worker?.addEventListener('statechange', () => {
      // "installed" with a page already controlled means it's an update, not the first install.
      if (worker.state === 'installed' && navigator.serviceWorker.controller) offer(worker);
    });
  });
  // Home Screen apps resume instead of reloading, so look again when shown.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') registration.update().catch(() => undefined);
  });
}
