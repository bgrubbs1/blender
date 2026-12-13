// Usage: installBrowserBridge(window, document), then .start(Module) at runtime startup.
import { installGpuCapture } from './gpu-capture.mjs?v=f8e3df8f73aca643';
const ORIGIN = /^https:\/\/[a-z0-9]+\.assets\.github\.dev$/;
const OPERATIONS = new Set(['inspect', 'screenshot', 'python', 'projects', 'save', 'open']);
const QUEUE = '/tmp/copilot-browser';

export function installBrowserBridge(win, doc) {
  const gpuCapture = installGpuCapture(win, doc.getElementById('canvas'));
  const button = doc.getElementById('connect-copilot');
  const exportButton = doc.getElementById('export-png');
  const status = doc.getElementById('file-status');
  let module, peer, readyTimer, ready = false, connected = false, halted = false, queued = 0;
  let serial = Promise.resolve();
  const previews = new Map();
  const send = data => peer && win.parent.postMessage({ ...data, channel: peer.channel }, peer.origin);
  const connection = () => send({ type: 'blender-bridge-connection', connected: connected && ready });
  button.onclick = () => {
    if (!ready || !peer || halted) return;
    connected = !connected;
    button.textContent = connected ? 'Disconnect Copilot' : 'Connect Copilot';
    status.textContent = connected ? 'Copilot can read this scene, receive its image, and run approved tools.' : 'Copilot disconnected.';
    connection();
  };

  function rpc(id, operation, input) {
    return new Promise((resolve, reject) => {
      let timer;
      const deadline = Date.now() + 45000;
      try {
        module.FS.writeFile(`${QUEUE}/request.tmp`, JSON.stringify({ id, operation, input }));
        module.FS.rename(`${QUEUE}/request.tmp`, `${QUEUE}/request.json`);
      } catch (error) { reject(error); return; }
      timer = setInterval(() => {
        try {
          const response = JSON.parse(module.FS.readFile(`${QUEUE}/response.json`, { encoding: 'utf8' }));
          if (response.id === id) {
            clearInterval(timer);
            module.FS.unlink(`${QUEUE}/response.json`);
            if (response.ok) resolve(response.result);
            else reject(new Error(response.error));
            return;
          }
        } catch (error) {
          if (error?.errno !== 44 && error?.code !== 'ENOENT') {
            clearInterval(timer); reject(error); return;
          }
        }
        if (Date.now() >= deadline) {
          clearInterval(timer);
          halted = true; connected = false; button.disabled = true;
          status.textContent = 'Blender request timed out. Reload before retrying; a running operation may still finish.';
          connection();
          reject(new Error(status.textContent));
        }
      }, 100);
    });
  }

  function screenshot(frame) {
    const source = doc.createElement('canvas');
    source.width = frame.width; source.height = frame.height;
    source.getContext('2d').putImageData(new win.ImageData(frame.data, frame.width, frame.height), 0, 0);
    const canvas = doc.createElement('canvas');
    const ratio = Math.min(1, 1280 / source.width, 900 / source.height);
    canvas.width = Math.max(1, Math.round(source.width * ratio));
    canvas.height = Math.max(1, Math.round(source.height * ratio));
    const context = canvas.getContext('2d');
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    const image = canvas.toDataURL('image/png');
    if (image.length > 2800000) throw new Error('Viewport image is too large. Reduce the Blender view size.');
    return image.slice(image.indexOf(',') + 1);
  }

  win.addEventListener('message', event => {
    const message = event.data;
    if (event.source !== win.parent || !ORIGIN.test(event.origin)) return;
    if (message?.type === 'blender-bridge-hello' && typeof message.channel === 'string' && /^[a-f0-9-]{36}$/.test(message.channel)) {
      if (peer && (peer.channel !== message.channel || peer.origin !== event.origin)) return;
      peer = { channel: message.channel, origin: event.origin };
      button.hidden = false;
      const setup = doc.getElementById('copilot-setup');
      if (setup) setup.hidden = true;
      button.disabled = !ready || halted;
      if (ready && !connected) status.textContent = 'Choose Connect Copilot to enable scene tools.';
      connection();
      return;
    }
    if (!peer || event.origin !== peer.origin || message?.channel !== peer.channel) return;
    if (message.type === 'blender-export-result') {
      const preview = previews.get(message.id);
      if (preview) {
        clearTimeout(preview.timer); previews.delete(message.id);
        if (message.ok) preview.resolve(true);
        else preview.reject(new Error(String(message.error || 'Editor preview failed.')));
      }
      return;
    }
    if (message.type !== 'blender-call') return;
    if (!/^[a-f0-9-]{36}$/.test(message.id || '')) return;
    const run = async () => {
      try {
        if (!connected || !ready || halted) throw new Error('Launch Blender and choose Connect Copilot in its bottom bar first.');
        if (!OPERATIONS.has(message.operation)) throw new Error('Unknown browser Blender operation.');
        if (JSON.stringify(message.input || {}).length > 20000) throw new Error('Tool input is too large.');
        const frame = message.operation === 'screenshot' ? gpuCapture.capture() : undefined;
        frame?.catch(() => {});
        let result;
        try { result = await rpc(message.id, message.operation, message.input || {}); }
        catch (error) { gpuCapture.cancel(error); throw error; }
        if (frame) result.image = screenshot(await frame);
        if (message.operation === 'save' || message.operation === 'open') {
          const bytes = module.FS.readFile(result.path);
          result.bytes = bytes.length;
          result.sha256 = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(n => n.toString(16).padStart(2, '0')).join('');
          status.textContent = `${message.operation === 'save' ? 'Saved' : 'Opened'} ${result.name} in browser project storage.`;
        }
        if (connected) send({ type: 'blender-response', id: message.id, ok: true, result });
      } catch (error) {
        send({ type: 'blender-response', id: message.id, ok: false, error: error.message });
      } finally { queued--; }
    };
    if (queued >= 8) {
      send({ type: 'blender-response', id: message.id, ok: false, error: 'Too many queued Blender requests.' });
      return;
    }
    queued++;
    serial = serial.then(run, run);
  });

  // A module with top-level await may finish after iframe.onload. Ask for
  // the pinned handshake once listening, and again when Python is ready.
  if (win.parent !== win) win.parent.postMessage({ type: 'blender-bridge-ready' }, '*');
  return { openPngPreview({ bytes, name }) {
    if (!peer) return Promise.resolve(false);
    if (bytes.length > 16 * 1024 * 1024) return Promise.reject(new Error('PNG exceeds the 16 MB editor preview limit. Use the standalone page to download.'));
    if (previews.size) return Promise.reject(new Error('Another PNG preview is still opening.'));
    const id = crypto.randomUUID();
    let binary = '';
    for (let offset = 0; offset < bytes.length; offset += 32768) binary += String.fromCharCode(...bytes.subarray(offset, offset + 32768));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { previews.delete(id); reject(new Error('The editor did not open the PNG preview. Update the Blender Browser Editor extension and retry.')); }, 10000);
      previews.set(id, { resolve, reject, timer });
      send({ type: 'blender-export-png', id, name, image: btoa(binary) });
    });
  }, exportPng() {
    if (!ready || halted) return Promise.reject(new Error('Wait for Blender to finish starting.'));
    if (queued >= 8) return Promise.reject(new Error('Blender is busy. Wait for its current operation.'));
    queued++;
    const job = serial.then(async () => {
      try {
        const result = await rpc(crypto.randomUUID(), 'export_png', {});
        const bytes = module.FS.readFile(result.path);
        if (bytes.length > 100 * 1024 * 1024) throw new Error('PNG exceeds the 100 MB browser download limit. Reduce image size.');
        module.FS.unlink(result.path);
        return { bytes, name: result.name };
      } finally { queued--; }
    });
    serial = job.catch(() => {});
    return job;
  }, stop() {
    halted = true; ready = false; connected = false;
    clearInterval(readyTimer);
    for (const preview of previews.values()) { clearTimeout(preview.timer); preview.reject(new Error('Blender stopped.')); }
    previews.clear();
    button.disabled = true; button.textContent = 'Connect Copilot';
    if (exportButton) exportButton.disabled = true;
    connection();
  }, start(runtime) {
    if (halted) return;
    module = runtime;
    const deadline = Date.now() + 30000;
    const timer = readyTimer = setInterval(() => {
      try {
        const marker = JSON.parse(module.FS.readFile(`${QUEUE}/ready.json`, { encoding: 'utf8' }));
        if (marker.ready) {
          clearInterval(timer); ready = true; button.disabled = !peer;
          if (exportButton) exportButton.disabled = false;
          connection();
          if (win.parent !== win) win.parent.postMessage({ type: 'blender-bridge-ready' }, '*');
        }
      } catch { /* Python creates the marker after startup. */ }
      if (!ready && Date.now() >= deadline) {
        clearInterval(timer); status.textContent = 'Copilot bridge did not start. Reload Blender to retry.';
      }
    }, 100);
  } };
}
