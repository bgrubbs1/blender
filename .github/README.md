<p align="center"><img src="../site/cover.svg" alt="Blender Web" width="100%"></p>

# Blender in the browser

> **Browser-editor integration status:** Real browser-native Blender now loads inside the [repository editor extension](https://github.com/bgrubbs1/blender/tree/codex/browser-editor/vscode-extension), beside official personal Copilot in the existing Codespaces web client. Object movement and Python execution passed. Automatic Copilot scene control is not implemented; embedded download receipt and reimport remain unverified. No desktop Blender or VS Code installation was required.

An experimental Blender 5.3.0 Alpha WebAssembly port, running on your device
with WebGPU. GitHub Pages serves the application files; the browser executes
Blender and draws its native interface.

**[Open Blender](https://bgrubbs1.github.io/blender/native/)** ·
**[Preview guide and limits](https://github.com/bgrubbs1/blender/blob/site-pages/native/README.md)** ·
**[Editable web files](https://github.com/bgrubbs1/blender/tree/codex/browser-editor/native)**

Use a current desktop browser with hardware WebGPU, a mouse, and a keyboard.
After the initial download, choose **Launch Blender**. Blender opens in its native **Scripting** workspace, with the viewport and Python console on the left, text editor in the center, and properties on the right. No Codespace or desktop
installation is needed for this preview. Mobile support is unverified.

## Open, edit, save

- Edit with Blender's normal interface, shortcuts, and Python console.
- Use **File → Save** to prepare a `.blend` download. A **Download .blend** link remains available if the automatic download is suppressed.
- Choose **Open .blend** in the bottom bar to select a saved project, then open
  that file in Blender's file browser. Project bytes stay in browser storage.
- Keep downloaded backups: browser storage can be cleared or evicted.

```mermaid
flowchart LR
  GH[GitHub Pages: static files] --> L[Browser loader]
  L --> B[Blender: WebAssembly and Python]
  Input[Mouse and keyboard] --> B
  B --> GPU[Device GPU through WebGPU]
  GPU --> UI[Blender canvas]
  B <--> Storage[Browser project storage]
  B --> Save[Download .blend]
  Open[Choose local .blend] --> Storage
```

## Verified and experimental

On December 12, 2026, the browser-native build loaded with an Apple Metal
WebGPU adapter. Normal object movement, Python execution, location keyframes,
internal save/reopen, and a downloaded project round trip were tested. The
GitHub Pages deployment also loaded and accepted normal editing commands.

This is an alpha port. Full desktop parity, complex rendering, large scenes,
all add-ons, mobile clients, and every import/export format are not established.
**Copilot is not connected to the WebAssembly runtime.**

## Adjust the website

The web files are in [`native/` on `codex/browser-editor`](https://github.com/bgrubbs1/blender/tree/codex/browser-editor/native):
`index.html` and `preview.css` control presentation; `bootstrap.js` controls
startup and project file handling. The scoped service worker enables strict
memory isolation needed by WebAssembly threads on Pages. Upstream engine files,
source revisions, licenses, and checksums are recorded beside them.

## Optional desktop variants

The `web-app` and `web-copilot` branches retain the earlier native application
and MCP setup. Those variants have their own runtime requirements and do not
automatically connect to this browser-native preview.

- [Local VS Code and Copilot setup](../local-vscode/README.md): native Blender
  backend checks passed; the personal desktop Copilot Chat sign-in check remains
  pending.
- [Earlier streamed editor guide](../WEB-EDITOR.md).
- [Personal Copilot variant](https://github.com/bgrubbs1/blender/tree/web-copilot).

## Source and credit

Browser port by [HeyPuter/blender-wasm](https://github.com/HeyPuter/blender-wasm).
The preview retains upstream runtime binaries and GPL licensing, removes
upstream analytics and external fonts, and adds Pages isolation and portable
project controls. See the [source and artifact record](https://github.com/bgrubbs1/blender/blob/site-pages/native/upstream-artifacts.json).
This is a personal experimental deployment; no Blender Foundation endorsement
is implied. Blender's original source and licenses remain in this repository.
