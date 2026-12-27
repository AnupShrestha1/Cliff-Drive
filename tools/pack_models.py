"""Writes the small copies of the vehicles that the game loads: public/models/*.glb, from the ones in assets-src, which stay as they are.

    python tools/pack_models.py                 all of them
    python tools/pack_models.py truck hauler    only these
    python tools/pack_models.py --out DIR       somewhere else, to compare

Two savings, and nothing that needs a decoder to be downloaded:
- The painting becomes WebP, at the quality below. It keeps its size in points.
- The shape keeps every triangle. Points are put in the order in which the triangles use them, and every number is stored as the step from the one before,
  low bytes first and high bytes after. That is mostly zeros, which squeeze out well. src/view/unpack.js undoes it in a few milliseconds.
  Positions are rounded to an eighth of a millimetre.
Last, the whole is squeezed here, because not every web host does that on the way. Browsers can undo it by themselves.
Such a file starts with PACK in place of glTF, so that whatever does not know it refuses it, a page from before included, and never shows a mangled truck.
"""
import io, json, os, struct, subprocess, sys, tempfile, zlib
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TRUCKS = 'army dumper electric euro hauler longnose rocket trike twelve'.split()
SOURCES = {'truck': 'truck/truck.glb', 'truck_low': 'truck/truck_low.glb', 'traffic': 'traffic/traffic.glb', 'cargo': 'cargo/cargo.glb',
           **{t: f'trucks/{t}/truck.glb' for t in TRUCKS}, **{f'trailer_{t}': f'trucks/trailers/{t}.glb' for t in ('euro', 'hauler', 'longnose')}}
