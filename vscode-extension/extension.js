// Usage: run "Blender: Open Browser Editor", launch Blender, then choose Connect Copilot.
const vscode = require('vscode');
const APP_ORIGIN = 'https://bgrubbs1.github.io';
const APP_URL = `${APP_ORIGIN}/blender/native/?editor=0.2.5`;
let panel, channel, connected = false;
const pending = new Map();

function disconnect(reason) {
  connected = false;
  vscode.commands.executeCommand('setContext', 'blenderBrowser.connected', false);
  for (const entry of pending.values()) { clearTimeout(entry.timer); entry.cancel?.dispose(); entry.reject(new Error(reason)); }
  pending.clear();
}

function request(operation, input, cancellation) {
  if (!panel || !connected) return Promise.reject(new Error('Open the browser Blender tab, launch Blender, and choose Connect Copilot in its bottom bar.'));
  if (cancellation?.isCancellationRequested) return Promise.reject(new Error('Request cancelled before dispatch.'));
  panel.reveal(vscode.ViewColumn.One, true);
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    const entry = { resolve, reject };
    entry.timer = setTimeout(() => {
      pending.delete(id); entry.cancel?.dispose();
      reject(new Error('Browser Blender did not reply. An operation may still finish; inspect the scene before retrying.'));
    }, 60000);
    entry.cancel = cancellation?.onCancellationRequested(() => {
      clearTimeout(entry.timer); pending.delete(id);
      reject(new Error('Cancelled waiting for Blender; an already-running operation may still finish.'));
    });
    pending.set(id, entry);
    panel.webview.postMessage({ type: 'blender-call', channel, id, operation, input }).then(delivered => {
      if (!delivered && pending.has(id)) {
        clearTimeout(entry.timer); entry.cancel?.dispose(); pending.delete(id);
        reject(new Error('The Blender tab is unavailable. Reopen it and connect again.'));
      }
    }, error => { clearTimeout(entry.timer); entry.cancel?.dispose(); pending.delete(id); reject(error); });
  });
}

