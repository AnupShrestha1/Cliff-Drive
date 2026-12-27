"""Shrinks the menu pictures in assets-src/menu into public/ui, and the road photographs into public/roads. Run from the project folder.
The photographs come from the dev page (lab.html): lab.go(i, z), set lab.view.rig.show, lab.shot(name, 960, 540)."""
import os
from PIL import Image, ImageOps
S, D, R = 'assets-src/menu/', 'public/ui/', 'public/roads/'
os.makedirs(R, exist_ok=True)
SIZE = dict(logo=760, btn_go=616, btn_dark=416, btn_red=416, rim=208, star=170, star_no=170, lock=120, money=150, part_engine=260, part_brakes=260, part_tyres=260, part_springs=260, part_sides=260, truck_tipper=360, truck_hauler=360, truck_euro=360, truck_longnose=360, truck_trike=360, truck_rocket=360, truck_army=360, truck_twelve=360, truck_electric=360, truck_dumper=360)
made = []
def out(im, path, q): im.save(path, quality=q, method=6); made.append(path)
for n, w in SIZE.items():
    im = Image.open(f'{S}{n}.png').convert('RGBA')
    if not n.startswith(('btn', 'rim')): im = im.crop(im.getbbox())
    out(im.resize((w, round(im.height * w / im.width)), Image.LANCZOS), f'{D}{n}.webp', 88)
# the dashboard goat, head on shoulders, as one picture (from the painted dashboard the game once had)
b, h = (Image.open(f'assets-src/dash/{n}.png').convert('RGBA') for n in ('goat_body', 'goat_head'))
w = 360; b = b.resize((w, round(b.height * w / b.width)), Image.LANCZOS); hw = round(w * 1.36); h = h.resize((hw, round(h.height * hw / h.width)), Image.LANCZOS)
top = h.height - round(b.height * .26); g = Image.new('RGBA', (hw, top + b.height)); g.alpha_composite(b, (round(w * .18), top)); g.alpha_composite(h, (0, 0)); out(g, D + 'goat.webp', 88)
for f in os.listdir(S + 'roads'):
    im = Image.open(S + 'roads/' + f).convert('RGB'); n = f[:-4]
    out(im, f'{R}{n}.webp', 74); out(ImageOps.fit(im, (400, 260), Image.LANCZOS, centering=(.5, .6)), f'{R}{n}_s.webp', 76)
print(sum(os.path.getsize(f) for f in made) // 1024, 'KB in', len(made))
