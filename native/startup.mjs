// Usage: installStartupMonitor(window, document, { onReady, onError }).attach(Module).
export function withMemoryDeadline(win, promise) {
  return new Promise((resolve, reject) => {
    const timer = win.setTimeout(() => reject(new Error('Browser memory setup timed out. Reload Blender to retry.')), 15000);
    Promise.resolve(promise).then(value => { win.clearTimeout(timer); resolve(value); }, error => { win.clearTimeout(timer); reject(error); });
  });
}

export async function checkRuntimeSupport(win) {
  if (typeof win.WebAssembly?.Suspending !== 'function' || typeof win.WebAssembly?.promising !== 'function') {
    throw new Error('This Blender build requires WebAssembly Promise Integration. Update to Safari/iOS 27 or a current desktop Chrome or Edge browser.');
  }
  if (typeof win.SharedArrayBuffer !== 'function') {
    throw new Error('Shared browser memory is unavailable. Open this page in a browser that supports isolated WebAssembly threads.');
  }
  if (!win.navigator?.gpu || !await win.navigator.gpu.requestAdapter()) {
    throw new Error('No WebGPU graphics device is available in this browser. This Blender build cannot run here. Open it on a device and browser with hardware WebGPU support.');
  }
}

export function installStartupMonitor(win, doc, { onReady, onError } = {}) {
  let initialized = false, rendered = false, failed = false, ready = false, timer;
  const get = id => doc.getElementById(id);
  const controls = ['open-blend', 'saved-projects', 'connect-copilot'];
  function fail(reason) {
    if (failed) return;
    failed = true;
    win.clearTimeout(timer);
    onError?.();
    for (const id of controls) get(id).disabled = true;
    get('splash').classList.remove('done');
    get('canvas').classList.remove('ready');
    get('stage-card').dataset.phase = 'ready';
    get('splash-shell').dataset.phase = 'ready';
    get('progress-phase').textContent = 'Unable to start';
    get('splash-status').textContent = String(reason?.message || reason);
    get('startup-error').textContent = String(reason?.message || reason);
    get('startup-error').hidden = false;
    get('file-status').textContent = 'Blender stopped. Saved browser projects have not been cleared.';
    const button = get('start-btn');
    button.textContent = 'Reload Blender';
    button.disabled = false;
    button.onclick = () => win.location.reload();
  }
  function complete() {
    if (!failed && !ready && initialized && rendered) {
      ready = true;
      win.clearTimeout(timer);
      get('open-blend').disabled = false;
      get('saved-projects').disabled = false;
      onReady?.();
    }
  }
  function line(value) {
    const text = String(value);
    if (/GLSL [0-9.]+ is not supported/.test(text)) {
      fail('The graphics driver rejected Blender’s required shaders. Reload the updated page; if it still fails, include the startup log when reporting the problem.');
    } else if (/program exited \(with status:|^Blender quit\s*$/.test(text)) {
      fail('Blender exited before it could continue. Review the startup log, then reload to try again.');
    } else if (/WINK_FIRST_FRAME|WGPU_FIRST_CONTENT/.test(text)) {
      rendered = true;
      complete();
    }
  }
  return {
    fail,
    attach(module) {
      timer = win.setTimeout(() => fail('Blender did not draw its interface within three minutes. Review the startup log and reload to retry.'), 180000);
      for (const name of ['print', 'printErr']) {
        const original = module[name];
        module[name] = value => { original?.(value); line(value); };
      }
      const initialize = module.onRuntimeInitialized;
      module.onRuntimeInitialized = () => {
        try { initialize?.(); initialized = true; complete(); }
        catch (error) { fail(error); throw error; }
      };
      const abort = module.onAbort;
      module.onAbort = reason => { abort?.(reason); fail(`Blender could not start: ${reason}`); };
      const exit = module.onExit;
      module.onExit = code => { exit?.(code); fail(`Blender exited with status ${code}. Review the startup log and reload to retry.`); };
      win.addEventListener('error', event => {
        if (!ready && !failed) fail(event.message || 'A Blender startup script failed to load. Reload to retry.');
      });
      win.addEventListener('unhandledrejection', event => { if (!ready && !failed) fail(event.reason || 'Blender startup failed.'); });
    },
  };
}
