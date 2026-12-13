// Usage: serve this directory over HTTPS, or http://localhost for development.
// The worker provides the strict isolation required by WASM threads on Pages.
const status = document.getElementById('splash-status');
const retryKey = 'blender-native-isolation-reload-v2';
// Only fixed readiness states cross the frame boundary; never project data.
const reportState = state => {
  if (window.parent !== window) window.parent.postMessage({ type: 'blender-browser-status', state }, '*');
};
try {
  if (!window.crossOriginIsolated) {
    if (!window.isSecureContext || !('serviceWorker' in navigator)) {
      throw new Error('This browser needs HTTPS and service workers to run Blender.');
    }
    status.textContent = 'Preparing secure browser memory…';
    const registration = await navigator.serviceWorker.register('./coi-serviceworker.js', { scope: './', updateViaCache: 'none' });
    const updating = registration.installing || registration.waiting;
    if (updating && updating.state !== 'activated') {
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Browser memory update timed out. Refresh to retry.')), 15000);
        const changed = () => {
          if (updating.state === 'activated' || updating.state === 'redundant') {
            clearTimeout(timeout);
            updating.removeEventListener('statechange', changed);
            if (updating.state === 'activated') resolve();
            else reject(new Error('Browser memory update failed. Refresh to retry.'));
          }
        };
        updating.addEventListener('statechange', changed);
        changed();
      });
    }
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
    if (sessionStorage.getItem(retryKey) === location.href) {
      throw new Error('Your browser blocked isolated memory. Use an updated desktop browser with WebGPU.');
    }
    sessionStorage.setItem(retryKey, location.href);
    location.reload();
  } else {
    sessionStorage.removeItem(retryKey);
    reportState('isolated');
    if (!navigator.gpu) throw new Error('WebGPU is unavailable. Use an updated browser with hardware acceleration.');
    // Match Blender's native Scripting workspace: viewport, console, text
    // editor and properties. This changes the startup layout, not the scene.
    window.__BARGS = ['--python-expr', "import bpy; bpy.context.window.workspace = bpy.data.workspaces['Scripting']"];
    await import('./assets/index-H44TIe2s.js');
    // Use the port's download save path on every browser. This keeps Save
    // usable without granting a web page persistent access to a local folder.
    // The upstream click handler creates Module before this listener runs.
    document.getElementById('start-btn').addEventListener('click', () => {
      const module = window.Module;
      if (!module) return;
      const initialize = module.onRuntimeInitialized;
      module.onRuntimeInitialized = () => {
        initialize?.();
        module.ccall('blender_web_set_has_fsaccess', null, ['number'], [0]);
        document.getElementById('open-blend').disabled = false;
        reportState('ready');
      };
    }, { once: true });
    const fileInput = document.getElementById('blend-upload');
    const fileStatus = document.getElementById('file-status');
    const download = document.getElementById('download-blend');
    let downloadUrl;
    // Keep a real link after the native save hook. Embedded browsers may
    // suppress its automatic click; a later user click can still get the file.
    window.__blenderSaveDownload = path => {
      try {
        const module = window.Module;
        const bytes = module.FS.readFile(path);
        const nextUrl = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
        if (downloadUrl) URL.revokeObjectURL(downloadUrl);
        downloadUrl = nextUrl;
        download.href = downloadUrl;
        download.download = path.split('/').pop() || 'untitled.blend';
        download.hidden = false;
        fileStatus.textContent = 'Project ready to download.';
        download.click();
        module.FS.unlink(path);
      } catch (error) {
        fileStatus.textContent = `Download preparation failed: ${error.message}`;
      }
    };
    document.getElementById('open-blend').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files[0];
      if (!file) return;
      try {
        if (!file.name.toLowerCase().endsWith('.blend')) throw new Error('Choose a .blend project.');
        const bytes = new Uint8Array(await file.arrayBuffer());
        const module = window.Module;
        const directory = `/opfs/home/import-${Date.now()}`;
        const name = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        module.FS.mkdir(directory);
        module.FS.writeFile(`${directory}/${name}`, bytes);
        module.ccall('blender_web_file_open_at', null, ['string'], [`${directory}/`]);
        fileStatus.textContent = 'Choose the project in Blender’s file browser.';
        document.getElementById('canvas').addEventListener('pointerdown', () => {
          fileStatus.textContent = '';
        }, { once: true });
      } catch (error) {
        fileStatus.textContent = `Open failed: ${error.message}`;
      } finally {
        fileInput.value = '';
      }
    });
  }
} catch (error) {
  reportState('error');
  status.textContent = error.message;
  document.getElementById('progress-phase').textContent = 'Unable to start';
  console.error(error);
}
