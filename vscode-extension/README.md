# Blender inside the repository editor — integration test

This extension opens the existing browser-native Blender build in a VS Code
editor panel. It runs in the browser's extension host, contains no Node.js
dependencies, and does not install Blender on the visitor's PC.

Open the Command Palette and run **Developer: Install Extension From Location…**
with `https://bgrubbs1.github.io/blender/vscode-extension/`, then run
**Blender: Open Browser Editor**. For threaded WebAssembly, the editor and its
webviews must support isolated memory. The footer reports that capability.

## Current compatibility findings

The live `github.dev` / `vscode.dev` editor rejects the official
`GitHub.copilot-chat` extension with: "not available in Visual Studio Code for
the Web platform." An empty Chat pane is not a functioning Copilot session.
This extension does not replace or imitate the official Copilot client.

GitHub documents Copilot support in the Codespaces web client, which provides a
remote extension host. That is a separate runtime requirement, even when no
desktop software is installed on the visitor's PC. No public claim of a tested
Blender-plus-Copilot workspace is made until both parts pass live checks.

## Edit and test

Change `extension.js` for the editor panel and `../native/` for the Blender web
application. Existing upstream licenses remain in `../native/COPYING`.
Local syntax check: `node --check vscode-extension/extension.js`.

Browser-only editor development is documented in Microsoft's
[Web Extensions guide](https://code.visualstudio.com/api/extension-guides/web-extensions).
