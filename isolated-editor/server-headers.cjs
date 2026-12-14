// Usage (Codespace Bash): BLENDER_EDITOR_ISOLATION=1 NODE_OPTIONS="--require=$PWD/isolated-editor/server-headers.cjs" /path/to/vscode-server/bin/code-server [normal server options]
// Preload only the official web server. Authentication, CSP and cookies stay
// with that server; this file changes only the isolation response headers.
'use strict';
const http = require('node:http');
const installed = Symbol.for('blender.editor.isolation.headers');
const isolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Resource-Policy': 'same-origin',
};
const protectedNames = new Set(Object.keys(isolationHeaders).map(name => name.toLowerCase()));

function installHeaders() {
  const prototype = http.ServerResponse.prototype;
  if (prototype[installed]) return;
  const original = prototype.writeHead;
  prototype.writeHead = function (...args) {
    const index = typeof args[1] === 'string' ? 2 : 1;
    const supplied = args[index];
    if (Array.isArray(supplied)) {
      args[index] = supplied.flatMap((value, i) => i % 2 === 0 && !protectedNames.has(String(value).toLowerCase()) ? [value, supplied[i + 1]] : []);
    } else if (supplied && typeof supplied === 'object') {
      args[index] = Object.fromEntries(Object.entries(supplied).filter(([name]) => !protectedNames.has(name.toLowerCase())));
    }
    for (const [name, value] of Object.entries(isolationHeaders)) this.setHeader(name, value);
    return original.apply(this, args);
  };
  prototype[installed] = true;
}

if (process.env.BLENDER_EDITOR_ISOLATION === '1' && /(?:^|[/\\])server-main(?:\.js)?$/.test(process.argv[1] || '')) installHeaders();
module.exports = { installHeaders };
