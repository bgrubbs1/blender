// Usage: node native/tests/startup.test.mjs
import assert from 'node:assert/strict';
import { checkRuntimeSupport, installStartupMonitor, withMemoryDeadline } from '../startup.mjs';

let memoryTimeout, memoryCleared = false;
const memoryClock = { setTimeout(fn, ms) { assert.equal(ms, 15000); memoryTimeout = fn; return 7; }, clearTimeout(id) { assert.equal(id, 7); memoryCleared = true; } };
assert.equal(await withMemoryDeadline(memoryClock, Promise.resolve('isolated')), 'isolated');
assert.equal(memoryCleared, true);
const stalled = withMemoryDeadline(memoryClock, new Promise(() => {}));
memoryTimeout(); await assert.rejects(stalled, /memory setup timed out/);

const capable = { WebAssembly: { Suspending() {}, promising() {} }, SharedArrayBuffer, navigator: { gpu: { async requestAdapter() { return {}; } } } };
await checkRuntimeSupport(capable);
await assert.rejects(checkRuntimeSupport({ ...capable, WebAssembly: {} }), /Safari\/iOS 27/);
await assert.rejects(checkRuntimeSupport({ ...capable, SharedArrayBuffer: undefined }), /Shared browser memory/);
await assert.rejects(checkRuntimeSupport({ ...capable, navigator: {} }), /No WebGPU graphics device/);
await assert.rejects(checkRuntimeSupport({ ...capable, navigator: { gpu: { async requestAdapter() { return null; } } } }), /No WebGPU graphics device/);

function fixture() {
  const elements = new Map(), events = new Map(), timers = new Map();
  let ready = 0, errors = 0, reloads = 0;
  const doc = { getElementById(id) {
    if (!elements.has(id)) elements.set(id, { disabled: true, textContent: '', dataset: {}, classList: { remove() {} } });
    return elements.get(id);
  } };
  const win = {
    setTimeout(fn, ms) { assert.equal(ms, 180000); timers.set(1, fn); return 1; },
    clearTimeout(id) { timers.delete(id); },
    addEventListener(name, fn) { events.set(name, fn); },
    location: { reload() { reloads++; } },
  };
  const monitor = installStartupMonitor(win, doc, { onReady() { ready++; }, onError() { errors++; } });
  return { monitor, doc, events, timers, get counts() { return { ready, errors, reloads }; } };
}

const normal = fixture(), module = { onRuntimeInitialized() {}, print() {}, printErr() {} };
normal.monitor.attach(module);
module.onRuntimeInitialized();
assert.equal(normal.counts.ready, 0, 'runtime initialization alone is not a rendered Blender window');
assert.equal(normal.doc.getElementById('open-blend').disabled, true);
module.printErr('WINK_FIRST_FRAME 390x844');
module.printErr('WINK_FIRST_FRAME 390x844');
assert.equal(normal.counts.ready, 1);
assert.equal(normal.doc.getElementById('open-blend').disabled, false);
assert.equal(normal.timers.size, 0);
module.print('Blender quit');
assert.equal(normal.counts.errors, 1);
assert.equal(normal.doc.getElementById('open-blend').disabled, true);
assert.equal(normal.doc.getElementById('connect-copilot').disabled, true);

for (const output of [
  '[err] program exited (with status: -1), but keepRuntimeAlive() is set (counter=0)',
  ':1:11: Error: GLSL 4.30 is not supported. Supported versions are: 3.20 ES',
  'Blender quit',
]) {
  const failed = fixture(), runtime = {};
  failed.monitor.attach(runtime);
  runtime.onRuntimeInitialized();
  runtime.printErr(output);
  runtime.printErr('WINK_FIRST_FRAME 390x844');
  assert.equal(failed.counts.ready, 0);
  assert.equal(failed.counts.errors, 1);
  const button = failed.doc.getElementById('start-btn');
  assert.equal(button.disabled, false);
  assert.equal(button.textContent, 'Reload Blender');
  assert.equal(failed.doc.getElementById('stage-card').dataset.phase, 'ready');
  assert.match(failed.doc.getElementById('splash-status').textContent, /shader|exited/);
  assert.equal(failed.doc.getElementById('startup-error').hidden, false);
  assert.match(failed.doc.getElementById('startup-error').textContent, /shader|exited/);
  button.onclick(); assert.equal(failed.counts.reloads, 1);
}

for (const kind of ['abort', 'exit', 'error', 'rejection', 'timeout']) {
  const f = fixture(), runtime = {};
  f.monitor.attach(runtime);
  if (kind === 'abort') runtime.onAbort('out of memory');
  if (kind === 'exit') runtime.onExit(-1);
  if (kind === 'error') f.events.get('error')({ message: 'script load failed' });
  if (kind === 'rejection') f.events.get('unhandledrejection')({ reason: Error('compile failed') });
  if (kind === 'timeout') f.timers.get(1)();
  assert.equal(f.counts.errors, 1, kind);
  assert.equal(f.doc.getElementById('start-btn').textContent, 'Reload Blender');
  assert.equal(f.doc.getElementById('saved-projects').disabled, true);
}
console.log('PASS: required browser features, first-frame readiness, observed Safari failure logs, abort/exit/script/timeout recovery and disabled controls');
