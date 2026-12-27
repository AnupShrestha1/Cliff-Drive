"""Paints the ground and foliage textures used by the game. Everything is generated here; nothing is downloaded.
run: python tools/make_textures.py"""
import numpy as np, math, random, sys
from PIL import Image, ImageDraw, ImageFilter
OUT = 'public/tex/'
N = 1024
rs = np.random.RandomState(7)

def spectral(beta, lo=1, hi=400, sx=1.0, sy=1.0, seed=0):
    """Tileable noise with a 1/f^beta spectrum; sx/sy squash it into streaks."""
    r = np.random.RandomState(seed)
    f = np.fft.fft2(r.randn(N, N))
    k = np.fft.fftfreq(N) * N
    kx, ky = np.meshgrid(k * sx, k * sy)
    q = np.sqrt(kx**2 + ky**2)
    a = np.where((q >= lo) & (q <= hi), 1 / np.maximum(q, 1) ** beta, 0)
    n = np.real(np.fft.ifft2(f * a))
    n -= n.mean()
    return n / n.std()

def warp(img, dx, dy):
    y, x = np.mgrid[0:N, 0:N]
    return img[(y + dy).astype(int) % N, (x + dx).astype(int) % N]

def cells(count, seed, ay=1.0):
    """Tileable Worley noise: distance to the nearest and second nearest point, and the id of the nearest."""
    r = np.random.RandomState(seed)
    p = r.rand(count, 2) * N
    y, x = np.mgrid[0:N, 0:N].astype(np.float32)
    d1 = np.full((N, N), 1e9, np.float32); d2 = d1.copy(); who = np.zeros((N, N), int)
    for i, (px, py) in enumerate(p):
        dx = np.abs(x - px); dx = np.minimum(dx, N - dx)
        dy = np.abs(y - py); dy = np.minimum(dy, N - dy) * ay
        d = np.sqrt(dx * dx + dy * dy)
        near = d < d1
        d2 = np.where(near, d1, np.minimum(d2, d)); who = np.where(near, i, who); d1 = np.where(near, d, d1)
    return d1, d2, who

def norm(a, lo=2, hi=98):
    a0, a1 = np.percentile(a, [lo, hi])
    return np.clip((a - a0) / (a1 - a0), 0, 1)

def mix(a, b, t): return a + (b - a) * t[..., None]
def rgb(*c): return np.array(c, float) / 255

def normal_map(h, s):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * s
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * s
    l = np.sqrt(dx * dx + dy * dy + 1)
    return np.stack([-dx / l, dy / l, 1 / l], -1) * 0.5 + 0.5

def save(a, name, q=80):
    Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(OUT + name, quality=q, method=6)

def facets(count, seed, ay, tilt, wx, wy):
    """Broken faces: every cell is its own tilted plane, so light catches rock the way it does on a real cliff."""
    r = np.random.RandomState(seed); p = r.rand(count, 2) * N; g = r.randn(count, 2) * tilt; o = r.rand(count)
    y, x = np.mgrid[0:N, 0:N].astype(np.float32); x = (x + wx) % N; y = (y + wy) % N
    best = np.full((N, N), 1e9, np.float32); h = np.zeros((N, N), np.float32); face = np.zeros((N, N, 2), np.float32); two = best.copy()
    for (px, py), (gx, gy), k in zip(p, g, o):
        dx = (x - px + N / 2) % N - N / 2; dy = (y - py + N / 2) % N - N / 2
        d = np.sqrt(dx * dx + (dy * ay) ** 2); m = d < best
        two = np.where(m, best, np.minimum(two, d)); best = np.where(m, d, best)
        h = np.where(m, dx * gx + dy * gy + k * 14, h); face[m] = (gx, gy)
    return h, face, two - best

