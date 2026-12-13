# Browser Blender with personal Copilot — experimental

Version 0.2.2 adds official VS Code language model tools for the browser-native
Blender instance. Live integration verification is in progress; the current
record is `validation.json`. Blender executes locally in the browser through
WebAssembly and WebGPU. The existing personal Codespace hosts the editor and
its official Copilot extension; no desktop Blender or VS Code install is needed.

## Start

Install this repository's `blender-browser-editor-0.2.2.vsix` in the existing
personal Codespace with `code --install-extension /tmp/blender-browser-editor-0.2.2.vsix`.
Reload the editor when prompted. Run **Blender: Open Browser Editor**, choose
**Launch Blender**, then **Connect Copilot** in Blender's bottom bar. **Show
Copilot** opens the real editor Chat pane. Use a current desktop Chromium browser
with WebGPU and Document-Isolation-Policy support.

## Tools

| Chat reference | Purpose |
| --- | --- |
| `#browserBlenderScene` | Read real scene objects and transforms |
| `#browserBlenderView` | Send the actual Blender canvas image to Copilot |
| `#browserBlenderPython` | Run approved Python with bpy in browser Blender |
| `#browserBlenderProjects` | List saved browser projects |
| `#browserBlenderSave` | Save a named .blend, with file size and SHA-256 |
| `#browserBlenderOpen` | Reopen a saved .blend with project scripts disabled |

Example prompt: "Use the browser Blender tools to inspect the scene, add a
red cube, take a viewport image, and save it as my-scene.blend."

These tools target this browser's scene. The older desktop MCP bridge controls
a separate runtime. Copilot uses its official personal sign-in and normal tool
confirmation flow. Python has access to bpy and the runtime's browser files;
review its proposed code. An already-running Python operation cannot be forcibly
stopped by cancelling the chat request. A timed-out request requires inspection
before retrying.

## Project files

Named tool saves go into `/opfs/home/projects/` in the browser runtime. Normal
native Save also retains a timestamped project copy and provides a persistent
**Download .blend** backup link. **Saved projects** opens Blender's file browser
at that directory. Opening through the tool keeps the current UI layout and
disables embedded project scripts. Browser storage can be evicted; downloaded
backups remain necessary. Nothing automatically commits project files to GitHub
or uploads them to the Codespace.

## Connection and customization

```mermaid
flowchart LR
  Prompt[User prompt] --> Copilot[Official personal Copilot]
  Copilot --> Tools[VS Code extension tools]
  Tools --> Frame[Authenticated browser frame messages]
  Frame --> Queue[Browser virtual filesystem queue]
  Queue --> Python[Blender Python timer and bpy]
  Python --> Scene[Actual browser Blender scene]
  Scene --> Image[Canvas PNG and scene results]
  Image --> Copilot
  Python <--> Files[Browser .blend project storage]
```

`extension.js` and `package.json` define Copilot's tools. `native/copilot-bridge.mjs`
handles the frame connection and queue. `native/gpu-capture.mjs` copies
the actual WebGPU frame for the canvas image. `native/copilot_bridge.py`
implements bpy operations. `native/bootstrap.js` starts them. The startup page
and presentation remain `native/index.html` and `preview.css`. Run
`python3 native/tools/prepare.py` after edits to update cache keys and checksums.

Use repository Copilot instructions and prompt files to guide modeling style,
units, naming, and verification. Instructions guide the model; actual access is
controlled by the extension and the per-session **Connect Copilot** button.
Scene data, chosen code results, and screenshots are sent to Copilot only through
invoked tools after connection. Disconnect disables new calls. The app exposes
no network listener and requires no external API key.

## Checks

From the repository root:

- `node vscode-extension/test.cjs`
- `node native/tests/bridge.test.mjs`
- `node native/tests/gpu-capture.test.mjs`
- `node native/tests/isolation.test.cjs`
- `python3 -m unittest discover -s native/tests -p 'test_*.py'`

The source and GPL license ship in the VSIX. This is an experimental repository
package, not a Marketplace release. Lightweight github.dev alone did not provide
an installable official Copilot Chat extension in the earlier test.

References: [official tool API](https://code.visualstudio.com/api/extension-guides/ai/tools),
[webviews](https://code.visualstudio.com/api/extension-guides/webview), and
[Copilot in Codespaces](https://docs.github.com/en/codespaces/reference/using-github-copilot-in-github-codespaces).
