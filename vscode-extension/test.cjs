// Usage: node vscode-extension/test.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto').webcrypto;
let open, disposed, receive, html, exportProvider, createCount = 0, revealCount = 0;
const tools = new Map(), commands = [], sent = [];
class Part { constructor(value) { this.value = value; } }
class Markdown { constructor() { this.value = ''; } appendText(text) { this.value += text; return this; } appendCodeblock(text) { this.code = text; return this; } }
const vscode = {
  Uri: { from: value => ({ ...value, toString() { return `${this.scheme}:${this.path}`; } }) },
  FileType: { File: 1 },
  FileSystemError: { FileNotFound: () => new Error('File not found'), NoPermissions: () => new Error('Read-only') },
  workspace: { registerFileSystemProvider: (scheme, provider, options) => { assert.equal(scheme, 'blender-png'); assert.equal(options.isReadonly, true); exportProvider = provider; return {}; } },
  ViewColumn: { One: 1 },
  LanguageModelTextPart: Part, LanguageModelToolResult: Part,
  LanguageModelDataPart: { image: (bytes, mime) => ({ bytes, mime }) }, MarkdownString: Markdown,
  lm: { registerTool: (name, tool) => { tools.set(name, tool); return {}; } },
  commands: {
    registerCommand: (_id, callback) => { open = callback; return {}; },
    getCommands: async () => ['workbench.action.chat.openImageInCarousel'],
    executeCommand: async (...args) => commands.push(args),
  },
  window: {
    createWebviewPanel: (_type, _title, _column, options) => {
      assert.equal(options.enableScripts, true); assert.equal(options.localResourceRoots.length, 0); createCount++;
      return { reveal: () => revealCount++, onDidDispose: callback => { disposed = callback; }, dispose: () => disposed(),
        webview: { set html(value) { html = value; }, postMessage: async message => { sent.push(message); return true; },
          onDidReceiveMessage: handler => { receive = handler; return {}; } } };
    },
    showErrorMessage: value => { throw new Error(value); },
  },
};
const extension = { exports: {} };
vm.runInNewContext(fs.readFileSync(`${__dirname}/extension.js`, 'utf8'), {
  require: name => { assert.equal(name, 'vscode'); return vscode; }, exports: extension.exports,
  crypto, setTimeout, clearTimeout, atob,
});
extension.exports.activate({ subscriptions: [] });
open(); open(); assert.equal(createCount, 1); assert.equal(revealCount, 1);
assert.equal(tools.size, 6);
const script = html.match(/<script nonce="[^"]+">([\s\S]*?)<\/script>/)[1];
const channel = script.match(/const channel = '([^']+)'/)[1];
const forwarded = [], childMessages = [], source = { postMessage: (...args) => childMessages.push(args) };
const elements = { blender: { contentWindow: source }, status: {}, copilot: {}, standalone: {} };
let windowReceive;
vm.runInNewContext(script, {
  document: { getElementById: id => elements[id] }, window: { addEventListener: (_type, handler) => { windowReceive = handler; } },
  acquireVsCodeApi: () => ({ postMessage: message => forwarded.push(message) }),
});
assert.equal(elements.blender.src, 'https://bgrubbs1.github.io/blender/native/?editor=0.2.5');
elements.blender.onload(); assert.equal(childMessages[0][1], 'https://bgrubbs1.github.io');
const event = { origin: 'https://bgrubbs1.github.io', source, data: { type: 'blender-bridge-connection', channel, connected: true } };
windowReceive({ ...event, origin: 'https://other.test' });
windowReceive({ ...event, source: {} });
windowReceive({ ...event, data: { ...event.data, channel: 'wrong' } });
assert.equal(forwarded.length, 0);
windowReceive(event); assert.equal(forwarded.length, 1);
windowReceive({ ...event, data: { type: 'blender-export-png', channel, id: 'test' } });
assert.equal(forwarded.at(-1).type, 'blender-export-png');
windowReceive({ ...event, data: { type: 'blender-bridge-ready' } });
assert.equal(childMessages.at(-1)[0].type, 'blender-bridge-hello');
windowReceive({ data: { type: 'blender-call', channel, id: 'test' }, source: null });
assert.equal(childMessages.length, 3);
(async () => {
  const inspect = tools.get('browser_blender_inspect');
  await assert.rejects(inspect.invoke({ input: {} }), /Connect Copilot/);
  await receive({ type: 'blender-bridge-connection', channel: 'wrong', connected: true });
  await assert.rejects(inspect.invoke({ input: {} }), /Connect Copilot/);
  await receive(event.data);
  const pngData = 'iVBORw0KGgo=';
  const exportMessage = { type: 'blender-export-png', channel, id: crypto.randomUUID(), name: 'Render_Result.png', image: pngData };
  await receive({ ...exportMessage, channel: 'wrong' });
  assert(!commands.some(args => args[0] === 'workbench.action.chat.openImageInCarousel'));
  await receive(exportMessage);
  const preview = commands.find(args => args[0] === 'workbench.action.chat.openImageInCarousel');
  assert(preview, 'PNG export must open the host image preview outside the webview');
  assert.equal(preview[1].startIndex, 0);
  const image = preview[1].collection.sections[0].images[0];
  assert.equal(image.name, 'Render_Result.png');
  assert.equal(image.mimeType, 'image/png');
  assert.equal(image.uri.scheme, 'blender-png');
  assert.deepEqual([...exportProvider.readFile(image.uri)], [137,80,78,71,13,10,26,10]);
  assert.equal(exportProvider.stat(image.uri).size, 8);
  assert.throws(() => exportProvider.writeFile(image.uri, new Uint8Array()), /Read-only/);
  assert.throws(() => exportProvider.readFile(vscode.Uri.from({ scheme: 'blender-png', path: '/other.png' })), /not found/);
  assert.equal(sent.at(-1).type, 'blender-export-result');
  assert.equal(sent.at(-1).ok, true);
  const previewCount = commands.length;
  await receive({ ...exportMessage, image: 'bm90IGEgcG5n' });
  assert.equal(commands.length, previewCount, 'Invalid PNG must not reach host preview');
  assert.equal(sent.at(-1).ok, false);
  const getCommands = vscode.commands.getCommands;
  vscode.commands.getCommands = async () => [];
  await receive(exportMessage);
  assert.equal(sent.at(-1).ok, false);
  assert.match(sent.at(-1).error, /no Images Preview/);
  vscode.commands.getCommands = getCommands;
  const resultPromise = inspect.invoke({ input: {} });
  const call = sent.at(-1); assert.equal(call.operation, 'inspect');
  await receive({ type: 'blender-response', channel, id: call.id, ok: true, result: { objects: ['Cube'] } });
  const result = await resultPromise; assert.equal(JSON.parse(result.value[0].value).objects[0], 'Cube');
  const screenshotPromise = tools.get('browser_blender_view').invoke({ input: {} });
  await receive({ type: 'blender-response', channel, id: sent.at(-1).id, ok: true, result: { image: 'iVBORw==' } });
  const imageResult = await screenshotPromise; assert.equal(imageResult.value[0].mime, 'image/png');
  assert.deepEqual([...imageResult.value[0].bytes], [137,80,78,71]);
  const confirmation = tools.get('browser_blender_python').prepareInvocation({ input: { code: 'result=42' } });
  assert.equal(confirmation.confirmationMessages.message.code, 'result=42');
  const waiting = inspect.invoke({ input: {} }); disposed(); await assert.rejects(waiting, /closed/);
  await receive({ type: 'show-copilot' }); assert(commands.some(args => args[0] === 'workbench.action.chat.open'));
  open(); assert.equal(createCount, 2);
  extension.exports.deactivate();
  console.log('PASS: six official tools, origin/channel checks, request/results, images, confirmation, disconnect and Chat');
})().catch(error => { console.error(error); process.exitCode = 1; });
