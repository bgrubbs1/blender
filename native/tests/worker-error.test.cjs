// Usage: node --test native/tests/worker-error.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
test('worker failures retain their source and cause in the startup monitor', () => {
  const script = fs.readFileSync(path.join(__dirname, '../blender.js'), 'utf8');
  const start = script.indexOf('worker.onerror = e => {');
  const end = script.indexOf('    assert(wasmMemory', start);
  const worker = {}, messages = [];
  vm.runInNewContext(script.slice(start, end), { worker, err: message => messages.push(message) });
  assert.throws(() => worker.onerror({ filename: 'blender.js', lineno: 42, message: 'memory import failed' }),
    /worker sent an error.*blender\.js:42: memory import failed/);
  assert.match(messages[0], /memory import failed/);
});