def rock():
    """Weathered limestone: tilted beds, broken faces, a few joints and stains."""
    w1, w2 = spectral(1.9, 1, 60, seed=1), spectral(1.9, 1, 60, seed=2); v1, v2 = spectral(1.3, 6, 200, seed=13), spectral(1.3, 6, 200, seed=14)
    A, fa, ea = facets(70, 3, 1.7, 0.22, w1 * 18 + v1 * 5, w2 * 12 + v2 * 5)
    B, fb, eb = facets(620, 4, 1.4, 0.2, w1 * 9 + v1 * 4, w2 * 9 + v2 * 4)
    beds = norm(warp(spectral(1.0, 2, 90, 0.12, 1.0, 8), w1 * 5 + v1 * 2, w2 * 26 + v2 * 3)); big = norm(spectral(1.7, 1, 30, seed=10))
    grain = norm(spectral(0.6, 20, 500, seed=9)); mid = norm(spectral(1.1, 6, 220, seed=18))
    gate = np.clip(norm(spectral(1.6, 2, 30, seed=19)) * 2.2 - 0.8, 0, 1)
    crack = 1 - (1 - np.clip(ea / 7, 0, 1)) * gate; chip = 1 - (1 - np.clip(eb / 4, 0, 1)) * (0.25 + 0.5 * gate)
    h = A * 0.95 + B * 0.6 + beds * 13 + mid * 4 + grain * 1.6 - (1 - crack) * 7 - (1 - chip) * 2
    lit = norm(-fa[..., 1] * 1.0 - fb[..., 1] * 0.75 + 0.35 * fa[..., 0], 1, 99)                     # faces that look up are bleached
    c = mix(rgb(146, 136, 120), rgb(230, 223, 208), norm(0.55 * lit + 0.35 * big + 0.3 * beds + 0.3 * mid + 0.14 * grain))
    c = mix(c, rgb(192, 154, 110), np.clip(norm(spectral(1.5, 2, 60, 1.0, 0.45, 11)) - 0.6, 0, 1) * 1.0)
    c = mix(c, rgb(98, 98, 88), np.clip(norm(spectral(1.3, 3, 120, 1.0, 0.24, 12)) - 0.68, 0, 1) * 1.2)
    c *= (0.5 + 0.5 * crack)[..., None] * (0.82 + 0.18 * chip)[..., None]
    save(c, 'rock.webp', 78); save(normal_map(h, 0.42), 'rock_n.webp', 60)

def dirt():
    w1, w2 = spectral(1.8, 1, 60, seed=21), spectral(1.8, 1, 60, seed=22)
    big = norm(spectral(1.6, 1, 40, seed=23)); mid = norm(spectral(1.1, 5, 200, seed=24)); grain = norm(spectral(0.4, 40, 510, seed=25))
    c = mix(rgb(150, 126, 96), rgb(196, 176, 144), norm(0.6 * big + 0.5 * mid)); h = 0.35 * mid + 0.25 * grain + 0.2 * big
    for n, sz, sd in ((900, 11, 26), (5200, 5.2, 27)):   # pebbles
        r = np.random.RandomState(sd)
        for x, y, s, t in zip(r.rand(n) * N, r.rand(n) * N, sz * (0.45 + r.rand(n) * 0.8), r.rand(n)):
            k = int(s) + 2; xs = (np.arange(-k, k + 1) + int(x)) % N; ys = (np.arange(-k, k + 1) + int(y)) % N
            yy, xx = np.mgrid[-k:k + 1, -k:k + 1]; d = np.sqrt((xx * (0.8 + t * 0.5)) ** 2 + yy ** 2) / s
            m = np.clip((1 - d) * 3, 0, 1); ix = np.ix_(ys, xs)
            c[ix] = mix(c[ix], rgb(*(np.array([140, 128, 112]) + t * np.array([72, 66, 58]))) * (1 - 0.3 * np.clip((yy + xx) / s, -0.6, 1))[..., None], m * 0.86)
            h[ix] = np.maximum(h[ix], h[ix] * (1 - m) + m * (0.55 + 0.55 * np.sqrt(np.clip(1 - d * d, 0, 1))))
    c *= (0.8 + 0.2 * grain)[..., None]
    save(c, 'dirt.webp', 78); save(normal_map(h, 4.6), 'dirt_n.webp', 60)

