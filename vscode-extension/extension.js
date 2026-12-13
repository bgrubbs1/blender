// Usage: run "Blender: Open Browser Editor", launch Blender, then choose Connect Copilot.
const vscode = require('vscode');
const APP_ORIGIN = 'https://bgrubbs1.github.io';
const APP_URL = `${APP_ORIGIN}/blender/native/?editor=0.2.2`;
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
<footer><span id="status">Blender view loading…</span><button id="copilot">Show Copilot</button></footer>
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
      } else if (message?.channel === channel && message.type === 'blender-response') vscode.postMessage(message);
      return;
    }
    if (message?.channel === channel && message.type === 'blender-call') frame.contentWindow.postMessage(message, '${APP_ORIGIN}');
  });
  frame.src = '${APP_URL}';
  document.getElementById('copilot').onclick = () => vscode.postMessage({type:'show-copilot'});
})();
</script></body></html>`;
    context.subscriptions.push(panel.webview.onDidReceiveMessage(async message => {
      if (message?.type === 'show-copilot') {
        try { await vscode.commands.executeCommand('workbench.action.chat.open'); }
        catch (error) { vscode.window.showErrorMessage(`Copilot could not open: ${error.message}`); }
        return;
      }
      if (activeChannel !== channel || message?.channel !== activeChannel) return;
      if (message.type === 'blender-bridge-connection') {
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
