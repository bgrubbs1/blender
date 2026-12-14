"""Usage: python3 native/tools/prepare.py after editing the web files."""
import hashlib
import json
import re
from pathlib import Path

root = Path(__file__).resolve().parents[1]
page = root / 'index.html'
startup = root / 'bootstrap.js'
caller = root / 'copilot-bridge.mjs'
module = caller.read_text()
version = hashlib.sha256((root / 'gpu-capture.mjs').read_bytes()).hexdigest()[:16]
module, count = re.subn(r'\./gpu-capture\.mjs(?:\?v=[a-f0-9]+)?', f'./gpu-capture.mjs?v={version}', module)
if count != 1:
    raise ValueError(f'Expected one gpu-capture.mjs reference, found {count}')
caller.write_text(module)
script = startup.read_text()
loader = root / 'assets/index-H44TIe2s.js'
version = hashlib.sha256((root / 'asset-loader.mjs').read_bytes()).hexdigest()[:16]
text, count = re.subn(r'\.\./asset-loader\.mjs(?:\?v=[a-f0-9]+)?', f'../asset-loader.mjs?v={version}', loader.read_text())
if count != 1:
    raise ValueError(f'Expected one asset-loader.mjs reference, found {count}')
runtime_version = hashlib.sha256((root / 'blender.js').read_bytes()).hexdigest()[:16]
text, count = re.subn(r'A.src="blender\.js(?:\?v=[a-f0-9]+)?"', f'A.src="blender.js?v={runtime_version}"', text)
if count != 1:
    raise ValueError(f'Expected one blender.js reference, found {count}')
loader.write_text(text)
for name in ('copilot-bridge.mjs', 'copilot_bridge.py', 'startup.mjs', 'shader-compat.mjs', 'assets/index-H44TIe2s.js'):
    version = hashlib.sha256((root / name).read_bytes()).hexdigest()[:16]
    script, count = re.subn(r'\./' + re.escape(name) + r'(?:\?v=[a-f0-9]+)?', f'./{name}?v={version}', script)
    if count != 1:
        raise ValueError(f'Expected one {name} reference, found {count}')
startup.write_text(script)
html = page.read_text()
for name in ('bootstrap.js', 'preview.css'):
    version = hashlib.sha256((root / name).read_bytes()).hexdigest()[:16]
    pattern = r'\./' + re.escape(name) + r'(?:\?v=[a-f0-9]+)?'
    html, count = re.subn(pattern, f'./{name}?v={version}', html)
    if count != 1:
        raise ValueError(f'Expected one {name} reference, found {count}')
page.write_text(html)
manifest = root / 'upstream-artifacts.json'
data = json.loads(manifest.read_text())
data['files'] = {
    file.relative_to(root).as_posix(): hashlib.sha256(file.read_bytes()).hexdigest()
    for file in sorted(root.rglob('*'))
    if file.is_file() and file != manifest and '__pycache__' not in file.parts
}
manifest.write_text(json.dumps(data, indent=2) + '\n')
print('Updated asset cache keys and deployment checksums')
