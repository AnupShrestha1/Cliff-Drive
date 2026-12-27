"""Shrinks the painted steering wheels in assets-src/dash into public/dash. Run from the project folder.
They are the wheel under your thumb on a phone. The dashboards painted with them are no longer used: the driver's view shows the truck's own cab."""
import os
from PIL import Image
S, D = 'assets-src/dash/', 'public/dash/'
os.makedirs(D, exist_ok=True)
for t in ['tipper', 'hauler', 'euro', 'longnose']:
    im = Image.open(f'{S}wheel_{t}.png').convert('RGBA')
    im.resize((900, round(im.height * 900 / im.width)), Image.LANCZOS).save(f'{D}wheel_{t}.webp', quality=84, method=6)
print(sum(os.path.getsize(D + f) for f in os.listdir(D)) // 1024, 'KB')