def grass():
    big = norm(spectral(1.5, 1, 40, seed=31))
    im = Image.fromarray((np.clip(mix(rgb(74, 72, 42), rgb(120, 104, 62), big), 0, 1) * 255).astype(np.uint8)); d = ImageDraw.Draw(im)
    r = random.Random(4)
    for i in range(30000):
        x, y = r.random() * N, r.random() * N; b = big[int(y), int(x)]; a = r.gauss(-math.pi / 2, 0.8); l = r.uniform(7, 19)
        t = r.random() * 0.75 + b * 0.35
        col = tuple(int(p + (q - p) * min(1, t)) for p, q in zip((66, 82, 34), (182, 166, 96))); k = r.uniform(0.7, 1.15); col = tuple(int(v * k) for v in col)
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                if -20 < x + ox < N + 20 and -20 < y + oy < N + 20: d.line([(x + ox, y + oy), (x + ox + math.cos(a) * l, y + oy + math.sin(a) * l)], fill=col, width=r.choice((1, 2)))
    im.save(OUT + 'grass.webp', quality=76, method=6)

# ---- foliage atlas: 1024 x 1024. top row four 256 cells, then a 512-tall row: broad tree (512), pine (256), bare tree (256)
def leafball(d, r, cx, cy, rx, ry, n, dark, light, size, S):
    pts = []
    for _ in range(n):
        a, q = r.random() * 6.283, math.sqrt(r.random())
        pts.append((cx + math.cos(a) * q * rx, cy + math.sin(a) * q * ry))
    pts.sort(key=lambda p: r.random() * 0.5 - (p[1] - cy) / ry * 0.5)
    for i, (x, y) in enumerate(pts):
        t = min(1, max(0, (i / n) * 0.6 + (0.35 - 0.45 * (y - cy) / ry) * 0.7 + r.uniform(-0.18, 0.18)))
        col = tuple(int(p + (q - p) * t) for p, q in zip(dark, light)) + (255,)
        a = r.random() * 6.283; l = size * r.uniform(0.6, 1.3) * S; w = l * 0.42
        ux, uy = math.cos(a), math.sin(a)
        d.polygon([(x - ux * l, y - uy * l), (x - uy * w, y + ux * w), (x + ux * l, y + uy * l), (x + uy * w, y - ux * w)], fill=col)

def branch(d, r, x, y, a, l, w, depth, col, tips):
    x2, y2 = x + math.cos(a) * l, y + math.sin(a) * l
    d.line([(x, y), (x2, y2)], fill=col, width=max(1, int(w)))
    if depth <= 1: tips.append((x2, y2))
    if depth == 0: return
    for _ in range(r.choice((2, 3))): branch(d, r, x2, y2, a + r.uniform(-0.75, 0.75), l * r.uniform(0.62, 0.84), w * 0.62, depth - 1, col, tips)

