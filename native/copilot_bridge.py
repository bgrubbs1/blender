"""Browser startup: blender --disable-autoexec --python /copilot_bridge.py."""
import bpy
import contextlib
import io
import json
import os
import re
import traceback

QUEUE = '/tmp/copilot-browser'
PROJECTS = '/opfs/home/projects'
os.makedirs(QUEUE, exist_ok=True)
os.makedirs(PROJECTS, exist_ok=True)


def project_path(name):
    if not isinstance(name, str) or not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9 _.-]{0,79}\.blend', name):
        raise ValueError('Use a project filename ending in .blend, without folders.')
    return os.path.join(PROJECTS, name)


def inspect_scene():
    scene = bpy.context.scene
    objects = list(scene.objects)
    return {
        'version': bpy.app.version_string,
        'scene': scene.name,
        'frame': scene.frame_current,
        'filepath': bpy.data.filepath,
        'active': bpy.context.view_layer.objects.active.name if bpy.context.view_layer.objects.active else None,
        'objects': [{
            'name': obj.name, 'type': obj.type,
            'location': list(obj.location), 'rotation_euler': list(obj.rotation_euler),
            'scale': list(obj.scale), 'dimensions': list(obj.dimensions),
            'selected': obj.select_get(),
            'materials': [slot.material.name if slot.material else None for slot in obj.material_slots],
        } for obj in objects[:1000]],
        'object_count': len(objects),
        'truncated': len(objects) > 1000,
    }


def export_png():
    image = None
    for window in bpy.context.window_manager.windows:
        for area in window.screen.areas:
            if area.type == 'IMAGE_EDITOR':
                candidate = area.spaces.active.image
                if candidate and (candidate.has_data or candidate.type == 'RENDER_RESULT'):
                    image = candidate
                    break
        if image:
            break
    if image is None:
        image = bpy.data.images.get('Render Result')
    # Render Result keeps its pixels outside the usual image buffer. has_data
    # can be false even after a successful render; save_render acquires them.
    if image is None or (not image.has_data and image.type != 'RENDER_RESULT'):
        raise ValueError('Render an image or display an image in Blender first.')
    scene = bpy.context.scene
    settings = scene.render.image_settings
    original = (settings.file_format, settings.color_mode, settings.color_depth)
    path = os.path.join(QUEUE, 'export.png')
    try:
        settings.file_format = 'PNG'
        settings.color_mode = 'RGBA'
        settings.color_depth = '8'
        image.save_render(path, scene=scene)
    finally:
        settings.file_format, settings.color_mode, settings.color_depth = original
    name = re.sub(r'[^A-Za-z0-9_.-]', '_', image.name)[:70] or 'image'
    return {'path': path, 'name': name + '.png'}


def dispatch(request):
    operation = request.get('operation')
    data = request.get('input') or {}
    if operation == 'inspect':
        return inspect_scene()
    if operation == 'export_png':
        return export_png()
    if operation == 'screenshot':
        for window in bpy.context.window_manager.windows:
            for area in window.screen.areas:
                area.tag_redraw()
        return {'view': 'Current Blender application canvas'}
    if operation == 'projects':
        return {'projects': [{'name': name, 'bytes': os.path.getsize(project_path(name))}
                             for name in sorted(os.listdir(PROJECTS))
                             if re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9 _.-]{0,79}\.blend', name)][:200]}
    if operation == 'python':
        code = data.get('code')
        if not isinstance(code, str) or not 0 < len(code) <= 16000:
            raise ValueError('Python code must contain 1 to 16000 characters.')
        namespace = {'bpy': bpy, '__name__': '__copilot_browser__'}
        output = io.StringIO()
        with contextlib.redirect_stdout(output), contextlib.redirect_stderr(output):
            exec(compile(code, '<copilot-browser>', 'exec'), namespace)
        result = namespace.get('result')
        json.dumps(result, allow_nan=False)
        return {'stdout': output.getvalue()[-8000:], 'result': result}
    if operation == 'save':
        path = project_path(data.get('name'))
        if os.path.exists(path) and data.get('overwrite') is not True:
            raise ValueError('That project exists. Choose another name or explicitly allow overwrite.')
        bpy.ops.wm.save_as_mainfile(filepath=path, check_existing=False, compress=True)
        return {'name': data['name'], 'path': path, 'bytes': os.path.getsize(path)}
    if operation == 'open':
        path = project_path(data.get('name'))
        if not os.path.isfile(path):
            raise ValueError('Saved project not found. List browser projects first.')
        bpy.ops.wm.open_mainfile(filepath=path, load_ui=False, use_scripts=False)
        return {'name': data['name'], 'path': path, 'scene': inspect_scene()}
    raise ValueError('Unknown browser Blender operation.')


def poll():
    path = os.path.join(QUEUE, 'request.json')
    if not os.path.exists(path):
        return 0.1
    request = {}
    try:
        with open(path, encoding='utf-8') as handle:
            request = json.load(handle)
        os.unlink(path)
        if not re.fullmatch(r'[a-f0-9-]{36}', request.get('id', '')):
            raise ValueError('Invalid request identifier.')
        response = {'id': request['id'], 'ok': True, 'result': dispatch(request)}
        encoded = json.dumps(response, allow_nan=False)
        if len(encoded) > 250000:
            raise ValueError('Result is too large. Return a smaller JSON result.')
    except Exception as error:
        encoded = json.dumps({'id': request.get('id'), 'ok': False,
                              'error': str(error)[:2000], 'traceback': traceback.format_exc()[-6000:]})
    temporary = os.path.join(QUEUE, 'response.tmp')
    with open(temporary, 'w', encoding='utf-8') as handle:
        handle.write(encoded)
    os.replace(temporary, os.path.join(QUEUE, 'response.json'))
    return 0.1


if bpy.context.window and 'Scripting' in bpy.data.workspaces:
    bpy.context.window.workspace = bpy.data.workspaces['Scripting']
bpy.app.timers.register(poll, first_interval=0.1, persistent=True)
with open(os.path.join(QUEUE, 'ready.json'), 'w', encoding='utf-8') as handle:
    json.dump({'ready': True}, handle)
