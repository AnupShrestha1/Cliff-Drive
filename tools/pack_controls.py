"""Shrinks the controls in assets-src/controls, and the pictures of the cargo, into public/ui. Run from the project folder. Whoever made the pictures (Blender or Codex), the names stay the same."""
import os
from PIL import Image
S, D = 'assets-src/controls/', 'public/ui/'
os.makedirs(D, exist_ok=True)
SIZE = dict(pedal_go=200, pedal_brake=250, horn=240, rocker_off=150, rocker_on=150, rocker_red=150, button=140, mirror=420, gauge=340, tip_up=180, tip_down=180, boulder=120, truck=200)
for n, w in SIZE.items():
    im = Image.open(f'{S}{n}.png').convert('RGBA')
    im.resize((w, round(im.height * w / im.width)), Image.LANCZOS).save(f'{D}{n}.webp', quality=88, method=6)
for n in ('melons', 'goats', 'sofas', 'piano'): # the other loads, from assets-src/cargo
    Image.open(f'assets-src/cargo/{n}.png').convert('RGBA').resize((200, 160), Image.LANCZOS).save(f'{D}{n}.webp', quality=86, method=6)
b = Image.open(f'{S}boulder.png').convert('RGBA'); b.thumbnail((190, 150), Image.LANCZOS); f = Image.new('RGBA', (200, 160)); f.paste(b, ((200 - b.width) // 2, (160 - b.height) // 2)); f.save(D + 'stones.webp', quality=86, method=6)
print(sum(os.path.getsize(D + f) for f in os.listdir(D)) // 1024, 'KB')
