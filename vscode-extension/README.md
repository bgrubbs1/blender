# Blender inside the repository editor — experimental integration

Version 0.1.4 loads real browser-native Blender in an editor tab beside the
host's official Copilot view. Blender uses Document-Isolation-Policy inside its
own frame, so the editor parent does not need shared memory. The runtime runs
on your device's WebGPU; it is not a streamed desktop.

## Live checks on December 12, 2026

| Check | Result |
| --- | --- |
| VSIX installation and activation in the existing personal Codespace | Passed |
| Real Blender Scripting interface inside the editor | Passed |
| Object movement and Python console | Passed; cube X = 2.0 |
| Official personal Copilot | Responded BROWSER_COPILOT_READY in the earlier client test; its actual Chat pane opens beside Blender |
| Native Save prepares a persistent Download .blend link | Passed |
| Download receipt and downloaded project reimport inside the editor | Unverified: the test browser cannot retrieve embedded blob downloads |
| Copilot directly controls or sees the WebAssembly scene | Not implemented |

No desktop Blender or VS Code installation was required. The existing Codespace
still hosts the editor's extension runtime. Lightweight github.dev alone did not
provide an installable official Copilot Chat extension in the test.

## Package and source

The dependency-free extension entry is `extension.js`. `package.json` declares
**Blender: Open Browser Editor**. The versioned VSIX includes the source and GPL
license and is built with Microsoft's official `@vscode/vsce` packager. This is
an experimental prototype, not a Marketplace release.

Inside a GitHub Codespace, download this repository's versioned VSIX and run
`code --install-extension /tmp/blender-browser-editor-0.1.4.vsix`, then run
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

## Connection map

```mermaid
flowchart LR
  Repo[Repository files] --> Pages[GitHub Pages]
  Pages --> Blender[Browser-native Blender frame]
  VSIX[Repository VSIX] --> Tab[GitHub editor tab]
  Tab --> Blender
  Client[Official personal Copilot client] --> Chat[Editor Chat pane]
  Prompt[User prompt] --> Chat
  Chat -. Copy reviewed Python manually .-> Blender
  Blender --> GPU[Your device WebGPU]
  Blender --> Download[Project download link]
```

There is no automatic scene-control arrow between Copilot and Blender yet.
The earlier desktop MCP bridge targets a different runtime and must not be
presented as controlling this browser instance.
