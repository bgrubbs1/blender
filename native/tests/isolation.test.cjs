// Usage: node native/tests/isolation.test.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const handlers = new Map();
let requests = 0;
const fetchOptions = [];
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../coi-serviceworker.js'), 'utf8'), {
  self: {
    location: { origin: 'https://example.test' },
    registration: { scope: 'https://example.test/blender/native/' },
    addEventListener: (type, handler) => handlers.set(type, handler),
    skipWaiting() {},
    clients: { claim() {} },
  },
  URL, Headers, Response,
  fetch: async (_request, options) => {
    requests++;
    fetchOptions.push(options);
    return new Response('wasm fixture', { headers: { 'Content-Type': 'application/wasm', 'Content-Encoding': 'gzip', 'Content-Length': '12' } });
  },
});
async function request(url, mode = 'same-origin') {
  let response;
  handlers.get('fetch')({ request: { url, cache: 'default', mode }, respondWith: value => { response = value; } });
  return response;
}
(async () => {
  assert.equal(await request('https://other.test/blender/native/'), undefined);
  assert.equal(await request('https://example.test/blender/'), undefined);
  assert.equal(await request('https://example.test/blender/native-other/'), undefined);
  assert.equal(requests, 0);
  const response = await request('https://example.test/blender/native/blender.wasm.zst');
  assert.equal(response.headers.get('Document-Isolation-Policy'), 'isolate-and-require-corp');
  assert.equal(response.headers.get('Cross-Origin-Opener-Policy'), 'same-origin');
  assert.equal(response.headers.get('Cross-Origin-Embedder-Policy'), 'require-corp');
  assert.equal(response.headers.get('Cross-Origin-Resource-Policy'), 'same-origin');
  assert.equal(response.headers.get('Content-Type'), 'application/wasm');
  assert.equal(response.headers.has('Content-Encoding'), false);
  assert.equal(response.headers.has('Content-Length'), false);
  assert.equal(await response.text(), 'wasm fixture');
  assert.equal(fetchOptions[0], undefined);
  await request('https://example.test/blender/native/?editor=0.1.4', 'navigate');
  assert.equal(fetchOptions[1].cache, 'no-cache');
  console.log('PASS: strict isolation, response preservation, and scope boundaries');
})().catch(error => { console.error(error); process.exitCode = 1; });
