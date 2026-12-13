# Blender inside the repository editor — blocked integration prototype

**The requested browser-native Blender plus official Copilot workspace has not
passed testing.** This extension installs and creates an editor tab. The tested
host does not provide the isolated memory required by the Blender WebAssembly
runtime inside that tab. Version 0.1.2 detects this before loading the app.

## Live checks on December 12, 2026

| Check | Result |
| --- | --- |
| Repository opens in the lightweight GitHub editor | Passed |
| Official Copilot Chat in lightweight github.dev / vscode.dev | Blocked: Marketplace disables installation for the Web platform |
| Official personal Copilot in the existing Codespaces web client | Passed: returned BROWSER_COPILOT_READY |
| VSIX installs in the existing Codespace | Passed |
| Blender extension tab beside Copilot | Tab opens |
| Threaded browser-native Blender inside that tab | Failed: editor webview reports isolated memory unavailable |
| Documented vscode-coi=on host option | Webviews refused to load in the tested workspace |
| Current source's vscode-coi=3 host option | Webview loads, but isolated memory remains unavailable |

The live test did not install desktop software on the visitor's PC. The
Codespaces client uses a GitHub-hosted extension runtime. The standalone browser
app remains separate, with its tests in [native/README.md](../native/README.md).

## Package and source

The dependency-free extension entry is `extension.js`. `package.json` declares
**Blender: Open Browser Editor**. The versioned VSIX includes the source and GPL
license and is built with Microsoft's official `@vscode/vsce` packager. This is
an experimental prototype, not a Marketplace release.

Inside a GitHub Codespace, download this repository's versioned VSIX and run
`code --install-extension /tmp/blender-browser-editor-0.1.2.vsix`, then run
**Blender: Open Browser Editor** from the Command Palette. **Show Copilot** opens
the actual editor Chat view. It does not replace the official client or prove
that an AI model is connected.

Direct installation from a hosted extension URL failed with `Failed to fetch`
in both tested clients. The verified installation route was a packaged VSIX
inside the existing Codespace. One-click installation in the lightweight GitHub
editor is not established.

## Remaining requirement

The embedding host and every ancestor frame must provide cross-origin isolation
for SharedArrayBuffer. A repository file cannot set the response headers of
github.dev, vscode.dev, or the editor's webview origin. A functioning combination
needs verified host support or a separately engineered Blender runtime that
does not require shared memory. Neither is established by this prototype.
Copilot control of the WebAssembly scene is not implemented.

## Checks

From the repository root: `node --check vscode-extension/extension.js` and
`node vscode-extension/test.cjs`.

References: Microsoft's [web extension guide](https://code.visualstudio.com/api/extension-guides/web-extensions),
[webview guide](https://code.visualstudio.com/api/extension-guides/webview), and
GitHub's [Copilot in Codespaces guide](https://docs.github.com/en/codespaces/reference/using-github-copilot-in-github-codespaces).
