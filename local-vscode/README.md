# Local VS Code and Blender

This optional path runs native Blender and its MCP server on the same computer as VS Code. It uses the official GitHub Copilot extension. It does not require a cloud development workspace or a Docker runtime.

![Local VS Code, Copilot and Blender connections](../customize/images/copilot-blender-local.png)

## Verified scope

On December 12, 2026, the local native/MCP path passed on Windows 11 with Blender 5.1.1, Python 3.12 and MCP 1.27.0:

- Five local tools were discovered: `get_addon_status`, `disable_telemetry`, `get_scene_info`, `execute_blender_code` and `look`.
- A synthetic cube moved to X=0.25 and its position was read back through MCP.
- The native `.blend` file was saved and independently reopened; position and 2×2×2 dimensions matched.
- A 128×128 PNG was rendered and an MCP preview image returned.
- The existing script safe mode remained enabled; the add-on listened on `127.0.0.1:9876`.

**The new local Copilot Chat round trip is not yet verified.** The official extension is present, but completing the personal GitHub sign-in and a normally approved Chat tool call is still required. Native MCP acceptance is separate from model/client acceptance. See [verification.json](verification.json).

## Use this path

Use a checkout containing this folder and the pinned `tools/upstream/blender` source. Existing Python must provide `mcp` and `httpx`; these helpers do not install software or activate another service. The environment above was tested; other installations need their own check.

From the repository root, check the existing Python packages:

```powershell
python -c "import mcp, httpx; print('MCP dependencies available')"
```

Start a separate blank native Blender session with the session-only add-on. Set the executable path to the installed version; this is the path used by the tested Windows installation:

```powershell
$blenderExe = 'C:\Program Files\Blender Foundation\Blender 5.1\blender.exe'
& $blenderExe --factory-startup --python '.\tools\site_mcp\blender_local_startup.py'
```

The helper copies the pinned add-on into this folder's ignored `.runtime/` directory. It registers the add-on for that Blender process without installing it into the normal add-on profile or saving a preferences entry. Keep the native Blender GUI running: its event loop processes tool requests. Background-only Blender is not supported by this add-on.

Open **this `local-vscode` folder** in desktop VS Code. Its [.vscode/mcp.json](.vscode/mcp.json) starts the local stdio server using the `python` on PATH. Trust only the intended checkout, install/use the official GitHub Copilot extension, and sign in through its normal GitHub flow. Authenticate each computer separately. No credentials belong in repository files.

Start a Copilot session, inspect the `creative-blender` server and use normal tool approvals. First ask for `get_addon_status` and a read-only scene inspection. Then test a small synthetic edit, approve the specific call, and read back the result. A tool list or a plausible chat answer alone does not verify an edit.

The repository's rules remain in [.github/copilot-instructions.md](../.github/copilot-instructions.md), with the [Blender editing skill](../.github/skills/blender-scene-edit/SKILL.md). They guide behavior; permissions and native capabilities determine execution.

## Files and hosting

- MCP command: [.vscode/mcp.json](.vscode/mcp.json).
- Local server wrapper: [blender_local_server.py](../tools/site_mcp/blender_local_server.py).
- Session-only native add-on startup: [blender_local_startup.py](../tools/site_mcp/blender_local_startup.py).
- Project masters and exports need an explicit chosen save location and backup. `.runtime/` and local generated files are ignored by Git.
- This path uses the **native Blender window**. A browser GUI needs a separate execution/streaming host; a static GitHub Pages page cannot run Blender. The existing [browser prototype](../BROWSER-WORKSPACE.md) is a separate optional path and is not a prerequisite here.
- Copilot's model reasoning uses GitHub's service; Blender computation and the stdio/loopback tools in this path run locally. Signing into Copilot does not provide app hosting.

The diagram shows the logical request and response flow. It does not certify every Blender feature, a browser host, another editor or another machine.
