// Usage: run "Blender: Open Browser Editor" from the editor's Command Palette.
const vscode = require('vscode');
const APP_URL = 'https://bgrubbs1.github.io/blender/native/';
let panel;

function activate(context) {
  context.subscriptions.push(vscode.commands.registerCommand('blenderBrowser.open', () => {
    if (panel) { panel.reveal(vscode.ViewColumn.One); return; }
    panel = vscode.window.createWebviewPanel('blenderBrowser', 'Blender', vscode.ViewColumn.One, {
      enableScripts: true,
      retainContextWhenHidden: true,
      localResourceRoots: [],
    });
    const nonce = crypto.randomUUID().replace(/-/g, '');
    panel.webview.html = `<!doctype html><html lang="en"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; frame-src https://bgrubbs1.github.io; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}';">
<style nonce="${nonce}">html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#202020;color:#ddd;font:12px system-ui}iframe{width:100%;height:calc(100% - 28px);border:0}footer{height:28px;display:flex;align-items:center;padding:0 10px;gap:12px}button{font:inherit;color:inherit;background:#333;border:1px solid #777;border-radius:3px;cursor:pointer}</style>
</head><body><iframe id="blender" title="Browser-native Blender" src="${APP_URL}"
allow="cross-origin-isolated; clipboard-read; clipboard-write; fullscreen"
sandbox="allow-scripts allow-same-origin allow-downloads allow-forms allow-pointer-lock"></iframe>
<footer><span id="status">Blender view loading…</span><button id="copilot">Show Copilot</button></footer>
<script nonce="${nonce}">
(() => {
  const vscode = acquireVsCodeApi();
  document.getElementById('status').textContent = 'Editor isolated memory: ' + (crossOriginIsolated ? 'available' : 'unavailable');
  document.getElementById('copilot').onclick = () => vscode.postMessage({type:'show-copilot'});
})();
</script></body></html>`;
    context.subscriptions.push(panel.webview.onDidReceiveMessage(async message => {
      if (message?.type !== 'show-copilot') return;
      const copilot = vscode.extensions.getExtension('GitHub.copilot-chat');
      if (!copilot) {
        vscode.window.showWarningMessage('Official Copilot Chat is not installed in this editor. github.dev currently does not support that extension; a supported extension host is required.');
        return;
      }
      try { await vscode.commands.executeCommand('workbench.action.chat.open'); }
      catch (error) { vscode.window.showErrorMessage(`Copilot could not open: ${error.message}`); }
    }));
    panel.onDidDispose(() => { panel = undefined; });
  }));
}

exports.activate = activate;
exports.deactivate = () => { panel?.dispose(); panel = undefined; };
