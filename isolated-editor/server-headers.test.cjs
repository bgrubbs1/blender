// Usage: node --test isolated-editor/server-headers.test.cjs
'use strict';
const assert = require('node:assert/strict');
const http = require('node:http');
const { test } = require('node:test');
const { installHeaders } = require('./server-headers.cjs');

test('isolation headers preserve authentication, CSP, cookies, status and response bytes', async () => {
  installHeaders();
  const once = http.ServerResponse.prototype.writeHead;
  installHeaders();
  assert.equal(http.ServerResponse.prototype.writeHead, once);
  const server = http.createServer((request, response) => {
    response.setHeader('Cross-Origin-Embedder-Policy', 'unsafe-none');
    if (request.url === '/denied') {
      response.writeHead(403, { 'Content-Type': 'text/plain' });
      response.end('denied');
    } else if (request.url === '/raw') {
      response.writeHead(200, 'OK', ['Cross-Origin-Opener-Policy', 'unsafe-none', 'Content-Type', 'text/html']);
      response.end('raw');
    } else {
      response.writeHead(200, {
        'Content-Type': 'text/html', 'Content-Security-Policy': "default-src 'self'",
        'Set-Cookie': ['session=fixture; Secure; HttpOnly; SameSite=Lax'],
        'cross-origin-opener-policy': 'unsafe-none', 'Cache-Control': 'no-store',
      });
      response.end('<p>editor</p>');
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const url = `http://127.0.0.1:${server.address().port}`;
    for (const path of ['/', '/denied', '/raw']) {
      const response = await fetch(url + path);
      assert.equal(response.headers.get('Cross-Origin-Opener-Policy'), 'same-origin');
      assert.equal(response.headers.get('Cross-Origin-Embedder-Policy'), 'require-corp');
      assert.equal(response.headers.get('Cross-Origin-Resource-Policy'), 'same-origin');
      if (path === '/denied') { assert.equal(response.status, 403); assert.equal(await response.text(), 'denied'); }
      else if (path === '/raw') { assert.equal(response.status, 200); assert.equal(await response.text(), 'raw'); }
      else {
        assert.equal(response.headers.get('Content-Security-Policy'), "default-src 'self'");
        assert.equal(response.headers.get('Set-Cookie'), 'session=fixture; Secure; HttpOnly; SameSite=Lax');
        assert.equal(response.headers.get('Cache-Control'), 'no-store');
        assert.equal(await response.text(), '<p>editor</p>');
      }
    }
  } finally { await new Promise(resolve => server.close(resolve)); }
});
