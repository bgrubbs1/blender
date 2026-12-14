import { installBrowserBridge } from './copilot-bridge.mjs?v=ea2ebc997224002f';
import { checkRuntimeSupport, installStartupMonitor, withMemoryDeadline } from './startup.mjs?v=40c995d1a747a7b3';
import { installShaderCompat } from './shader-compat.mjs?v=ae87c10314cb0b0d';
// Usage: serve this directory over HTTPS, or http://localhost for development.
// The worker provides the strict isolation required by WASM threads on Pages.
const status = document.getElementById('splash-status');
installShaderCompat(window);
// Reserve the toolbar's real wrapped height, including mobile safe-area space.
new ResizeObserver(entries => {
  document.body.style.setProperty('--toolbar-height', `${Math.ceil(entries[0].target.getBoundingClientRect().height)}px`);
  window.dispatchEvent(new Event('resize'));
}).observe(document.querySelector('.credit-badge'));
const bridge = installBrowserBridge(window, document);
const retryKey = 'blender-native-isolation-reload-v2';
// Only fixed readiness states cross the frame boundary; never project data.
const reportState = state => {
  if (window.parent !== window) window.parent.postMessage({ type: 'blender-browser-status', state }, '*');
};
const startup = installStartupMonitor(window, document, {
  onReady() { bridge.start(window.Module); reportState('ready'); },
  onError() { bridge.stop(); reportState('error'); },
});
try {
  if (!window.crossOriginIsolated) {
    if (!window.isSecureContext || !('serviceWorker' in navigator)) {
      throw new Error('This browser needs HTTPS and service workers to run Blender.');
    }
    status.textContent = 'Preparing secure browser memory…';
    const registration = await withMemoryDeadline(window, navigator.serviceWorker.register('./coi-serviceworker.js', { scope: './', updateViaCache: 'none' }));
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
    await withMemoryDeadline(window, navigator.serviceWorker.ready);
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
      throw new Error(window.parent !== window
        ? 'This editor does not isolate its nested frames in this browser. Safari can run Blender in its own tab: choose Open standalone below. Copilot tools require the combined editor in a current Chromium browser.'
        : 'Your browser blocked isolated memory. Use an updated desktop browser with WebGPU.');
    }
    sessionStorage.setItem(retryKey, location.href);
    location.reload();
  } else {
    sessionStorage.removeItem(retryKey);
    reportState('isolated');
    await checkRuntimeSupport(window);
    const pythonResponse = await fetch('./copilot_bridge.py?v=a20cf009dec0ce2a', { cache: 'no-cache' });
    if (!pythonResponse.ok) throw new Error('Could not load the browser Copilot bridge. Refresh to retry.');
    const pythonBridge = new Uint8Array(await pythonResponse.arrayBuffer());
    window.__BARGS = ['--disable-autoexec', '--python', '/copilot_bridge.py'];
    // Wink reports GL 3.2 on Safari despite supporting the shader operations
    // used by this build. Select Blender's 4.3 parser profile; actual WebGPU
    // feature/limit queries and validation remain enabled in the driver.
    window.__CAPENV = { MESA_GL_VERSION_OVERRIDE: '4.3', MESA_GLSL_VERSION_OVERRIDE: '430' };
    await import('./assets/index-H44TIe2s.js?v=f13cf9c14086443c');
    // Use the port's download save path on every browser. This keeps Save
    // usable without granting a web page persistent access to a local folder.
    // The upstream click handler creates Module before this listener runs.
    document.getElementById('start-btn').addEventListener('click', () => {
      const module = window.Module;
      if (!module) return;
      const initialize = module.onRuntimeInitialized;
      module.onRuntimeInitialized = () => {
        module.FS.writeFile('/copilot_bridge.py', pythonBridge);
        initialize?.();
        module.ccall('blender_web_set_has_fsaccess', null, ['number'], [0]);
      };
      startup.attach(module);
    }, { once: true });
    const fileInput = document.getElementById('blend-upload');
    const fileStatus = document.getElementById('file-status');
    const download = document.getElementById('download-blend');
    let downloadUrl;
    let pngUrl;
    const exportButton = document.getElementById('export-png');
    exportButton.addEventListener('click', async () => {
      exportButton.disabled = true;
      fileStatus.textContent = 'Preparing PNG…';
      try {
        const result = await bridge.exportPng();
        const nextUrl = URL.createObjectURL(new Blob([result.bytes], { type: 'image/png' }));
        if (pngUrl) URL.revokeObjectURL(pngUrl);
        pngUrl = nextUrl;
        const link = document.getElementById('download-png');
        link.href = pngUrl;
        link.download = result.name;
        link.hidden = false;
        if (await bridge.openPngPreview(result)) {
          fileStatus.textContent = 'PNG opened in the editor Images Preview. Choose its Download button to save on your device.';
        } else {
          fileStatus.textContent = 'PNG ready. Use Download PNG if the automatic download was blocked.';
          link.click();
        }
      } catch (error) {
        fileStatus.textContent = `PNG export failed: ${error.message}`;
      } finally {
        exportButton.disabled = !document.getElementById('canvas').classList.contains('ready');
      }
    });
    // Keep a real link after the native save hook. Embedded browsers may
    // suppress its automatic click; a later user click can still get the file.
    window.__blenderSaveDownload = path => {
      try {
        const module = window.Module;
        const bytes = module.FS.readFile(path);
        module.FS.mkdirTree('/opfs/home/projects');
        const stem = (path.split('/').pop() || 'project').replace(/\.blend$/i, '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40) || 'project';
        const archive = `${stem}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}.blend`;
        module.FS.writeFile(`/opfs/home/projects/${archive}`, bytes);
        const nextUrl = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
        if (downloadUrl) URL.revokeObjectURL(downloadUrl);
        downloadUrl = nextUrl;
        download.href = downloadUrl;
        download.download = path.split('/').pop() || 'untitled.blend';
        download.hidden = false;
        fileStatus.textContent = 'Saved in browser storage; download a backup.';
        download.click();
        if (path.startsWith('/tmp/websave/')) module.FS.unlink(path);
      } catch (error) {
        fileStatus.textContent = `Download preparation failed: ${error.message}`;
      }
    };
    document.getElementById('open-blend').addEventListener('click', () => fileInput.click());
    document.getElementById('saved-projects').addEventListener('click', () => {
      window.Module.ccall('blender_web_file_open_at', null, ['string'], ['/opfs/home/projects/']);
    });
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
  startup.fail(error);
  console.error(error);
}
