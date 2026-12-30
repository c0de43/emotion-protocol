// Registers the offline service worker. Fails quietly on browsers without support.

export function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;

  // If a new worker takes over from an older one, reload once so the page
  // runs the fresh app instead of the previously cached one. First-time
  // installs don't reload because there was no controller to begin with.
  const hadController = Boolean(navigator.serviceWorker.controller);
  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .catch((err) => {
        console.warn('Service worker registration failed:', err);
      });
  });
}
