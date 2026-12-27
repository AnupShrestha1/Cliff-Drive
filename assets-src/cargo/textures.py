"""Draws the pictures the cargo wears: melon rind, melon flesh, sofa cloth, straw. python textures.py"""
import math, random
from PIL import Image, ImageDraw, ImageFilter, ImageChops
random.seed(4)
def noise(w, h, step, seed):
    r = random.Random(seed); n = Image.new('L', (w // step, h // step)); n.putdata([r.randrange(256) for _ in range(n.width * n.height)])
    return n.resize((w, h), Image.BICUBIC)
def lerp(a, b, t): return tuple(round(x + (y - x) * t) for x, y in zip(a, b))
# rind: ten dark wavy stripes from pole to pole, pale in between, a yellow belly where it lay on the ground
W, H = 512, 256; im = Image.new('RGB', (W, H)); p = im.load(); a, b = noise(W, H, 16, 1).load(), noise(W, H, 4, 2).load()
for y in range(H):
    for x in range(W):
        s = math.cos((x / W) * 20 * math.pi + (a[x, y] - 128) / 52 + (b[x, y] - 128) / 210)
        t = max(0, min(1, (s + .12) * 2.6 + (b[x, y] - 128) / 190)); c = lerp((128, 176, 84), (24, 74, 34), t)
        belly = max(0, 1 - math.hypot((x - 380) / 58, (y - 128) / 62)); c = lerp(c, (224, 206, 128), min(.85, belly * 1.6)); p[x, y] = c
im.filter(ImageFilter.GaussianBlur(.6)).save('rind.png')
# cut face: green skin, white pith, red flesh, seeds
S = 256; im = Image.new('RGB', (S * 2, S * 2), (28, 84, 38)); d = ImageDraw.Draw(im)
for r, c in ((248, (92, 150, 62)), (238, (214, 232, 178)), (220, (246, 178, 150)), (208, (222, 44, 52)), (120, (236, 62, 66)), (60, (240, 84, 84))): d.ellipse((S - r, S - r, S + r, S + r), fill=c)
im = im.filter(ImageFilter.GaussianBlur(7)); d = ImageDraw.Draw(im)
for R, n in ((158, 15), (106, 10)):
    for i in range(n):
        t = i / n * math.tau + random.random() * .2 + R; x, y = S + math.cos(t) * R, S + math.sin(t) * R
        q = [(x + math.cos(t) * u * 13 - math.sin(t) * v * 6, y + math.sin(t) * u * 13 + math.cos(t) * v * 6) for u, v in ((-1, 0), (-.2, .9), (.7, .8), (1, 0), (.7, -.8), (-.2, -.9))]; d.polygon(q, fill=(34, 20, 16))
im.resize((S, S), Image.LANCZOS).save('flesh.png')
# cloth: a woven ground with faded grandmother flowers, light so that each sofa can be dyed
S = 512; im = Image.new('RGB', (S, S), (226, 222, 214)); d = ImageDraw.Draw(im)
def flower(x, y, r, col):
    for dx in (-S, 0, S):
        for dy in (-S, 0, S):
            for i in range(6):
                t = i / 6 * math.tau + r; cx, cy = x + dx + math.cos(t) * r * .62, y + dy + math.sin(t) * r * .62; q = r * .46; d.ellipse((cx - q, cy - q, cx + q, cy + q), fill=col)
            q = r * .34; d.ellipse((x + dx - q, y + dy - q, x + dx + q, y + dy + q), fill=(255, 236, 178))
def leaf(x, y, t, r):
    for dx in (-S, 0, S):
        for dy in (-S, 0, S): d.polygon([(x + dx + math.cos(t + o) * r * k, y + dy + math.sin(t + o) * r * k) for o, k in ((0, 0), (.45, .6), (0, 1.2), (-.45, .6))], fill=(168, 176, 158))
for i in range(4):
    for j in range(4):
        x, y = (i + .5 * (j % 2)) * 128 + 40, j * 128 + 50
        for t in (.6, 2.7, 4.7): leaf(x + math.cos(t) * 24, y + math.sin(t) * 24, t, 34)
        flower(x, y, 30, (255, 252, 246) if (i + j) % 2 else (246, 214, 206))
w = Image.new('L', (S, S)); w.putdata([128 + (14 if (x // 2 + y // 2) % 2 else -14) for y in range(S) for x in range(S)])
im = ImageChops.multiply(im, Image.merge('RGB', [w.point(lambda v: min(255, v + 118))] * 3)); im.save('cloth.png')
# straw: thousands of short stalks lying along the bale, two lines of twine
W, H = 512, 256; im = Image.new('RGB', (W, H), (150, 112, 48)); d = ImageDraw.Draw(im)
for i in range(5200):
    x, y, t, l = random.random() * W, random.random() * H, random.gauss(0, .3), random.uniform(16, 52); c = lerp((156, 116, 48), (244, 214, 130), min(1, random.random() * (.35 + i / 5200)))
    for dx in (-W, 0, W): d.line((x + dx, y, x + dx + math.cos(t) * l, y + math.sin(t) * l), fill=c, width=random.choice((1, 2, 2)))
im.save('straw.png')