def foliage():
    S = 2; im = Image.new('RGBA', (1024 * S, 1024 * S), (96, 98, 58, 0)); d = ImageDraw.Draw(im); r = random.Random(12)
    sheet = Image.new('RGBA', im.size, (96, 98, 58, 0))
    def cell(x): return (x * 256 + 128) * S, 250 * S
    def keep(x0, y0, x1, y1):  # moves one finished plant to the sheet, trimmed to its own cell so nothing leaks into the next
        nonlocal im, d
        box = tuple(v * S for v in (x0 + 2, y0 + 2, x1 - 2, y1 - 2)); sheet.paste(im.crop(box), box); im = Image.new('RGBA', im.size, (96, 98, 58, 0)); d = ImageDraw.Draw(im)
    # 0 dry scrub, 1 green shrub, 2 grass tuft, 3 flowering bush
    cx, by = cell(0); tips = []
    for _ in range(16): branch(d, r, cx + r.uniform(-14, 14) * S, by, -math.pi / 2 + r.uniform(-1.25, 1.25), 46 * S, 4 * S, 3, (92, 74, 52, 255), tips)
    for x, y in tips: leafball(d, r, x, y, 17 * S, 13 * S, 9, (88, 82, 46), (184, 170, 108), 4, S)
    keep(0, 0, 256, 256); cx, by = cell(1)
    tips = []
    for _ in range(13): branch(d, r, cx + r.uniform(-22, 22) * S, by, -math.pi / 2 + r.uniform(-1.1, 1.1), 44 * S, 4 * S, 3, (70, 58, 40, 255), tips)
    for x, y in tips: leafball(d, r, min(cx + 104 * S, max(cx - 104 * S, x)), y, 19 * S, 15 * S, 22, (44, 52, 28), (134, 140, 78), 4.6, S)
    leafball(d, r, cx, by - 24 * S, 92 * S, 24 * S, 420, (38, 44, 24), (104, 108, 58), 4.6, S)
    keep(256, 0, 512, 256); cx, by = cell(2)
    for _ in range(210):
        x = cx + r.gauss(0, 34) * S; a = -math.pi / 2 + (x - cx) / (118 * S) + r.uniform(-0.22, 0.22); l = r.uniform(80, 205) * S; bend = r.uniform(-0.5, 0.5); t = r.random()
        col = tuple(int(p + (q - p) * t) for p, q in zip((98, 98, 48), (214, 194, 124))) + (255,); px, py = x, by
        for s in range(6):
            nx, ny = px + math.cos(a + bend * s / 6) * l / 6, py + math.sin(a + bend * s / 6) * l / 6
            d.line([(px, py), (nx, ny)], fill=col, width=max(1, int((4.6 - s * 0.7) * S / 1.4))); px, py = nx, ny
    keep(512, 0, 768, 256); cx, by = cell(3)
    for k in range(8): leafball(d, r, cx + r.uniform(-62, 62) * S, by - r.uniform(40, 124) * S, 50 * S, 44 * S, 260, (44, 52, 30), (116, 124, 68), 5, S)
    for _ in range(170): x, y = cx + r.gauss(0, 46) * S, by - (84 + r.gauss(0, 36)) * S; q = r.uniform(3, 6) * S; d.ellipse([x - q, y - q, x + q, y + q], fill=(r.randint(206, 246), r.randint(84, 130), r.randint(34, 70), 255))
    keep(768, 0, 1024, 256); base = 1018 * S; tips = []                                            # broad tree
    branch(d, r, 256 * S, base, -math.pi / 2, 112 * S, 24 * S, 5, (78, 62, 46, 255), tips)
    mx = sum(p[0] for p in tips) / len(tips); sp = max(abs(p[0] - mx) for p in tips)
    tips = [(256 * S + (x - mx) * min(1, 196 * S / sp), max(y, 560 * S)) for x, y in tips]
    for x, y in tips: leafball(d, r, x, y, 25 * S, 18 * S, 44, (42, 52, 28), (142, 150, 84), 4.6, S)
    keep(0, 512, 512, 1024); x0 = 640 * S; d.line([(x0, base), (x0, 520 * S)], fill=(74, 56, 42, 255), width=11 * S)   # pine
    for i in range(52):
        t = i / 51; y = (528 + t * 420) * S; w = (10 + t * 108) * S
        for s in (-1, 1):
            for _ in range(24):
                q = r.random(); sx = x0 + s * q * w; sy = y + q * w * 0.34 + r.uniform(-7, 7) * S; k = r.uniform(0.55, 1.25) * (0.72 + 0.4 * q)
                d.line([(sx, sy), (sx + s * r.uniform(8, 20) * S, sy + r.uniform(5, 19) * S)], fill=(int(56 * k), int(82 * k), int(48 * k), 255), width=3 * S)
    keep(512, 512, 768, 1024); tips = []; branch(d, r, 896 * S, base, -math.pi / 2, 112 * S, 17 * S, 5, (112, 96, 80, 255), tips)
    keep(768, 512, 1024, 1024); im = sheet.resize((1024, 1024), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32); al = a[..., 3:] / 255                  # bleed colour outwards so edges do not go dark
    col = a[..., :3] * al; w = al.copy()
    for _ in range(5):
        col = col + 0.5 * sum(np.roll(col, s, ax) for s, ax in ((1, 0), (-1, 0), (1, 1), (-1, 1))) * (w < 0.98); w = w + 0.5 * sum(np.roll(w, s, ax) for s, ax in ((1, 0), (-1, 0), (1, 1), (-1, 1))) * (w < 0.98)
        k = np.maximum(w, 1); col /= k; w /= k
    c = np.where(w > 1e-3, col / np.maximum(w, 1e-3), np.array([96, 98, 58], np.float32))
    Image.fromarray(np.concatenate([np.clip(c, 0, 255), a[..., 3:]], -1).astype(np.uint8)).save(OUT + 'foliage.webp', quality=82, method=6, exact=True)

jobs = dict(rock=rock, dirt=dirt, grass=grass, foliage=foliage)
for j in (sys.argv[1:] or jobs): jobs[j]()