QUALITY = {'truck': 70, 'truck_low': 85}  # the first truck is the one everybody waits for
USUAL = 75
STEP = {'POSITION': 8192, 'NORMAL': 1023, 'TEXCOORD_0': 65535, 'TEXCOORD_1': 65535, 'COLOR_0': 255}  # for numbers that are still floats
KIND = {5120: 'i1', 5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
SIZE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def read(path):
    d = open(path, 'rb').read()
    n = struct.unpack_from('<I', d, 12)[0]
    return json.loads(d[20:20 + n]), d[28 + n:]


def planes(steps):
    """Whole numbers, a row for each point, as bytes: all the lowest ones first, column by column. Small steps up or down become small numbers."""
    z = np.where(steps < 0, -2 * steps - 1, 2 * steps).astype(np.uint32)
    wide = max(1, (int(z.max(initial=0)).bit_length() + 7) // 8)
    return wide, b''.join(((z >> (8 * b)) & 255).astype('u1').T.tobytes() for b in range(wide))


def pack(name, out):
    source = os.path.join(ROOT, 'assets-src', SOURCES[name])
    if name == 'truck' or name in TRUCKS or name.startswith('trailer_'):
        with tempfile.TemporaryDirectory() as t:  # normals to bytes, texture coordinates to 16 bits
            small = os.path.join(t, 'small.glb')
            subprocess.run(['node', os.path.join(ROOT, 'tools', 'pack_truck.mjs'), source, small], check=True, stdout=subprocess.DEVNULL)
            j, b = read(small)
    else:
        j, b = read(source)
    acc, views = j['accessors'], j['bufferViews']

    def numbers(i):
        a = acc[i]; v = views[a['bufferView']]; t = np.dtype(KIND[a['componentType']]); n = SIZE[a['type']]
        return np.ndarray((a['count'], n), t, b, v.get('byteOffset', 0) + a.get('byteOffset', 0), (v.get('byteStride', t.itemsize * n), t.itemsize)).copy()

    # the new order of the points of each shape; shapes that share points with others are left in theirs
    users, kinds, order, new = {}, {}, {}, {}
    prims = {}
    for m in j['meshes']:
        for p in m['primitives']:
            assert not p.get('targets'), 'no morphs, please'
            prims[(p['indices'], tuple(sorted(p['attributes'].items())))] = p
    for (idx, _), p in prims.items():
        kinds[idx] = 'index'
        for k, i in p['attributes'].items():
            kinds[i] = k
            users.setdefault(i, set()).add(idx)
    shared = {idx for (idx, _), p in prims.items() if any(len(users[i]) > 1 for i in p['attributes'].values())}
    for (idx, _), p in prims.items():  # mirrored shapes may have the same corners, and then they get the same order
        I = numbers(idx).ravel().astype(np.int64)
        n = acc[p['attributes']['POSITION']]['count']
        if idx not in shared:
            _, first = np.unique(I, return_index=True)
            seen = I[np.sort(first)]
            seq = np.concatenate([seen, np.setdiff1d(np.arange(n), seen)])
            to = np.empty(n, np.int64); to[seq] = np.arange(n)
            I = to[I]
            for i in p['attributes'].values():
                order[i] = seq
        new[idx] = I

    parts, start = {}, {}
    out_views = [dict() for _ in views]
    owner = {}
    for i, a in enumerate(acc):
        assert 'sparse' not in a and a['bufferView'] not in owner, 'one list of numbers to a view, please'
        owner[a['bufferView']] = i
    for v, view in enumerate(views):
        i = owner.get(v)
        if i is None:
            o = view.get('byteOffset', 0)
            data, how = b[o:o + view['byteLength']], None
            for im in j.get('images', []):
                if im.get('bufferView') == v:
                    pic = Image.open(io.BytesIO(data)); f = io.BytesIO()
                    if im['mimeType'] != 'image/webp':
                        pic.convert('RGB').save(f, 'WEBP', quality=QUALITY.get(name, USUAL), method=6, use_sharp_yuv=True)
                        if len(f.getvalue()) < len(data):
                            data = f.getvalue(); im['mimeType'] = 'image/webp'
            parts[v] = ('~', data)
            out_views[v] = {'buffer': 0}
            continue
        a, kind = acc[i], kinds[i]
        size = {5120: 1, 5121: 1, 5123: 2, 5125: 4, 5126: 4}[a['componentType']]
        if kind == 'index':
            I = new[i]
            top = np.maximum.accumulate(np.concatenate([[-1], I[:-1]])) + 1  # the first point not used so far; most corners are that one or a recent one
            wide, data = planes((top - I)[:, None])
            how = [0, a['count'], 1, wide, 0]
            length = a['count'] * size
            a.pop('min', None); a.pop('max', None)
        else:
            N = numbers(i)
            if i in order: N = N[order[i]]
            scale = 0
            if a['componentType'] == 5126:
                scale = STEP[kind]
                N = np.round(N.astype(np.float64) * scale).astype(np.int64)
                if kind == 'POSITION':
                    a['min'] = (N.min(0) / scale).tolist(); a['max'] = (N.max(0) / scale).tolist()
            N = N.astype(np.int64)
            wide, data = planes(np.diff(N, axis=0, prepend=np.zeros((1, N.shape[1]), np.int64)))
            how = [1, a['count'], N.shape[1], wide, scale]
            length = a['count'] * view.get('byteStride', size * N.shape[1])
        a.pop('byteOffset', None)
        parts[v] = (kind, data)
        out_views[v] = {'buffer': 0, 'byteLength': length, **{k: view[k] for k in ('byteStride', 'target') if k in view}, 'extras': {'steps': how}}
    blob, at = [], 0  # like with like, which squeezes better
    for v in sorted(parts, key=lambda v: (parts[v][0], v)):
        data = parts[v][1]
        e = out_views[v].get('extras')
        if e: e['at'] = at
        else: out_views[v].update(byteOffset=at, byteLength=len(data))
        blob.append(data); at += len(data)
    j['bufferViews'] = out_views
    if any(im.get('mimeType') == 'image/webp' for im in j.get('images', [])):
        for t in j['textures']:
            if 'source' in t and j['images'][t['source']]['mimeType'] == 'image/webp':
                t.setdefault('extensions', {})['EXT_texture_webp'] = {'source': t.pop('source')}
        for k in ('extensionsUsed', 'extensionsRequired'):
            j[k] = sorted({*j.get(k, []), 'EXT_texture_webp'})
    j['buffers'] = [{'byteLength': at}]
    head = json.dumps(j, separators=(',', ':'), ensure_ascii=False).encode()
    head += b' ' * (-len(head) % 4)
    blob = b''.join(blob); blob += b'\0' * (-len(blob) % 4)
    whole = struct.pack('<4sIIII', b'glTF', 2, 28 + len(head) + len(blob), len(head), 0x4E4F534A) + head + struct.pack('<II', len(blob), 0x004E4942) + blob
    small = b'PACK' + zlib.compress(whole, 9)
    open(os.path.join(out, name + '.glb'), 'wb').write(small)
    return os.path.getsize(source), len(small)


if __name__ == '__main__':
    args = sys.argv[1:]
    out = os.path.join(ROOT, 'public', 'models')
    if '--out' in args:
        i = args.index('--out'); out = args[i + 1]; del args[i:i + 2]; os.makedirs(out, exist_ok=True)
    total = 0
    for name in args or SOURCES:
        was, now = pack(name, out)
        total += now
        print(f'{name:17} source {was / 1e6:5.2f} MB   now {now / 1e6:5.2f} MB')
    print(f'{"together":17} {total / 1e6:.2f} MB')
