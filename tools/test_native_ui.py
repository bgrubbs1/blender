"""Usage: python -m unittest discover -s tools -p test_native_ui.py"""
import importlib.util
from html.parser import HTMLParser
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('native_ui_install', ROOT / 'web-ui/install.py')
installer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(installer)


class NativeUITests(unittest.TestCase):
    def test_install_keeps_native_client_and_is_repeatable(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            original = '<html><body><div id="root">Native app</div><script src="native.js"></script></body></html>'
            (root / 'index.html').write_text(original)
            with patch.dict('os.environ', {'CREATIVE_ASSISTANT_URL': ''}):
                installer.install(root, ROOT / 'web-ui')
                once = (root / 'index.html').read_text()
                installer.install(root, ROOT / 'web-ui')
            self.assertEqual(once, (root / 'index.html').read_text())
            self.assertEqual(once.count(installer.MARKER), 1)
            self.assertIn('<script src="native.js"></script>', once)
            self.assertEqual(once.split(installer.MARKER)[0], original.split('</body>')[0])
            self.assertEqual(json.loads((root / 'native-assistant.json').read_text()), {'assistant_url': ''})

    def test_unknown_native_client_is_not_overwritten(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'index.html').write_text('unexpected')
            with self.assertRaises(ValueError):
                installer.install(root, ROOT / 'web-ui')
            self.assertEqual((root / 'index.html').read_text(), 'unexpected')

    def test_assistant_urls_do_not_embed_credentials_or_bypass_tls(self):
        for value in ('https://name:secret@host.test', 'http://remote.test',
                      'https://host.test/?token=secret', 'https://host.test/#secret',
                      'javascript:alert(1)', 'https://host.test:bad', 'https://host.test:0'):
            with self.subTest(value=value), self.assertRaises(ValueError):
                installer.assistant_url(value)
        for value in ('', 'https://assistant.internal/', 'http://localhost:3001/'):
            self.assertEqual(installer.assistant_url(value), value)


class EntryElements(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.elements = []
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        self.elements.append((tag, dict(attrs)))


class NativeEntryTests(unittest.TestCase):
    def setUp(self):
        spec = importlib.util.spec_from_file_location('native_entry', ROOT / 'tools/native_entry.py')
        self.entry = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.entry)

    def test_default_does_not_navigate_to_an_unready_private_editor(self):
        html = self.entry.render_entry('Blender', 'https://editor.test/', resume='https://session.test/')
        main = next(attrs for tag, attrs in EntryElements(html).elements if tag == 'main')
        self.assertEqual(main['data-auto-open'], 'false')

    def test_session_can_be_started_before_opening_the_editor(self):
        html = self.entry.render_entry('Blender', 'https://editor.test/', resume='https://session.test/')
        links = [attrs['href'] for tag, attrs in EntryElements(html).elements if tag == 'a']
        self.assertLess(links.index('https://session.test/'), links.index('https://editor.test/'))

    def test_automatic_navigation_remains_an_explicit_option(self):
        html = self.entry.render_entry('Blender', 'https://editor.test/', manual=False)
        main = next(attrs for tag, attrs in EntryElements(html).elements if tag == 'main')
        self.assertEqual(main['data-auto-open'], 'true')


if __name__ == '__main__':
    unittest.main()