function activate(context) {
  // Read-only, session-memory exports let the host preview read real bytes via
  // the public filesystem API, without writing project images into the repo.
  const exports = new Map();
  const entryFor = uri => {
    const entry = exports.get(uri.toString());
    if (!entry) throw vscode.FileSystemError.FileNotFound(uri);
    return entry;
  };
  const readonly = () => { throw vscode.FileSystemError.NoPermissions('Blender PNG exports are read-only.'); };
  context.subscriptions.push(vscode.workspace.registerFileSystemProvider('blender-png', {
    onDidChangeFile: () => ({ dispose() {} }), watch: () => ({ dispose() {} }),
    stat: uri => { const entry = entryFor(uri); return { type: vscode.FileType.File, ctime: entry.time, mtime: entry.time, size: entry.bytes.length }; },
    readFile: uri => entryFor(uri).bytes,
    readDirectory: readonly, writeFile: readonly, createDirectory: readonly, delete: readonly, rename: readonly,
  }, { isReadonly: true, isCaseSensitive: true }));
  context.subscriptions.push({ dispose() { exports.clear(); } });
  vscode.commands.executeCommand('setContext', 'blenderBrowser.connected', false);
  context.subscriptions.push(vscode.commands.registerCommand('blenderBrowser.open', () => {
    if (panel) { panel.reveal(vscode.ViewColumn.One); return; }
    channel = crypto.randomUUID();
    const activeChannel = channel;
    panel = vscode.window.createWebviewPanel('blenderBrowser', 'Blender', vscode.ViewColumn.One, {
      enableScripts: true, retainContextWhenHidden: true, localResourceRoots: [],
    });
    const nonce = crypto.randomUUID().replace(/-/g, '');
    panel.webview.html = `<!doctype html><html lang="en"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; frame-src https://bgrubbs1.github.io; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}';">
<style nonce="${nonce}">html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#202020;color:#ddd;font:12px system-ui}iframe{width:100%;height:calc(100% - 28px);border:0}footer{height:28px;display:flex;align-items:center;padding:0 10px;gap:12px}button{font:inherit;color:inherit;background:#333;border:1px solid #777;border-radius:3px;cursor:pointer}</style>
</head><body>
<iframe id="blender" title="Browser-native Blender" allow="cross-origin-isolated; clipboard-read; clipboard-write; fullscreen" sandbox="allow-scripts allow-same-origin allow-downloads allow-forms allow-pointer-lock"></iframe>
<footer><span id="status">Blender view loading…</span><button id="copilot">Show Copilot</button><button id="standalone" title="Open Blender in its own tab. Copilot tools do not connect to that separate instance.">Open standalone</button></footer>
<script nonce="${nonce}">
(() => {
  const vscode = acquireVsCodeApi();
  const channel = '${activeChannel}';
  const frame = document.getElementById('blender');
  const states = { isolated: 'Ready to launch Blender', ready: 'Blender ready — choose Connect Copilot below', error: 'Blender could not start; see the message above.' };
  frame.onload = () => frame.contentWindow.postMessage({ type: 'blender-bridge-hello', channel }, '${APP_ORIGIN}');
  window.addEventListener('message', event => {
    const message = event.data;
    if (event.source === frame.contentWindow) {
      if (event.origin !== '${APP_ORIGIN}') return;
      if (message?.type === 'blender-bridge-ready') {
        frame.contentWindow.postMessage({ type: 'blender-bridge-hello', channel }, '${APP_ORIGIN}');
      } else if (message?.type === 'blender-browser-status' && Object.hasOwn(states, message.state)) {
        document.getElementById('status').textContent = states[message.state];
      } else if (message?.channel === channel && message.type === 'blender-bridge-connection') {
        document.getElementById('status').textContent = message.connected ? 'Copilot connected to browser Blender' : 'Copilot disconnected';
        vscode.postMessage(message);
      } else if (message?.channel === channel && (message.type === 'blender-response' || message.type === 'blender-export-png')) vscode.postMessage(message);
      return;
    }
    if (message?.channel === channel && (message.type === 'blender-call' || message.type === 'blender-export-result')) frame.contentWindow.postMessage(message, '${APP_ORIGIN}');
  });
  frame.src = '${APP_URL}';
  document.getElementById('copilot').onclick = () => vscode.postMessage({type:'show-copilot'});
  document.getElementById('standalone').onclick = () => vscode.postMessage({type:'open-standalone'});
})();
</script></body></html>`;
    context.subscriptions.push(panel.webview.onDidReceiveMessage(async message => {
      if (message?.type === 'show-copilot') {
        try { await vscode.commands.executeCommand('workbench.action.chat.open'); }
        catch (error) { vscode.window.showErrorMessage(`Copilot could not open: ${error.message}`); }
        return;
      }
      if (message?.type === 'open-standalone') {
        await vscode.env.openExternal(vscode.Uri.parse(APP_URL));
        return;
      }
      if (activeChannel !== channel || message?.channel !== activeChannel) return;
      if (message.type === 'blender-export-png') {
        try {
          if (!/^[a-f0-9-]{36}$/.test(message.id || '') || !/^[A-Za-z0-9_. -]{1,80}\.png$/i.test(message.name || '') ||
              typeof message.image !== 'string' || !/^[A-Za-z0-9+/=]{1,22369624}$/.test(message.image)) throw new Error('Invalid PNG export message.');
          const bytes = Uint8Array.from(atob(message.image), char => char.charCodeAt(0));
          if (bytes.length > 16 * 1024 * 1024 || ![137,80,78,71,13,10,26,10].every((byte, index) => bytes[index] === byte)) throw new Error('Invalid PNG or image exceeds the 16 MB editor preview limit.');
          const command = 'workbench.action.chat.openImageInCarousel';
          if (!(await vscode.commands.getCommands(true)).includes(command)) throw new Error('This editor version has no Images Preview download support. Open the standalone Blender page to download.');
          const uri = vscode.Uri.from({ scheme: 'blender-png', path: `/${crypto.randomUUID()}/${message.name}` });
          while (exports.size >= 4) exports.delete(exports.keys().next().value);
          exports.set(uri.toString(), { bytes, time: Date.now() });
          await vscode.commands.executeCommand(command, { startIndex: 0, collection: {
            id: crypto.randomUUID(), title: 'Blender PNG — choose Download',
            sections: [{ title: '', images: [{ id: crypto.randomUUID(), name: message.name, mimeType: 'image/png', uri }] }],
          } });
          await panel?.webview.postMessage({ type: 'blender-export-result', channel: activeChannel, id: message.id, ok: true });
        } catch (error) {
          await panel?.webview.postMessage({ type: 'blender-export-result', channel: activeChannel, id: message.id, ok: false, error: error.message });
        }
      } else if (message.type === 'blender-bridge-connection') {
        if (!message.connected) disconnect('Browser Blender was disconnected.');
        else { connected = true; vscode.commands.executeCommand('setContext', 'blenderBrowser.connected', true); }
      } else if (message.type === 'blender-response') {
        const entry = pending.get(message.id);
        if (!entry) return;
        pending.delete(message.id); clearTimeout(entry.timer); entry.cancel?.dispose();
        if (message.ok) entry.resolve(message.result);
        else entry.reject(new Error(String(message.error || 'Blender operation failed.')));
      }
    }));
    panel.onDidDispose(() => { disconnect('The Blender tab was closed.'); panel = undefined; channel = undefined; });
  }));

  const operations = {
    browser_blender_inspect: ['inspect', 'Inspect browser Blender scene'],
    browser_blender_view: ['screenshot', 'See browser Blender viewport'],
    browser_blender_python: ['python', 'Run Python in browser Blender'],
    browser_blender_projects: ['projects', 'List saved browser projects'],
    browser_blender_save: ['save', 'Save browser Blender project'],
    browser_blender_open: ['open', 'Open browser Blender project'],
  };
  for (const [name, [operation, title]] of Object.entries(operations)) {
    context.subscriptions.push(vscode.lm.registerTool(name, {
      prepareInvocation(options) {
        const input = options.input || {};
        const message = new vscode.MarkdownString();
        if (operation === 'python') message.appendText('Run this Python in the connected browser Blender instance? It can change the scene and browser files.').appendCodeblock(input.code || '', 'python');
        else if (operation === 'open') message.appendText(`Open ${input.name}? Unsaved scene changes will be replaced. Embedded project scripts stay disabled.`);
        else if (operation === 'save') message.appendText(`Save ${input.name} in this browser's project storage?${input.overwrite ? ' Overwrite is explicitly enabled.' : ''}`);
        else if (operation === 'screenshot') message.appendText('Send an image of the Blender canvas to your personal Copilot chat?');
        else message.appendText(`${title} using the connected browser instance?`);
        return { invocationMessage: title, confirmationMessages: { title, message } };
      },
      async invoke(options, cancellation) {
        const input = options.input || {};
        if (operation === 'python' && (typeof input.code !== 'string' || !input.code.length || input.code.length > 16000)) throw new Error('Python must contain 1 to 16000 characters.');
        const result = await request(operation, input, cancellation);
        const parts = [];
        if (operation === 'screenshot') {
          if (typeof result.image !== 'string' || !/^[A-Za-z0-9+/=]{1,2800000}$/.test(result.image)) throw new Error('Blender returned an invalid viewport image.');
          const bytes = Uint8Array.from(atob(result.image), char => char.charCodeAt(0));
          parts.push(vscode.LanguageModelDataPart.image(bytes, 'image/png'));
          delete result.image;
        }
        parts.push(new vscode.LanguageModelTextPart(JSON.stringify(result)));
        return new vscode.LanguageModelToolResult(parts);
      },
    }));
  }
}

exports.activate = activate;
exports.deactivate = () => { panel?.dispose(); disconnect('Extension deactivated.'); panel = undefined; };
