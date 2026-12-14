"""Usage: python3 native/tools/pack_runtime.py (Python 3.14+ with compression.zstd)."""
from compression import zstd
import gzip
import hashlib
import io
import json
from pathlib import Path
import tarfile

ROOT = Path(__file__).resolve().parents[1]
CHUNK_SIZE = 4 * 1024 * 1024


def uint(data, offset):
    value, shift = 0, 0
    while True:
        byte = data[offset]
        offset += 1
        value |= (byte & 127) << shift
        if not byte & 128:
            return value, offset
        shift += 7


def strip_names(wasm):
    """Keep all functional sections byte-for-byte; omit only debug name metadata."""
    if wasm[:8] != b'\0asm\x01\0\0\0':
        raise ValueError('Not a WebAssembly v1 module')
    result, offset, removed = bytearray(wasm[:8]), 8, []
    while offset < len(wasm):
        section_start = offset
        kind = wasm[offset]
        size, payload = uint(wasm, offset + 1)
        end = payload + size
        if end > len(wasm):
            raise ValueError('Truncated WASM section')
        name = b''
        if kind == 0:
            length, start = uint(wasm, payload)
            name = wasm[start:start + length]
        if kind == 0 and name == b'name':
            removed.append({'name': 'name', 'bytes': end - section_start})
        else:
            result.extend(wasm[section_start:end])
        offset = end
    return bytes(result), removed


def pack(data, prefix):
    entries = []
    for index, start in enumerate(range(0, len(data), CHUNK_SIZE)):
        chunk = data[start:start + CHUNK_SIZE]
        compressed = gzip.compress(chunk, compresslevel=6, mtime=0)
        digest = hashlib.sha256(compressed).hexdigest()
        path = f'runtime/{prefix}-{index:03d}-{digest[:16]}.gz'
        (ROOT / path).write_bytes(compressed)
        entries.append({'path': path, 'size': len(chunk),
                        'compressedSize': len(compressed), 'sha256': digest})
    return entries


def main():
    (ROOT / 'runtime').mkdir(exist_ok=True)
    original = zstd.decompress((ROOT / 'blender.wasm.zst').read_bytes())
    wasm, removed = strip_names(original)
    manifest = {'schema': 1, 'chunkSize': CHUNK_SIZE,
                'wasm': {'size': len(wasm), 'sha256': hashlib.sha256(wasm).hexdigest(),
                         'upstreamSha256': hashlib.sha256(original).hexdigest(),
                         'removedCustomSections': removed, 'chunks': pack(wasm, 'wasm')}}
    archive = zstd.decompress((ROOT / 'assets.tar.zst').read_bytes())
    files, directories = {}, {''}
    with tarfile.open(fileobj=io.BytesIO(archive)) as tar:
        for member in tar:
            name = member.name.removeprefix('./').rstrip('/')
            if not name:
                continue
            if name.startswith('/') or '..' in name.split('/'):
                raise ValueError(f'Unsafe path: {name}')
            if member.isfile():
                files[name] = [member.offset_data, member.size]
            elif member.isdir():
                directories.add(name)
            else:
                raise ValueError(f'Unsupported archive member: {name}')
            parent = Path(name).parent
            while str(parent) != '.':
                directories.add(parent.as_posix())
                parent = parent.parent
    manifest['assets'] = {'chunkSize': CHUNK_SIZE, 'files': files,
                          'directories': sorted(directories), 'chunks': pack(archive, 'assets')}
    seed = zstd.decompress((ROOT / 'wgsl-cache-gl.bin.zst').read_bytes())
    manifest['shaderSeed'] = pack(seed, 'shaders')[0]
    (ROOT / 'runtime-manifest.json').write_text(json.dumps(manifest, separators=(',', ':')) + '\n')
    entries = manifest['wasm']['chunks'] + manifest['assets']['chunks'] + [manifest['shaderSeed']]
    print(json.dumps({'wasmBytesBefore': len(original), 'wasmBytesAfter': len(wasm),
                      'removedDebugBytes': sum(s['bytes'] for s in removed),
                      'files': len(files), 'chunks': len(entries),
                      'downloadBytes': sum(e['compressedSize'] for e in entries)}))


if __name__ == '__main__':
    main()
