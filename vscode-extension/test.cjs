// Usage: node vscode-extension/test.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto').webcrypto;
let open, disposed, messageHandler, html, createCount = 0, revealCount = 0;
const commands = [];
const vscode = {
  ViewColumn: { One: 1 },
  commands: {
    registerCommand: (_id, callback) => { open = callback; return {}; },
    executeCommand: async id => commands.push(id),
  },
  window: {
    createWebviewPanel: (_type, _title, _column, options) => {
      assert.equal(options.enableScripts, true);
      assert.equal(options.localResourceRoots.length, 0);
      createCount++;
      return {
        reveal: () => revealCount++,
        onDidDispose: callback => { disposed = callback; },
        dispose: () => disposed(),
        webview: {
          set html(value) { html = value; },
          onDidReceiveMessage: handler => { messageHandler = handler; return {}; },
        },
      };
    },
    showErrorMessage: value => { throw new Error(value); },
  },
};
const extension = { exports: {} };
vm.runInNewContext(fs.readFileSync(`${__dirname}/extension.js`, 'utf8'), {
  require: name => { assert.equal(name, 'vscode'); return vscode; },
  exports: extension.exports, crypto,
});
extension.exports.activate({ subscriptions: [] });
open(); open();
assert.equal(createCount, 1); assert.equal(revealCount, 1);
const script = html.match(/<script nonce="[^"]+">([\s\S]*?)<\/script>/)[1];
for (const isolated of [false, true]) {
  const source = {};
  const elements = { blender: { contentWindow: source }, status: {}, copilot: {} };
  let receive;
  vm.runInNewContext(script, {
    document: { getElementById: id => elements[id] },
    window: { addEventListener: (type, handler) => { assert.equal(type, 'message'); receive = handler; } },
    crossOriginIsolated: isolated,
    SharedArrayBuffer: isolated ? SharedArrayBuffer : undefined,
    acquireVsCodeApi: () => ({ postMessage: () => {} }),
  });
  assert.equal(elements.blender.src, 'https://bgrubbs1.github.io/blender/native/?editor=0.1.4');
  const event = { origin: 'https://bgrubbs1.github.io', source, data: { type: 'blender-browser-status', state: 'ready' } };
  receive({ ...event, origin: 'https://other.test' });
  receive({ ...event, source: {} });
  receive({ ...event, data: { type: 'blender-browser-status', state: '__proto__' } });
  assert.equal(elements.status.textContent, undefined);
  receive(event);
  assert.equal(elements.status.textContent, 'Blender ready');
}
(async () => {
  await messageHandler({ type: 'unexpected' }); assert.equal(commands.length, 0);
  await messageHandler({ type: 'show-copilot' });
  assert.deepEqual(commands, ['workbench.action.chat.open']);
  disposed(); open(); assert.equal(createCount, 2);
  console.log('PASS: independent frame launch, pinned-origin status, panel lifecycle and Chat routing');
})().catch(error => { console.error(error); process.exitCode = 1; });
