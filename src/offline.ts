/** Asked for on the very first visit, before public/sw.js is there */
let early: string[] = [];

/** Asks public/sw.js to store files: those she is about to need (the places of an island, the pictures of a book). */
export function keepOffline(paths: string[]): void {
  const sw = navigator.serviceWorker?.controller;
  if (!sw) return void early.push(...paths);
  const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
  const urls = [...new Set([...early, ...paths])].map((path) => new URL(path, document.baseURI).href);
  early = [];
  sw.postMessage({ script, urls });
}

/** Starts the offline copy once the home screen is up, so the first screen does not wait for it. */
export function startOffline(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const sendUsed = () => keepOffline(performance.getEntriesByType('resource').map((entry) => entry.name));
  const start = () =>
    window.setTimeout(() => {
      sendUsed();
      // First visit, or a new sw.js took over: from now on it sees every file, so tell it about the ones before
      navigator.serviceWorker.addEventListener('controllerchange', sendUsed);
      // Not possible in a private window: the game then needs internet, as before
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
    }, 1500);
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
}
