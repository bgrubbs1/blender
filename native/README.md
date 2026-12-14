# Blender in your browser — experimental preview

This preview executes Blender 5.3.0 Alpha as WebAssembly on the visitor's device,
with a WebGPU graphics backend. GitHub Pages serves static files. It does not
start a Codespace, stream a remote desktop, or require a Blender desktop install.

Open `https://bgrubbs1.github.io/blender/native/` in a current desktop browser
with hardware WebGPU. Allow the initial download, then choose **Launch Blender**.
A mouse and keyboard are recommended. Safari/iOS 27 or later is required for WebAssembly Promise Integration; the page also checks isolated shared memory and a real WebGPU adapter before downloading the large runtime. Physical iPhone operation remains under verification.

Blender opens in its native **Scripting** workspace: the 3D view and Python
console are on the left, the text editor is in the center, and the scene and
properties panels are on the right. Switch workspaces using Blender's normal
tabs. This startup layout was visually checked in the browser on December 12,
2026.

## Files you can adjust

| File | Purpose |
| --- | --- |
| `index.html`, `preview.css` | Startup page and presentation |
| `bootstrap.js` | Browser checks and startup |
| `coi-serviceworker.js` | Strict memory isolation for WebAssembly threads |
| `copilot-bridge.mjs` | Per-session editor connection and tool queue |
| `copilot_bridge.py` | Scene inspection, approved bpy code, and named project operations |
| `gpu-capture.mjs` | Capture rendered WebGPU pixels for Copilot |
| `shader-compat.mjs` | Preserve scalar boolean shader types through WebKit's Metal compiler |
| `assets/` | Upstream compiled loader and styles |
| `blender.js`, `blender.wasm.zst` | Compiled Blender runtime |
| `assets.tar.zst` | Python, Blender scripts, fonts, and startup resources |
| `upstream-artifacts.json` | Download identity, source revisions, and checksums |

After editing web files, run `python3 native/tools/prepare.py` from the site
root before publishing. It versions startup script/style URLs and refreshes
checksums so browser caches cannot combine old startup code with the new page.

Local check, with Python 3: `python3 native/tools/serve.py` from the site
root, then visit `http://127.0.0.1:8187/native/`. This loopback-only server sends
strict isolation headers on documents and worker scripts. Pages uses the scoped
service worker to add the same policies; no external server is introduced. Document-Isolation-Policy also lets a supporting
browser isolate the app inside a non-isolated editor frame. No browser security
protections are disabled. Chromium 137 or later supports this policy.

## Saving and limits

Use Blender's save command to download a `.blend` file. This deployment selects
the port's download path on all browsers and keeps a **Download .blend** link
available after saving if the automatic download is suppressed. Browser storage can be cleared or
evicted; keep downloaded project backups. This is an alpha port, not a promise
of desktop feature parity. Large scenes, rendering, add-ons, file access,
animation, and import/export need separate compatibility testing.

For rendered images, choose **Export PNG** in the browser toolbar. It exports
the image displayed in an Image Editor, or the latest Render Result when no
image is displayed. In the combined Copilot editor, it opens **Images Preview**;
choose that preview's **Download** button to save on your device. The live Mac
Chromium test produced a valid 192×108 PNG through this route. In standalone
Blender, the button downloads directly. A **Download PNG** link remains available for a manual click
if the browser blocks the automatic download. Safari may ask permission to
download. PNG export uses 8-bit RGBA and restores the scene's output settings.
Blender's native Image → Save As still writes to its internal browser filesystem;
use **Export PNG** to get a local copy. The toolbar reserves its own space below
the canvas, including when controls wrap onto additional rows.

To bring a saved project back, choose **Open .blend** in the small bottom bar,
select a local project, then select that project in Blender's file browser.
The file is copied into browser storage and is not uploaded to a server.

