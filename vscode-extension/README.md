# Browser Blender with personal Copilot — experimental

Version 0.2.5 adds official VS Code language model tools for the browser-native
Blender instance. The targeted browser workflow passed live verification on December 12, 2026;
the current record is `validation.json`. Blender executes locally in the browser through
WebAssembly and WebGPU. The existing personal Codespace hosts the editor and
its official Copilot extension; no desktop Blender or VS Code install is needed.

## Start

In the existing personal Codespace's **browser terminal** (Bash), run:

```bash
curl --fail --location --max-time 60 https://raw.githubusercontent.com/bgrubbs1/blender/refs/heads/codex/browser-editor/vscode-extension/blender-browser-editor-0.2.5.vsix --output /tmp/blender-browser-editor-0.2.5.vsix
code --install-extension /tmp/blender-browser-editor-0.2.5.vsix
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
PNG downloads passed on the standalone page in Chromium and Safari. In the
combined Chromium/Copilot editor, **Export PNG** now opens the editor's own
**Images Preview**. Choose **Download** there to save on the Mac. The live
check decoded and downloaded a real 192×108 PNG (15,828 bytes), then opened the
file to verify the rendered cube. This route runs outside the nested app frame.
Safari's combined editor still cannot start this threaded runtime; its footer
now offers **Open standalone**, which passed startup and PNG download on the Mac.
That separate Blender instance does not connect to the editor's Copilot tools.

Render Result metadata is incomplete in this alpha port: `has_data` may be
false and `size` may be 0x0 after rendering. **Export PNG** acquires the actual
render buffer; inspect the PNG's dimensions instead of treating that metadata
as proof of a failed render.

## PNG downloads in the editor

1. Render an image, then choose **Export PNG** in Blender's bottom bar.
2. In the editor's **Images Preview**, choose **Download**. The file goes to
   your device's downloads, not the repository.

Exports use a read-only extension memory filesystem. The latest four PNGs are
retained for the current editor session, at most 16 MB each; older previews can
expire. Reloading the editor clears this memory. Standalone downloads allow up
to 100 MB. Project images are not committed to GitHub or written into the
Codespace checkout by this export route. Invoking the viewport tool still sends
the separately approved canvas image to Copilot.

This uses the current editor's Images Preview action, with a capability check.
It is an internal workbench action, so future editor changes require retesting.
If unavailable, the page reports the failure and keeps its direct PNG link;
use the standalone page to download. No new package dependency is required.

The implementation was checked against actual VS Code source, rather than
repository titles: [image-preview action and arguments](https://github.com/microsoft/vscode/blob/c1c08d4bc39acf595a956a93846b9cd257d466af/src/vs/workbench/contrib/imageCarousel/browser/imageCarousel.contribution.ts),
[host download handler](https://github.com/microsoft/vscode/blob/c1c08d4bc39acf595a956a93846b9cd257d466af/src/vs/workbench/browser/download.ts),
and [frame isolation propagation](https://github.com/microsoft/vscode/blob/c1c08d4bc39acf595a956a93846b9cd257d466af/src/vs/base/common/network.ts).
The `vscode-coi=3` query did not isolate the tested GitHub editor in Safari or
propagate the flag to its webviews. No browser protection was disabled.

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
The external PNG download receipt is now verified in the combined Chromium
editor. Local .blend reimport through that frame remains unverified; the browser
project-store roundtrip is verified.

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
