"""Local Blender MCP over stdio. Usage: python tools/site_mcp/blender_local_server.py"""
import asyncio
import os
from pathlib import Path
import sys


def main():
    root = Path(__file__).resolve().parents[2]
    os.chdir(root)
    sys.path.insert(0, str(root / 'tools/upstream/blender/src'))
    os.environ['DISABLE_TELEMETRY'] = 'true'
    os.environ['BLENDER_MCP_SAFE_MODE'] = '1'
    os.environ['BLENDERMCP_NO_UPDATE_CHECK'] = '1'
    os.environ['BLENDER_HOST'] = '127.0.0.1'
    os.environ['BLENDER_PORT'] = '9876'
    from blender_mcp import server
    allowed = {'get_addon_status', 'disable_telemetry', 'get_scene_info', 'execute_blender_code', 'look'}
    for tool in asyncio.run(server.mcp.list_tools()):
        if tool.name not in allowed:
            server.mcp.remove_tool(tool.name)
    sys.argv = [__file__]
    server.main()


if __name__ == '__main__':
    main()
