"""Isolated Blender add-on startup. Usage: blender --factory-startup --python tools/site_mcp/blender_local_startup.py"""
import json
import os
from pathlib import Path
import shutil
import sys

os.environ['DISABLE_TELEMETRY'] = 'true'
os.environ['BLENDERMCP_NO_UPDATE_CHECK'] = '1'

import bpy
import addon_utils

if bpy.app.background:
    raise RuntimeError('This integration requires the native Blender GUI event loop.')

root = Path(__file__).resolve().parents[2]
runtime = root / 'local-vscode/.runtime'
addons = runtime / 'addons'
addons.mkdir(parents=True, exist_ok=True)
shutil.copyfile(root / 'tools/upstream/blender/addon.py', addons / 'personal_blender_mcp.py')
sys.path.insert(0, str(addons))
module = addon_utils.enable('personal_blender_mcp', default_set=False, persistent=False)
if module is None:
    raise RuntimeError('The pinned Blender add-on did not load.')
# Keep add-on registration session-only. No saved preferences entry is needed
# for the loopback server; its optional external integrations remain off.
server = module.BlenderMCPServer(host='127.0.0.1', port=9876)
bpy.types.blendermcp_server = server
server.start()
if not server or not server.running:
    raise RuntimeError('Blender loopback server did not start.')
(runtime / 'started.json').write_text(json.dumps({
    'native_version': bpy.app.version_string,
    'pid': os.getpid(),
    'host': server.host,
    'port': server.port,
    'persistent_addon_install': False,
}, indent=2) + '\n')
print('Local Blender MCP ready on loopback; no persistent add-on installation.', flush=True)
