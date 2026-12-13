// Usage: node native/tests/gpu-capture.test.mjs
import assert from 'node:assert/strict';
import { installGpuCapture } from '../gpu-capture.mjs';

function fixture(format = 'bgra8unorm') {
  const texture = { width: 3, height: 2, pixels: new Uint8Array(24) };
  const submissions = [], buffers = [];
  let configuration, scopes = 0;
  const queue = { submit(commands) {
    submissions.push(commands);
    for (const command of commands) {
      if (command.render) texture.pixels.set(command.render);
      if (command.copy) {
        const { destination } = command.copy;
        for (let y = 0; y < texture.height; y++) destination.buffer.bytes.set(texture.pixels.subarray(y * 12, y * 12 + 12), y * destination.bytesPerRow);
      }
    }
  } };
  const device = { queue,
    createBuffer({ size }) { const buffer = { bytes: new Uint8Array(size), mapAsync: async () => {}, getMappedRange() { return this.bytes.buffer; }, unmap() {}, destroy() { this.destroyed = true; } }; buffers.push(buffer); return buffer; },
    pushErrorScope() { scopes++; }, popErrorScope() { scopes--; return Promise.resolve(null); },
    createCommandEncoder() { let copy; return { copyTextureToBuffer(source, destination) { copy = { source, destination }; }, finish: () => ({ copy }) }; },
  };
  const context = { configure: value => { configuration = value; }, getCurrentTexture: () => texture };
  const canvas = { getContext: () => context };
  const win = { GPUTextureUsage: { RENDER_ATTACHMENT: 16, COPY_SRC: 1 }, GPUBufferUsage: { COPY_DST: 8, MAP_READ: 1 }, GPUMapMode: { READ: 1 }, requestAnimationFrame() {} };
  const capture = installGpuCapture(win, canvas);
  const wrapped = canvas.getContext('webgpu'); wrapped.configure({ device, format, usage: 16 });
  return { capture, wrapped, texture, submissions, buffers, configuration: () => configuration, scopes: () => scopes, device };
}
const f = fixture();
assert.equal(f.configuration().usage, 17);
f.wrapped.getCurrentTexture(); f.device.queue.submit([{ render: new Uint8Array(24) }]);
assert.equal(f.buffers.length, 0, 'No GPU readback work before a request');
const promise = f.capture.capture();
f.wrapped.getCurrentTexture();
const first = Uint8Array.from({ length: 24 }, (_n, i) => i + 1);
const last = Uint8Array.from({ length: 24 }, (_n, i) => i + 31);
f.device.queue.submit([{ render: first }]); f.device.queue.submit([{ render: last }]);
const frame = await promise;
assert.equal(frame.width, 3); assert.equal(frame.height, 2);
assert.deepEqual([...frame.data.subarray(0, 4)], [33,32,31,34]);
assert.deepEqual([...frame.data.subarray(12, 16)], [45,44,43,46]);
assert.equal(f.buffers[0].bytes.length, 512, 'Rows are aligned to 256 bytes');
assert.equal(f.submissions.length, 5, 'Original submissions and copies are separate');
assert.equal(f.scopes(), 0); assert.equal(f.buffers[0].destroyed, true);
const blank = fixture(); const blankPromise = blank.capture.capture(); blank.wrapped.getCurrentTexture(); blank.device.queue.submit([{ render: new Uint8Array(24) }]);
await assert.rejects(blankPromise, /uniform/); assert.equal(blank.buffers[0].destroyed, true);
const unsupported = fixture('rgba16float'); const unsupportedPromise = unsupported.capture.capture(); unsupported.wrapped.getCurrentTexture(); unsupported.device.queue.submit([{ render: first }]);
await assert.rejects(unsupportedPromise, /Unsupported/); assert.equal(unsupported.submissions.length, 1);
const cancelled = fixture(); const cancelledPromise = cancelled.capture.capture(); cancelled.capture.cancel(new Error('cancel test'));
await assert.rejects(cancelledPromise, /cancel test/);
console.log('PASS: requested GPU copies, original submission preservation, last-pass pixels, padding, BGRA, cleanup, blank rejection and cancellation');
