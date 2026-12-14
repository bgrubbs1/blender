"""Usage: python3 -m unittest discover -s native/tests -p test_runtime_pack.py"""
from compression import zstd
import gzip
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import tarfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location('pack', ROOT / 'tools/pack_runtime.py')
PACK = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(PACK)


class PackedRuntime(unittest.TestCase):
    def test_initial_heap_changes_only_the_import_minimum(self):
        original = zstd.decompress((ROOT / 'blender.wasm.zst').read_bytes())
        compact = PACK.lower_initial_memory(original)
        old = b'\x03env\x06memory\x02\x03\x80\x80\x01\x80\x80\x04'
        new = b'\x03env\x06memory\x02\x03\x80\x20\x80\x80\x04'
        def sections(data):
            result, offset = [], 8
            while offset < len(data):
                kind = data[offset]
                size, payload = PACK.uint(data, offset + 1)
                result.append((kind, data[payload:payload + size]))
                offset = payload + size
            return result
        before, after = sections(original), sections(compact)
        self.assertEqual(len(before), len(after))
        for (kind, a), (other, b) in zip(before, after):
            self.assertEqual(kind, other)
            self.assertEqual(a, b.replace(new, old) if kind == 2 else b)
        self.assertEqual(compact.count(new), 1)
        self.assertEqual(PACK.INITIAL_MEMORY_BYTES, 256 * 1024 * 1024)

    def test_every_chunk_and_asset_matches_upstream(self):
        manifest = json.loads((ROOT / 'runtime-manifest.json').read_text())

        def join(entries):
            output = bytearray()
            for entry in entries:
                compressed = (ROOT / entry['path']).read_bytes()
                self.assertEqual(len(compressed), entry['compressedSize'])
                self.assertEqual(hashlib.sha256(compressed).hexdigest(), entry['sha256'])
                decoded = gzip.decompress(compressed)
                self.assertEqual(len(decoded), entry['size'])
                self.assertLessEqual(len(decoded), 4 * 1024 * 1024)
                output.extend(decoded)
            return bytes(output)

        original = zstd.decompress((ROOT / 'blender.wasm.zst').read_bytes())
        wasm = join(manifest['wasm']['chunks'])
        self.assertEqual(wasm, PACK.strip_names(PACK.lower_initial_memory(original))[0])
        self.assertEqual(hashlib.sha256(wasm).hexdigest(), manifest['wasm']['sha256'])
        # Compare ALL original section bytes except the single debug name section.
        def sections(data):
            offset, result = 8, []
            while offset < len(data):
                start = offset
                kind = data[offset]
                size, payload = PACK.uint(data, offset + 1)
                offset = payload + size
                if kind:
                    payload_bytes = data[payload:offset]
                    if kind == 2:
                        payload_bytes = payload_bytes.replace(
                            b'\x03env\x06memory\x02\x03\x80\x20\x80\x80\x04',
                            b'\x03env\x06memory\x02\x03\x80\x80\x01\x80\x80\x04')
                    result.append((kind, payload_bytes))
            return result
        self.assertEqual(sections(wasm), sections(original))
        archive = join(manifest['assets']['chunks'])
        self.assertEqual(archive, zstd.decompress((ROOT / 'assets.tar.zst').read_bytes()))
        with tarfile.open(fileobj=io.BytesIO(archive)) as tar:
            for member in tar:
                if member.isfile():
                    offset, size = manifest['assets']['files'][member.name.removeprefix('./')]
                    self.assertEqual(archive[offset:offset + size], tar.extractfile(member).read())
        self.assertEqual(join([manifest['shaderSeed']]), zstd.decompress((ROOT / 'wgsl-cache-gl.bin.zst').read_bytes()))


if __name__ == '__main__':
    unittest.main()
