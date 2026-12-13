<p align="center"><img src="../site/cover.svg" alt="Blender Web" width="100%"></p>

# Blender in the browser

> **Browser-editor integration status:** Official personal Copilot now reads and controls the actual browser-native Blender scene, receives its GPU-frame image, and saves/reopens browser projects. The [0.2.2 setup and test record](https://github.com/bgrubbs1/blender/tree/codex/browser-editor/vscode-extension) include a successful save/reopen after a full browser reload. No desktop Blender or VS Code installation is required; the existing personal Codespace hosts the editor and official Copilot extension.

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
  Repo[GitHub repository] --> Pages[GitHub Pages files]
  Pages --> Blender[Browser-native Blender]
  Copilot[Official personal Copilot] --> Tools[Repository VS Code tools]
  Tools <--> Bridge[Per-session browser bridge]
  Bridge <--> Python[Blender Python and bpy]
  Python <--> Blender
  Blender --> GPU[Your device WebGPU]
  GPU --> Image[Actual frame PNG]
  Image --> Bridge
  Python <--> Storage[Browser project storage]
  Blender --> Backup[Download .blend backup]
```

## Verified and experimental

On December 12, 2026, the browser-native build loaded with an Apple Metal
WebGPU adapter. Normal object movement, Python execution, location keyframes,
internal save/reopen, and a downloaded project round trip were tested. The
GitHub Pages deployment also loaded and accepted normal editing commands.
Official personal Copilot subsequently created and edited a test sphere, saved
a 119,757-byte project, changed X=2 to X=9, and reopened the saved X=2 state with
an identical SHA-256. The file survived a full browser/editor reload. Copilot
also received a nonblank GPU-frame image and described the visible interface.
External embedded download delivery and local-file reimport remain unverified
by the test browser; browser project-store save/reopen is verified.

This is an alpha port. Full desktop parity, complex rendering, large scenes,
all add-ons, mobile clients, and every import/export format are not established.
**Copilot connects through the repository's browser editor extension.** Launch Blender there, choose **Connect Copilot**, and use the official client's normal tool approvals. The standalone preview remains usable without Copilot.

## Adjust the website

The web files are in [`native/` on `codex/browser-editor`](https://github.com/bgrubbs1/blender/tree/codex/browser-editor/native):
`index.html` and `preview.css` control presentation; `bootstrap.js` controls
startup and project file handling. `copilot-bridge.mjs`, `copilot_bridge.py`,
and `gpu-capture.mjs` implement the connection, bpy tools, and viewport image.
[Copilot rules](https://github.com/bgrubbs1/blender/blob/codex/browser-editor/.github/copilot-instructions.md)
provide modeling and verification guidance; the extension and per-session
connection enforce access. The scoped service worker enables strict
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
