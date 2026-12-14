# Isolated official browser editor — experimental

GitHub's managed `*.github.dev` editor does not expose repository settings for
its top-level COOP/COEP response headers. This folder tests a separate **official
Microsoft VS Code web server inside the existing personal Codespace**. Blender
still runs in the visitor's browser. No desktop Blender installation is used.

`server-headers.cjs` adds COOP `same-origin`, COEP `require-corp`, and CORP
`same-origin` to that server's responses. It preserves authentication, cookies,
CSP, status codes and response bodies. Its preload activates only for
`server-main.js` with `BLENDER_EDITOR_ISOLATION=1`, so extension child processes
are unaffected.

This is a candidate, not a verified replacement for the working combined
Chromium editor. Full Safari startup, personal Copilot authentication, scene
tools, and downloads still require a live test of this separate endpoint.

## Current startup gate

The pinned vendor archive has been downloaded, SHA-256 checked, and extracted
inside the existing personal Codespace. The web client is present. An
initial launch retained connection-token authentication and bound to loopback
only, with no license-acceptance flag. It stopped before listening and reported:

> To accept the license terms, start the server with --accept-server-license-terms

License acceptance is pending Bradley's approval. The candidate has not replaced
the working browser editor. `verification.json` records the exact current scope.

## Verified prerequisites

- The existing Codespace contains the remote-only server, without its web UI.
- Microsoft's matching `server-linux-x64-web` build is available for commit
  `c1c08d4bc39acf595a956a93846b9cd257d466af` (VS Code 1.150.0).
- The vendor download advertises SHA-256
  `2de13314c40975cefd8545c0a5fe1180839576837524eb87d7ce67af0eca7e83`.
- Header regression tests preserve 403 access denials, cookies, CSP and content.

Use only the existing included Codespace allocation. Store its installation,
server state and any generated connection token outside the Git checkout.
Keep the server loopback-bound and its forwarded port **private**. Retain the
official server's connection-token authentication. Authenticate Copilot through
its normal personal GitHub flow. Do not copy existing credentials or disable
browser protections. If the server requests acceptance of Microsoft's license,
Bradley must approve that agreement before it is accepted.

The preloader's one-line usage is at the top of `server-headers.cjs`. It needs
the official web-server build, not the remote-only server already installed by
Codespaces. Run its regression check from the repository root:

```bash
node --test isolated-editor/server-headers.test.cjs
```

## Investigated alternatives

`vscode.dev/?vscode-coi=3` sends COOP/COEP and propagates isolation into its
webviews in Safari. Its direct web workspace does not support the tested
official Copilot Chat extension. Its built-in Codespaces 1.18.17 web command
maps Connect to `OpenInBrowser`, which opens the Codespace's regular `web_url`;
its remote resolver is absent in that web build. This does not keep an isolated
editor connected to the existing remote Copilot host.

The official `vscode.dev` CSP also excludes arbitrary GitHub Pages URLs from
`connect-src`, so Developer: Install Extension from Location cannot load this
repository's package from Pages there. Installing its manifest through the
GitHub virtual filesystem registered the command, but browser activation failed.
No unsupported client identifier or origin was substituted.

Sources: [official web extension isolation requirements](https://code.visualstudio.com/api/extension-guides/web-extensions),
[VS Code root web response](https://github.com/microsoft/vscode/blob/c1c08d4bc39acf595a956a93846b9cd257d466af/src/vs/server/node/webClientServer.ts),
[Codespaces web client manifest](https://GitHub.vscode-unpkg.net/GitHub/codespaces/1.18.17/extension/package.json),
and [Codespaces web client implementation](https://GitHub.vscode-unpkg.net/GitHub/codespaces/1.18.17/extension/out/bundle/extension-web.js).
