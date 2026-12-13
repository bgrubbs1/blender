// Usage: node native/tests/bridge.test.mjs
import assert from 'node:assert/strict';
import { installBrowserBridge } from '../copilot-bridge.mjs';
const files = new Map(), replies = [], calls = [];
const button = { disabled: true }, exportButton = { disabled: true }, status = {};
let receive;
const parent = { postMessage: (data, origin) => replies.push({ data, origin }) };
const win = { parent, addEventListener: (_type, handler) => { receive = handler; } };
const doc = { getElementById: id => id === 'canvas' ? null : id === 'connect-copilot' ? button : id === 'export-png' ? exportButton : status };
const FS = {
  readFile(path) { if (!files.has(path)) { const error = new Error('missing'); error.errno = 44; throw error; } return files.get(path); },
  writeFile: (path, value) => files.set(path, value), unlink: path => files.delete(path),
  rename(from, to) {
    const request = JSON.parse(files.get(from)); files.delete(from); calls.push(request);
    const result = request.operation === 'export_png' ? {path:'/tmp/copilot-browser/export.png',name:'Render_Result.png'} : { object_count: 3 };
    if (request.operation === 'export_png') files.set(result.path, new Uint8Array([137,80,78,71]));
    files.set('/tmp/copilot-browser/response.json', JSON.stringify({ id: request.id, ok: true, result }));
  },
};
const bridge = installBrowserBridge(win, doc);
const initialReplies = replies.length;
const channel = crypto.randomUUID(), origin = 'https://abc123.assets.github.dev';
const hello = { source: parent, origin, data: { type: 'blender-bridge-hello', channel } };
receive({ ...hello, origin: 'https://attacker.test' }); assert.equal(replies.length, initialReplies);
receive({ ...hello, source: {} }); assert.equal(replies.length, initialReplies);
files.set('/tmp/copilot-browser/ready.json', '{"ready":true}'); bridge.start({ FS });
await new Promise(resolve => setTimeout(resolve, 130)); assert.equal(button.disabled, true);
assert.equal(exportButton.disabled, false);
const png = await bridge.exportPng();
assert.equal(png.name, 'Render_Result.png');
assert.deepEqual([...png.bytes], [137,80,78,71]);
assert.equal(files.has('/tmp/copilot-browser/export.png'), false);
calls.length = 0;
assert.equal(replies.at(-1).data.type, 'blender-bridge-ready');
receive(hello); assert.equal(button.disabled, false);
const preview = bridge.openPngPreview({ bytes: new Uint8Array([137,80,78,71,13,10,26,10]), name: 'render.png' });
const exported = replies.at(-1).data;
assert.equal(exported.type, 'blender-export-png');
assert.equal(exported.image, 'iVBORw0KGgo=');
const previewReply = { ...hello, data: { type: 'blender-export-result', channel, id: exported.id, ok: true } };
receive({ ...previewReply, origin: 'https://attacker.test' });
receive(previewReply); assert.equal(await preview, true);
button.onclick(); assert.equal(replies.at(-1).data.connected, true); assert.equal(replies.at(-1).origin, origin);
const message = { ...hello, data: { type: 'blender-call', channel, id: crypto.randomUUID(), operation: 'inspect', input: {} } };
receive({ ...message, data: { ...message.data, channel: 'wrong' } });
await new Promise(resolve => setTimeout(resolve, 10)); assert.equal(calls.length, 0);
receive(message); await new Promise(resolve => setTimeout(resolve, 140));
assert.equal(calls.length, 1); assert.equal(replies.at(-1).data.result.object_count, 3);
button.onclick(); receive({ ...message, data: { ...message.data, id: crypto.randomUUID() } });
await new Promise(resolve => setTimeout(resolve, 10)); assert.equal(calls.length, 1); assert.equal(replies.at(-1).data.ok, false);
button.onclick(); bridge.stop();
assert.equal(button.disabled, true);
assert.equal(exportButton.disabled, true);
await assert.rejects(bridge.exportPng(), /finish starting/);
assert.equal(replies.at(-1).data.connected, false);
receive(hello); assert.equal(button.disabled, true);
receive({ ...message, data: { ...message.data, id: crypto.randomUUID() } });
await new Promise(resolve => setTimeout(resolve, 10)); assert.equal(calls.length, 1);
console.log('PASS: browser bridge rejects foreign origins, sources, channels, disconnected calls and calls after runtime stop; actual queue roundtrip');
