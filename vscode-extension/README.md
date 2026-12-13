# Blender inside the repository editor — experimental integration

Version 0.1.3 lets the Blender frame supply its own Document-Isolation-Policy.
The editor parent does not need shared memory. A cross-origin embedded probe
passed a shared WebAssembly memory worker roundtrip in the test browser.
Live Blender/editor testing is in progress; see `validation.json` for results.

## Package and source

The dependency-free extension entry is `extension.js`. `package.json` declares
**Blender: Open Browser Editor**. The versioned VSIX includes the source and GPL
license and is built with Microsoft's official `@vscode/vsce` packager. This is
an experimental prototype, not a Marketplace release.

Inside a GitHub Codespace, download this repository's versioned VSIX and run
`code --install-extension /tmp/blender-browser-editor-0.1.3.vsix`, then run
**Blender: Open Browser Editor** from the Command Palette. **Show Copilot** opens
the actual editor Chat view. It does not replace the official client or prove
that an AI model is connected.

Direct installation from a hosted extension URL failed with `Failed to fetch`
in both tested clients. The verified installation route was a packaged VSIX
inside the existing Codespace. One-click installation in the lightweight GitHub
editor is not established.

## Compatibility and AI control

Use a current desktop Chromium browser with WebGPU and Document-Isolation-Policy
(Chromium 137 or later). The scoped service worker supplies strict isolation;
no host security flags or certificate exceptions are needed.

Official personal Copilot was tested in an existing Codespaces web client.
Lightweight github.dev / vscode.dev did not offer an installable official
Copilot Chat extension in that test. A Codespace is still a hosted editor
extension runtime; Blender itself executes in your browser, not on its desktop.

Copilot control of the WebAssembly scene is not implemented. Opening Chat beside
Blender alone does not give Copilot access to the scene, canvas, or Python console.

## Checks

From the repository root: `node --check vscode-extension/extension.js` and
`node vscode-extension/test.cjs`.

References: Microsoft's [web extension guide](https://code.visualstudio.com/api/extension-guides/web-extensions),
[webview guide](https://code.visualstudio.com/api/extension-guides/webview), and
GitHub's [Copilot in Codespaces guide](https://docs.github.com/en/codespaces/reference/using-github-copilot-in-github-codespaces).