Copilot connects through the [repository's browser editor extension](../vscode-extension/README.md).
Launch the app in that editor and choose **Connect Copilot** in the bottom bar.
The official personal Copilot client can then inspect the scene, receive an
actual GPU-frame image, run approved bpy Python, and save or reopen named browser
projects. **Disconnect Copilot** disables new calls. The earlier desktop MCP
bridge targets a different runtime.
The standalone page shows **Copilot setup**; the connection button appears only
inside the official editor's Blender tab. Signing into GitHub Pages does not
provide a Copilot client or connect an unrelated Blender tab.

Named tool saves live in `/opfs/home/projects/`. Native Save also keeps a
separate timestamped project copy there. **Saved projects** opens this directory
in Blender. No project file is automatically committed to GitHub or uploaded to
the Codespace. Invoked Copilot tools send their scene results and requested
images to the official Copilot client. This page includes no model API key,
standalone chat client, telemetry, or remote project storage.

## Upstream source and license

Port by [HeyPuter/blender-wasm](https://github.com/HeyPuter/blender-wasm), using
release `1.0.0`, asset `blender8-1.tar.gz` (uploaded October 20, 2026).
The published build harness at
[`e73ddff`](https://github.com/HeyPuter/blender-wasm/tree/e73ddff77079dc96b2a7af6e7b843a7ecfbbb11a)
pins the Blender fork at
[`fe16888`](https://github.com/HeyPuter/blender/tree/fe16888d9e1e5eee3070535a221dd9ae2d671a77).
Follow that harness's Makefile and scripts to rebuild the runtime. The release
reports build hash `b6031d3d41c3` at runtime; it does not match that source pin.
The packed runtime removes the binary's custom `name` section (debug labels)
and changes the pinned shared-memory import's initial minimum from 1 GiB to
256 MiB. Its 4 GiB maximum, memory growth, executable instructions and data
sections are unchanged; tests compare every section and bundled resource. The upstream
compressed binary remains here for provenance and repeatable packing.
`runtime-manifest.json` records the original and stripped hashes. The generated
JavaScript preloads eight workers instead of 32; its existing dynamic worker
allocation remains enabled.

## GitHub Pages chunk cache

The runtime is served from this repository's Pages site. No application server,
desktop installation or external asset CDN is required. `runtime/` contains
49 independently gzip-compressed chunks, each representing at most 4 MiB of
decoded data. `asset-loader.mjs` verifies SHA-256 before use, streams the WASM
chunks into one compiled module, and loads Python/resources on demand from an
indexed archive. It retains at most two decoded resource chunks (8 MiB), plus
the file currently requested. Compressed chunks use the browser's CacheStorage;
quota failure falls back to bounded downloads. Project saves remain in their
existing storage and are not part of this runtime cache.

Repack with `python3 native/tools/pack_runtime.py`, then refresh cache keys with
`python3 native/tools/prepare.py`. The packer requires Python 3.14+ with
`compression.zstd`. It does not recompile Blender or remove executable instructions.

This reduces retained loader buffers, startup worker instantiations and the
initial shared heap. The heap starts at 256 MiB and can grow toward its existing
4 GiB maximum; this is not a 256 MiB total process-memory limit. The complete
packed runtime and resources occupy about 74 MB compressed, with resources
loaded on demand. Smaller startup memory does not establish iPhone stability.
Safari can still hit engine/device limits while compiling or rendering this
experimental build. GitHub editor frame isolation is a separate requirement;
cached files do not change the parent editor's response headers.

## Browser graphics compatibility

The WebKit Metal compiler can reject EEVEE shaders when a boolean `select`
operand includes a bitwise boolean expression. `shader-compat.mjs` makes the
two selected values explicitly `bool` only when their scalar boolean types
can be established. Numeric, vector and unresolved expressions retain their
original source. This preserves the operation and rendering features; it does
not switch render engines or reduce scene quality. A Mac Safari 27.2 local
test completed a 96×96 EEVEE render and exported a valid PNG with no captured
WebGPU errors. Hosted results are recorded separately in
[graphics verification](verification/browser-graphics-validation.json).

Firefox's duplicate viewport geometry remains unresolved in this build.
The full native WebGPU build from
[GGlukyy/blender-wasm](https://github.com/GGlukyy/blender-wasm) drew the default
cube and grid correctly in a local Firefox comparison, but its EEVEE test
stalled on a black canvas. It has not replaced this runtime. Its smaller mobile
build also excludes features and is not used as a substitute. Neither that
comparison nor desktop responsive testing establishes physical phone support.

Research: the upstream [async asset-provider hooks](https://github.com/HeyPuter/blender-wasm/blob/master/demo/provider-fs.js)
already await file reads, allowing resources to load on demand. The upstream
[Emscripten worker code](https://github.com/emscripten-core/emscripten/blob/main/src/lib/libpthread.js)
has dynamic worker creation. Streaming compilation and native gzip decompression
use [WebAssembly.compileStreaming](https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/compileStreaming_static)
and [DecompressionStream](https://developer.mozilla.org/en-US/docs/Web/API/DecompressionStream).
The [WebKit iOS report](https://bugs.webkit.org/show_bug.cgi?id=314551)
describes repeat crashes with large multithreaded modules; it is corroborating
evidence, not a diagnosis of any particular phone.

The [chunk-cache verification record](verification/chunk-cache-validation.json)
records live GitHub Pages startup in Mac Safari and the personal Chromium
Copilot editor, cached relaunches, actual PNG downloads, and the Copilot
save/change/reopen/inspect/view roundtrip. Both PNGs decoded at 192×108 and passed
CRC and RGBA scanline checks. Direct `open_mainfile` from Safari's Python console
loaded the project, but subsequent keyboard/window input did not recover in the
test; that path remains unresolved. The Copilot project tools completed their
roundtrip. Neither these Mac tests nor chunk caching establish iPhone stability
or fix Safari's non-isolated GitHub parent frames.

The port's GPL license is included as `COPYING`; Blender and bundled components
retain their upstream licenses and notices. Changes here remove external fonts
and analytics, retain upstream attribution, and add scoped Pages isolation.
No Blender Foundation endorsement is implied.

The embedded isolation approach was informed by the public
[WordPress Playground service worker](https://github.com/WordPress/wordpress-playground/blob/trunk/packages/playground/remote/service-worker.ts)
and Chrome's [Document Isolation Policy documentation](https://developer.chrome.com/blog/document-isolation-policy).
This deployment uses strict `isolate-and-require-corp` with self-hosted resources;
it does not copy Playground's runtime or credentialless request behavior.

## Browser portability verification

[The compact-runtime record](verification/compact-runtime-validation.json)
distinguishes local checks from hosted checks. Firefox's apostrophe quick-find
shortcut is suppressed only when the app canvas has focus, so quoted Python
works without opening the browser search bar. Mac Firefox saved and reopened a
two-keyframe animation, read back X=2 at frame 1 and X=5 at frame 24, allocated
a 300 MiB Python buffer, and downloaded an EEVEE PNG using the smaller heap.
The live Pages Firefox build also allocated 300 MiB and exported an EEVEE PNG.
In the official personal Chromium Copilot editor, all six tool types ran, the
saved sphere restored X=2 after an X=9 mutation, an actual canvas image returned
to Copilot, and Images Preview downloaded a valid 192×108 Workbench PNG.
On a local strict-header origin, Mac Safari rendered with Workbench, saved and
reopened a project with X=3 restored after an X=9 mutation, and downloaded a
96×96 PNG. Hosted Safari startup succeeded, but its combined save/EEVEE command
stalled and its next reload stayed at memory preparation. This failure remains
unresolved; the local Workbench pass does not establish hosted EEVEE support.
The Firefox viewport still shows duplicated grid/geometry artifacts in this
upstream alpha port. Missing browser APIs, unsupported add-ons and desktop-only
features cannot be supplied by caching. No all-browser or full desktop parity
claim is made. Physical iPhone and Android tests remain outstanding.

## Verification on December 12, 2026

The preview was tested in a desktop browser using an Apple Metal WebGPU adapter,
served from a plain Python HTTP server without special response headers:

- Actual Blender interface loaded through the scoped isolation worker.
- Moving the cube with normal Blender keys produced X = 2.0.
- Python console created location keyframes at frames 1 and 24.
- Saving and reopening `/opfs/home/browser-native-test.blend` restored the scene;
  frame 1 evaluated to X = 2.0 and frame 24 to X = 4.0.
- The normal File → Save command downloaded a 98,465-byte `.blend` project.
- **Open .blend** brought that downloaded project back through Blender's file
  browser and restored its original scene after a deliberate position change.
- The deployed GitHub Pages copy also passed normal editing, project download,
  and reimport; reopening restored X = 2 after a further deliberate move.

The browser editor integration also passed live checks with official personal
Copilot: scene inspection, approved Python geometry creation and edits, save,
reopen, and an actual viewport PNG. A 119,757-byte project restored the test
object from X=9 to the saved X=2. Its SHA-256 matched before and after reopening,
and the file survived a full browser/editor reload. The GPU capture path was
verified by Copilot describing the visible interface. See
[the editor test record](../vscode-extension/validation.json).

An external PNG receipt is verified through the Chromium editor's Images
Preview. Local .blend reimport through that editor frame remains unverified.
Browser project-store persistence and reopening are verified. Safari runs the
standalone app and downloads PNGs, but its nonisolated editor frames cannot run
this threaded build. **Open standalone** provides the tested Safari opening
path; Copilot tools stay disconnected in that separate instance. Phone support,
complex rendering, large scenes, and full desktop feature parity remain unverified.

## Safari startup correction — December 13, 2026

The original build failed in Safari 27.2 with `GLSL 4.30 is not supported`, then `Blender quit`. Wink reported OpenGL 3.2. The browser bootstrap now selects Mesa's OpenGL 4.3 and GLSL 430 parser profiles, matching this Blender build's startup shaders. Actual WebGPU device limits, feature queries and validation remain in place; this adjustment does not establish complete OpenGL or desktop Blender feature parity.

The local candidate and published site rendered Blender's real Scripting workspace in desktop Safari and Chromium. A Python console edit, new .blend save, unsaved position change and reopen restored the cube to X=2.0. An iOS 27 Simulator had no WebGPU adapter, so it cannot prove physical iPhone rendering. The updated page rejects that case before downloading the runtime.

`startup.mjs` enables file controls and starts the Copilot bridge only after runtime initialization and a real first-frame message. Native exits, shader failures, aborts, script errors, 15-second browser-memory setup deadlines and a bounded three-minute native startup deadline now show an error and Reload Blender; project storage is not cleared. The renderer compatibility change leaves the WebAssembly binary unchanged.

Regression checks: `node native/tests/startup.test.mjs` and the existing native, Python and extension checks. See [startup verification](verification/safari-startup-20261213.json).
