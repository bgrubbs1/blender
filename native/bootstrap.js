// Usage: serve this directory over HTTPS, or http://localhost for development.
// The worker provides the strict isolation required by WASM threads on Pages.
const status = document.getElementById('splash-status');
try {
  if (!window.crossOriginIsolated) {
    if (!window.isSecureContext || !('serviceWorker' in navigator)) {
      throw new Error('This browser needs HTTPS and service workers to run Blender.');
    }
    status.textContent = 'Preparing secure browser memory…';
    await navigator.serviceWorker.register('./coi-serviceworker.js', { scope: './' });
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Browser isolation setup timed out. Refresh to retry.')), 15000);
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          clearTimeout(timeout);
          resolve();
        }, { once: true });
        if (navigator.serviceWorker.controller) {
          clearTimeout(timeout);
          resolve();
        }
      });
    }
    // A controlled navigation is needed before SharedArrayBuffer is available.
    const retryKey = 'blender-native-isolation-reload';
    if (sessionStorage.getItem(retryKey) === location.href) {
      throw new Error('Your browser blocked isolated memory. Use an updated desktop browser with WebGPU.');
    }
    sessionStorage.setItem(retryKey, location.href);
    location.reload();
  } else {
    sessionStorage.removeItem('blender-native-isolation-reload');
    if (!navigator.gpu) throw new Error('WebGPU is unavailable. Use an updated browser with hardware acceleration.');
    await import('./assets/index-H44TIe2s.js');
  }
} catch (error) {
  status.textContent = error.message;
  document.getElementById('progress-phase').textContent = 'Unable to start';
  console.error(error);
}
