// Usage: await loadRuntime({ progress: console.log }) from the native page.
const MAX_CHUNK = 4 * 1024 * 1024;
const hex = bytes => [...new Uint8Array(bytes)].map(n => n.toString(16).padStart(2, '0')).join('');

async function readSized(response, size) {
  if (!response.ok || !response.body) throw Error(`Runtime chunk HTTP ${response.status}`);
  const bytes = new Uint8Array(size), reader = response.body.getReader();
  let offset = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.length > size) throw Error('Runtime chunk size mismatch');
      bytes.set(value, offset);
      offset += value.length;
    }
    if (offset !== size) throw Error('Runtime chunk size mismatch');
    return bytes;
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export class ChunkStore {
  constructor({ baseURL, cache, fetcher = (...args) => fetch(...args), progress = () => {} }) {
    this.baseURL = new URL(baseURL);
    this.cache = cache;
    this.fetcher = fetcher;
    this.progress = progress;
    this.stats = { hits: 0, downloads: 0, downloadedBytes: 0, maxDecodedBytes: 0, cacheWriteFailures: 0 };
  }
  async read(entry) {
    if (!/^runtime\/[a-z0-9-]+\.gz$/.test(entry.path)) throw Error('Invalid runtime chunk path');
    if (!Number.isInteger(entry.size) || entry.size < 1 || entry.size > MAX_CHUNK ||
        !Number.isInteger(entry.compressedSize) || entry.compressedSize < 1 || entry.compressedSize > MAX_CHUNK + 65536 ||
        !/^[a-f0-9]{64}$/.test(entry.sha256)) throw Error('Invalid runtime chunk size or hash');
    const url = new URL(entry.path, this.baseURL).href;
    const checked = async response => {
      const bytes = await readSized(response, entry.compressedSize);
      if (hex(await crypto.subtle.digest('SHA-256', bytes)) !== entry.sha256) throw Error('Runtime chunk integrity mismatch');
      return bytes;
    };
    let bytes;
    try {
      const cached = await this.cache?.match(url);
      if (cached) { bytes = await checked(cached); this.stats.hits++; }
    } catch {
      await this.cache?.delete?.(url).catch(() => {});
    }
    if (!bytes) {
      try { bytes = await checked(await this.fetcher(url)); }
      catch (error) { throw Error(`Runtime chunk integrity/download failed: ${error.message}`); }
      this.stats.downloads++;
      this.stats.downloadedBytes += bytes.length;
      // Each disk write is bounded to one compressed chunk. No unbounded tee.
      try { await this.cache?.put(url, new Response(bytes)); }
      catch { this.stats.cacheWriteFailures++; }
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const decoded = await readSized(new Response(stream), entry.size);
    this.stats.maxDecodedBytes = Math.max(this.stats.maxDecodedBytes, decoded.length);
    this.progress(this.stats);
    return decoded;
  }
}

function normalize(path) {
  const parts = path.split('/').filter(Boolean);
  if (parts.some(p => p === '..' || p === '.' || p.includes('\\'))) throw Error('Invalid asset path');
  return parts.join('/');
}

export function createAssetProvider(manifest, store, { maxChunks = 2 } = {}) {
  const files = new Map(Object.entries(manifest.files)), directories = new Map();
  for (const path of manifest.directories) directories.set(path, new Set());
  for (const path of [...directories.keys(), ...files.keys()]) {
    if (!path) continue;
    const slash = path.lastIndexOf('/');
    directories.get(slash < 0 ? '' : path.slice(0, slash)).add(path.slice(slash + 1));
  }
  const resident = new Map();
  // Serialize asset reads: concurrent Python imports cannot inflate the LRU bound.
  let tail = Promise.resolve();
  const provider = {
    get residentBytes() { return [...resident.values()].reduce((n, b) => n + b.length, 0); },
    stat(path) {
      path = normalize(path);
      const file = files.get(path);
      return file ? { size: file[1], isDir: false } : directories.has(path) ? { size: 0, isDir: true } : null;
    },
    readdir(path) {
      const entries = directories.get(normalize(path));
      if (!entries) throw Error(`asset-fs: no such directory ${path}`);
      return [...entries].sort();
    },
    readFile(path) {
      const read = async () => {
        const file = files.get(normalize(path));
        if (!file) throw Error(`asset-fs: no such file ${path}`);
        const [start, size] = file, output = new Uint8Array(size);
        let copied = 0;
        while (copied < size) {
          const position = start + copied, index = Math.floor(position / manifest.chunkSize);
          let chunk = resident.get(index);
          if (chunk) resident.delete(index);
          else {
            while (resident.size >= maxChunks) resident.delete(resident.keys().next().value);
            chunk = await store.read(manifest.chunks[index]);
          }
          resident.set(index, chunk);
          const offset = position % manifest.chunkSize, count = Math.min(size - copied, chunk.length - offset);
          if (count <= 0) throw Error('Invalid asset range');
          output.set(chunk.subarray(offset, offset + count), copied);
          copied += count;
        }
        return output;
      };
      const result = tail.then(read);
      tail = result.catch(() => {});
      return result;
    },
  };
  return provider;
}

export async function compileChunks(chunks, store) {
  let index = 0;
  const stream = new ReadableStream({
    async pull(controller) {
      if (index === chunks.length) return controller.close();
      try { controller.enqueue(await store.read(chunks[index++])); }
      catch (error) { controller.error(error); }
    },
  }, { highWaterMark: 0 });
  return WebAssembly.compileStreaming(new Response(stream, { headers: { 'Content-Type': 'application/wasm' } }));
}

export async function loadRuntime({ progress = () => {} } = {}) {
  const baseURL = new URL('./', import.meta.url);
  const response = await fetch(new URL('runtime-manifest.json', baseURL), { cache: 'no-cache' });
  if (!response.ok) throw Error('Could not load the GitHub runtime manifest');
  const manifest = await response.json();
  if (manifest.schema !== 1) throw Error('Unsupported runtime manifest');
  let cache;
  try { cache = await caches.open('blender-runtime-v1'); }
  catch { console.warn('Runtime disk cache unavailable; using bounded downloads.'); }
  const store = new ChunkStore({ baseURL, cache, progress });
  const compiled = await compileChunks(manifest.wasm.chunks, store);
  const provider = createAssetProvider(manifest.assets, store);
  const seed = await store.read(manifest.shaderSeed);
  console.log(`GitHub runtime: streamed ${Math.round(manifest.wasm.size / 1048576)} MiB WASM; assets load on demand; 8 MiB asset cache; ${store.stats.hits} disk hits, ${store.stats.downloads} downloads.`);
  return { compiled, provider, seed, store, manifest };
}
