"""Usage: python3 -m unittest discover -s native/tests -p 'test_*.py'."""
import ast
import contextlib
import io
import json
import os
from pathlib import Path
import re
import tempfile
import traceback
import types
import unittest


class BridgeTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.open_arguments = None

        def save(**kwargs):
            Path(kwargs['filepath']).write_bytes(b'BLENDER-test-fixture')

        def reopen(**kwargs):
            self.open_arguments = kwargs

        functions = [node for node in ast.parse((Path(__file__).parents[1] / 'copilot_bridge.py').read_text()).body
                     if isinstance(node, ast.FunctionDef) and node.name in ('project_path', 'export_png', 'dispatch', 'poll')]
        self.scope = {'os': os, 're': re, 'json': json, 'io': io, 'contextlib': contextlib, 'traceback': traceback,
                      'QUEUE': self.temporary.name, 'PROJECTS': self.temporary.name,
                      'inspect_scene': lambda: {'objects': ['Cube']},
                      'bpy': types.SimpleNamespace(ops=types.SimpleNamespace(wm=types.SimpleNamespace(
                          save_as_mainfile=save, open_mainfile=reopen)))}
        exec(compile(ast.Module(body=functions, type_ignores=[]), '<bridge-tests>', 'exec'), self.scope)

    def call(self, operation, **data):
        return self.scope['dispatch']({'operation': operation, 'input': data})

    def test_paths_and_overwrite(self):
        for name in ('../secret.blend', '/tmp/scene.blend', 'nested/scene.blend', 'scene.txt', '.blend', None):
            with self.assertRaises(ValueError):
                self.scope['project_path'](name)
        result = self.call('save', name='scene.blend')
        self.assertEqual(Path(result['path']).read_bytes(), b'BLENDER-test-fixture')
        with self.assertRaises(ValueError):
            self.call('save', name='scene.blend')
        self.call('save', name='scene.blend', overwrite=True)
        self.call('open', name='scene.blend')
        self.assertFalse(self.open_arguments['load_ui'])
        self.assertFalse(self.open_arguments['use_scripts'])

    def test_png_export_restores_settings_and_uses_displayed_image(self):
        settings = types.SimpleNamespace(file_format='JPEG', color_mode='RGB', color_depth='16')
        scene = types.SimpleNamespace(render=types.SimpleNamespace(image_settings=settings))
        captured = []
        def save_render(path, **kwargs):
            captured.append((settings.file_format, settings.color_mode, settings.color_depth, kwargs['scene']))
            Path(path).write_bytes(b'\x89PNG\r\n\x1a\nfixture')
        image = types.SimpleNamespace(name='Render Result', type='RENDER_RESULT', has_data=False, save_render=save_render)
        self.scope['bpy'].context = types.SimpleNamespace(scene=scene, window_manager=types.SimpleNamespace(windows=[
            types.SimpleNamespace(screen=types.SimpleNamespace(areas=[
                types.SimpleNamespace(type='IMAGE_EDITOR', spaces=types.SimpleNamespace(active=types.SimpleNamespace(image=image)))
            ]))
        ]))
        self.scope['bpy'].data = types.SimpleNamespace(images={})
        result = self.call('export_png')
        self.assertEqual(Path(result['path']).read_bytes()[:8], b'\x89PNG\r\n\x1a\n')
        self.assertEqual(captured, [('PNG', 'RGBA', '8', scene)])
        self.assertEqual((settings.file_format, settings.color_mode, settings.color_depth), ('JPEG', 'RGB', '16'))
        def fail(*args, **kwargs):
            raise RuntimeError('export failed')
        image.save_render = fail
        with self.assertRaisesRegex(RuntimeError, 'export failed'):
            self.call('export_png')
        self.assertEqual((settings.file_format, settings.color_mode, settings.color_depth), ('JPEG', 'RGB', '16'))
        image.type = 'IMAGE'
        with self.assertRaisesRegex(ValueError, 'Render an image'):
            self.call('export_png')

    def test_python_and_queue_errors(self):
        response = self.call('python', code="print('ready'); result={'answer':42}")
        self.assertEqual(response, {'stdout': 'ready\n', 'result': {'answer': 42}})
        with self.assertRaises(ValueError):
            self.call('python', code='x' * 16001)
        with self.assertRaises(ValueError):
            self.call('unexpected')
        Path(self.temporary.name, 'request.json').write_text('{"id":"bad","operation":"python","input":{"code":"raise Exception()"}}')
        self.scope['poll']()
        response = json.loads(Path(self.temporary.name, 'response.json').read_text())
        self.assertFalse(response['ok'])
        self.assertIn('identifier', response['error'])


if __name__ == '__main__':
    unittest.main()
