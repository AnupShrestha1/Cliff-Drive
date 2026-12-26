"""Shrinks the dashboard art in assets-src/dash into public/dash and writes src/dash.json. Run from the project folder."""
import json, os
from PIL import Image
S, D = 'assets-src/dash/', 'public/dash/'
os.makedirs(D, exist_ok=True)
trucks = ['tipper', 'hauler', 'euro', 'longnose']
raw, out = json.load(open(S + 'layout.json', encoding='utf-8-sig')), {}
for t in trucks:
    L, k = raw[t], 1800 / raw[t]['width']
    f = lambda d: [round(d[c] * k, 1) for c in 'xyr']
    out[t] = {'w': 1800, 'h': round(L['height'] * k), 'top': round(L['top'] * k), **{n: f(L[n]) for n in ('bigL', 'bigR', 'smallT', 'smallB')}}
    im = Image.open(f'{S}dash_{t}.png').convert('RGBA').resize((1800, out[t]['h']), Image.LANCZOS)
    col = lambda x: next(y for y in range(im.height) if im.getpixel((x, y))[3] > 128)
    out[t]['sit'] = [col(369), col(1431)]  # height of the padded top where the goat stands, left and right
    im.save(f'{D}dash_{t}.webp', quality=84, method=6)
open('src/dash.json', 'w', newline='\n').write(json.dumps(out) + '\n')
for n, w in [(f'wheel_{t}', 900) for t in trucks] + [('goat_body', 200), ('goat_head', 200)]:
    if not os.path.exists(f'{S}{n}.png'): print('missing', n); continue
    im = Image.open(f'{S}{n}.png').convert('RGBA')
    im.resize((w, round(im.height * w / im.width)), Image.LANCZOS).save(f'{D}{n}.webp', quality=84, method=6)
print(sum(os.path.getsize(D + f) for f in os.listdir(D)) // 1024, 'KB')
