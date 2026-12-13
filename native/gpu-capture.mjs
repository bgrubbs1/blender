// Usage: installGpuCapture(window, canvas).capture() before requesting a Blender redraw.
export function installGpuCapture(win, canvas) {
  let pending;
  const contexts = new WeakSet();
  const queues = new WeakSet();
  const unavailable = () => Promise.reject(new Error('The Blender GPU capture surface is unavailable.'));
  if (!canvas || typeof canvas.getContext !== 'function') return { capture: unavailable, cancel() {} };
  const getContext = canvas.getContext.bind(canvas);

  async function finish(job) {
    if (job.closed) return;
    job.closed = true;
    if (pending === job) pending = undefined;
    clearTimeout(job.deadline); clearTimeout(job.finishTimer);
    try {
      const errors = await Promise.all(job.validations);
      if (!job.buffer || !errors.some(error => !error)) throw new Error('No readable Blender GPU frame was submitted. Keep Blender visible and retry.');
      let readbackTimeout;
      try {
        await Promise.race([
          job.buffer.mapAsync(win.GPUMapMode.READ),
          new Promise((_resolve, reject) => { readbackTimeout = setTimeout(() => reject(new Error('Blender GPU readback timed out.')), 5000); }),
        ]);
      } finally { clearTimeout(readbackTimeout); }
      const mapped = new Uint8Array(job.buffer.getMappedRange());
      const rgba = new Uint8ClampedArray(job.width * job.height * 4);
      for (let y = 0; y < job.height; y++) {
        rgba.set(mapped.subarray(y * job.bytesPerRow, y * job.bytesPerRow + job.width * 4), y * job.width * 4);
      }
      if (job.format.startsWith('bgra')) {
        for (let i = 0; i < rgba.length; i += 4) [rgba[i], rgba[i + 2]] = [rgba[i + 2], rgba[i]];
      }
      const colors = new Set();
      const step = Math.max(4, Math.floor(rgba.length / 4096 / 4) * 4);
      for (let i = 0; i < rgba.length; i += step) colors.add(`${rgba[i]},${rgba[i + 1]},${rgba[i + 2]}`);
      if (colors.size < 3) throw new Error('The captured GPU frame is uniform; a visible Blender image could not be verified.');
      job.resolve({ data: rgba, width: job.width, height: job.height });
    } catch (error) { job.reject(error); }
    finally { try { job.buffer?.unmap(); } catch {} job.buffer?.destroy(); }
  }

  function hookQueue(device, state) {
    if (queues.has(device.queue)) return;
    queues.add(device.queue);
    const submit = device.queue.submit.bind(device.queue);
    device.queue.submit = commands => {
      // Submit Blender's own work first. A failed diagnostic copy must never
      // invalidate the application's command submission.
      submit(commands);
      const job = pending;
      const texture = state.texture;
      if (!job || job.closed || !texture) return;
      if (!/^(rgba|bgra)8unorm(-srgb)?$/.test(state.format)) {
        job.reject(new Error(`Unsupported Blender capture format: ${state.format}`));
        clearTimeout(job.deadline); pending = undefined; job.closed = true; return;
      }
      try {
        const width = texture.width, height = texture.height;
        if (!width || !height || width * height > 16777216) throw new Error('Blender canvas is too large for a viewport image.');
        if (!job.buffer) {
          job.width = width; job.height = height; job.format = state.format;
          job.bytesPerRow = Math.ceil(width * 4 / 256) * 256;
          job.buffer = device.createBuffer({ size: job.bytesPerRow * height, usage: win.GPUBufferUsage.COPY_DST | win.GPUBufferUsage.MAP_READ });
        }
        if (width !== job.width || height !== job.height) return;
        device.pushErrorScope('validation');
        try {
          const encoder = device.createCommandEncoder();
          encoder.copyTextureToBuffer({ texture }, { buffer: job.buffer, bytesPerRow: job.bytesPerRow }, [width, height, 1]);
          submit([encoder.finish()]);
        } finally { job.validations.push(device.popErrorScope()); }
        // Several submissions can build one frame. Keep its last completed
        // copy, rather than reading the first clear or intermediate pass.
        if (!job.finishTimer) job.finishTimer = setTimeout(() => finish(job), 200);
      } catch (error) {
        if (!job.closed) {
          job.closed = true; pending = undefined;
          clearTimeout(job.deadline); clearTimeout(job.finishTimer);
          job.buffer?.destroy(); job.reject(error);
        }
      }
    };
  }

  canvas.getContext = (type, ...args) => {
    const context = getContext(type, ...args);
    if (type !== 'webgpu' || !context || contexts.has(context)) return context;
    contexts.add(context);
    const state = {};
    const configure = context.configure.bind(context);
    const current = context.getCurrentTexture.bind(context);
    context.configure = configuration => {
      state.format = configuration.format;
      configure({ ...configuration, usage: (configuration.usage || win.GPUTextureUsage.RENDER_ATTACHMENT) | win.GPUTextureUsage.COPY_SRC });
      hookQueue(configuration.device, state);
    };
    context.getCurrentTexture = () => {
      const texture = current(); state.texture = texture;
      win.requestAnimationFrame(() => { if (state.texture === texture) state.texture = undefined; });
      return texture;
    };
    return context;
  };

  return {
    capture() {
      if (pending) return Promise.reject(new Error('A Blender viewport image is already pending.'));
      return new Promise((resolve, reject) => {
        const job = { resolve, reject, validations: [], closed: false };
        job.deadline = setTimeout(() => {
          if (pending === job) pending = undefined;
          job.closed = true; clearTimeout(job.finishTimer); job.buffer?.destroy();
          reject(new Error('No Blender GPU frame arrived. Keep the Blender tab visible and retry.'));
        }, 10000);
        pending = job;
      });
    },
    cancel(error) {
      if (!pending) return;
      const job = pending; pending = undefined; job.closed = true;
      clearTimeout(job.deadline); clearTimeout(job.finishTimer); job.buffer?.destroy(); job.reject(error);
    },
  };
}
