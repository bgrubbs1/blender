// Usage: node --test native/tests/keyboard.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('Blender console input keeps Firefox quick-find shortcuts out of the browser', () => {
  const source = fs.readFileSync(path.join(__dirname, '../assets/index-H44TIe2s.js'), 'utf8');
  const start = source.indexOf('const UA=A=>');
  const end = source.indexOf('const K=', start);
  assert.ok(start >= 0 && end > start);
  let handle;
  const window = { Module: {}, addEventListener(name, callback) { assert.equal(name, 'keydown'); handle = callback; } };
  const document = { activeElement: { tagName: 'CANVAS' } };
  vm.runInNewContext(source.slice(start, end), { window, document });
  function key(value, options = {}) {
    let prevented = false;
    handle({ key: value, ...options, preventDefault() { prevented = true; } });
    return prevented;
  }
  assert.equal(key("'"), true, 'Firefox quick-find links must not steal Python string input');
  assert.equal(key('/'), true, 'Firefox quick-find must not steal slash input');
  assert.equal(key('a'), false);
  assert.equal(key('s', { ctrlKey: true }), true);
  for (const tagName of ['INPUT', 'TEXTAREA', 'SELECT']) {
    document.activeElement = { tagName };
    assert.equal(key("'"), false, tagName);
  }
  document.activeElement = { tagName: 'DIV', isContentEditable: true };
  assert.equal(key("'"), false);
  document.activeElement = { tagName: 'CANVAS' };
  window.Module = undefined;
  assert.equal(key("'"), false);
});
