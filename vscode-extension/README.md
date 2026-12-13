# Browser Blender with personal Copilot — experimental

Version 0.2.2 adds official VS Code language model tools for the browser-native
Blender instance. The targeted browser workflow passed live verification on December 12, 2026;
the current record is `validation.json`. Blender executes locally in the browser through
WebAssembly and WebGPU. The existing personal Codespace hosts the editor and
its official Copilot extension; no desktop Blender or VS Code install is needed.

## Start

In the existing personal Codespace's **browser terminal** (Bash), run:

```bash
curl --fail --location --max-time 60 https://raw.githubusercontent.com/bgrubbs1/blender/refs/heads/codex/browser-editor/vscode-extension/blender-browser-editor-0.2.2.vsix --output /tmp/blender-browser-editor-0.2.2.vsix
code --install-extension /tmp/blender-browser-editor-0.2.2.vsix
```

Reload the editor when prompted. Run **Blender: Open Browser Editor**, choose
**Launch Blender**, then **Connect Copilot** in Blender's bottom bar. **Show
Copilot** opens the real editor Chat pane. Use a current desktop Chromium browser
with WebGPU and Document-Isolation-Policy support.

Mac browser checks: official personal Copilot can inspect the scene, receive
real viewport pixels, create geometry, and save/reopen a project in Chromium.
Safari runs the standalone Blender page, renders and downloads PNGs, but its
editor frame blocks the isolated shared memory required by this runtime. Use
Chromium for the combined Blender/Copilot editor workflow. The extension cannot
enable a browser capability that Safari does not provide in that frame.
PNG downloads were verified on the standalone page in Chromium and Safari.
The editor prepares the PNG and backup link, but an external download receipt
has not been verified from the nested editor frame by the test browser.

Render Result metadata is incomplete in this alpha port: `has_data` may be
false and `size` may be 0x0 after rendering. **Export PNG** acquires the actual
render buffer; inspect the PNG's dimensions instead of treating that metadata
as proof of a failed render.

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
review its proposed code. It runs in a timer, so context-sensitive operators
need an explicit `bpy.context.temp_override` with the appropriate UI region.
Prefer direct data properties, and inspect partial changes after an error. An already-running Python operation cannot be forcibly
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

## Verified workflow

Official personal Copilot inspected Blender, created a test sphere, saved a
119,757-byte project, changed the test object from X=2 to X=9, and reopened the
save with X=2 restored. Save and reopen SHA-256 matched. The file also survived a
full browser/editor reload and reopened in a fresh runtime. Copilot received a
real GPU-frame PNG and described Blender's actual interface. Original Cube,
Light, and Camera objects were retained. The test used per-call approvals. A fresh-chat prompt asking for the test
object's X location selected the browser scene tool and returned 2 without
requiring the prompt to name any tool.

The native and browser-canvas screenshot paths produced uniform images in the
first test; the viewport tool now copies the rendered WebGPU frame before
presentation. An initial `view_selected` context error was recovered through
direct view properties. These checks do not establish complete desktop parity.
The test browser cannot verify an external embedded download receipt or a local
file reimport; the browser project-store roundtrip is verified.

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
