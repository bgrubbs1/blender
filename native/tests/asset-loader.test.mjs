// Usage: node --test native/tests/asset-loader.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { ChunkStore, createAssetProvider, compileChunks } from '../asset-loader.mjs';

function fixture(parts, options = {}) {
  const disk = new Map(), requests = [];
  const chunks = parts.map((bytes, i) => {
    const zipped = gzipSync(bytes);
    const sha256 = createHash('sha256').update(zipped).digest('hex');
    return { path: `runtime/part-${i}-${sha256.slice(0, 16)}.gz`, size: bytes.length,
      compressedSize: zipped.length, sha256, zipped };
  });
  const cache = {
    async match(url) { return disk.get(url)?.clone(); },
    async put(url, response) { if (options.quota) throw Error('quota'); disk.set(url, response); },
    async delete(url) { return disk.delete(url); },
  };
  const fetcher = async url => {
    requests.push(url);
    const entry = chunks.find(c => url.endsWith(c.path));
    return new Response(options.corrupt ? new Uint8Array(entry.compressedSize) : entry.zipped);
  };
  const store = new ChunkStore({ baseURL: 'https://example.com/native/', cache, fetcher });
  return { store, disk, requests, chunks };
}

test('verified disk cache survives a fresh loader; corruption is fetched again', async () => {
  const f = fixture([Buffer.from('one')]);
  assert.equal(Buffer.from(await f.store.read(f.chunks[0])).toString(), 'one');
  const again = new ChunkStore({ baseURL: 'https://example.com/native/',
    cache: { match: async url => f.disk.get(url)?.clone() }, fetcher() { throw Error('network used'); } });
  assert.equal(Buffer.from(await again.read(f.chunks[0])).toString(), 'one');
  assert.equal(again.stats.hits, 1);
  f.disk.set('https://example.com/native/' + f.chunks[0].path, new Response('bad'));
  await f.store.read(f.chunks[0]);
  assert.equal(f.requests.length, 2);
});

test('quota failure keeps downloads usable; network corruption is rejected', async () => {
  const f = fixture([Buffer.from('ok')], { quota: true });
  assert.equal(Buffer.from(await f.store.read(f.chunks[0])).toString(), 'ok');
  assert.equal(f.store.stats.cacheWriteFailures, 1);
  const broken = fixture([Buffer.from('bad')], { corrupt: true });
  await assert.rejects(broken.store.read(broken.chunks[0]), /integrity/);
  await assert.rejects(f.store.read({ ...f.chunks[0], path: '../secret.gz' }), /chunk path/);
  await assert.rejects(f.store.read({ ...f.chunks[0], size: 1 }), /size/);
});

test('lazy assets preserve cross-chunk files, directory listing and bounded memory', async () => {
  const f = fixture([Buffer.from('abcd'), Buffer.from('efgh'), Buffer.from('ijkl')]);
  const manifest = { chunkSize: 4, chunks: f.chunks,
    files: { 'dir/file': [2, 8], 'empty': [0, 0] }, directories: ['', 'dir'] };
  const provider = createAssetProvider(manifest, f.store, { maxChunks: 2 });
  assert.equal(f.requests.length, 0);
  assert.deepEqual(provider.stat('dir/file'), { size: 8, isDir: false });
  assert.deepEqual(provider.readdir('/'), ['dir', 'empty']);
  assert.equal(Buffer.from(await provider.readFile('/dir/file')).toString(), 'cdefghij');
  assert.ok(provider.residentBytes <= 8);
  assert.equal((await provider.readFile('empty')).length, 0);
  await assert.rejects(provider.readFile('../dir/file'), /path/);
  await assert.rejects(provider.readFile('absent'), /no such file/);
});

test('streamed binary compiles across arbitrary boundaries and instantiates', async () => {
  // (module (func (export "answer") (result i32) i32.const 42))
  const wasm = Buffer.from('0061736d010000000105016000017f03020100070a0106616e7377657200000a06010400412a0b', 'hex');
  const f = fixture([wasm.subarray(0, 13), wasm.subarray(13, 26), wasm.subarray(26)]);
  const compiled = await compileChunks(f.chunks, f.store);
  const instance = await WebAssembly.instantiate(compiled);
  assert.equal(instance.exports.answer(), 42);
  assert.equal(f.requests.length, 3);
  assert.ok(f.store.stats.maxDecodedBytes <= 13);
});
