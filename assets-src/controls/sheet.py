"""Lays every control on mid-blue to look at: python sheet.py"""
import os
from PIL import Image
os.chdir(os.path.dirname(os.path.abspath(__file__)))
names = [f for f in sorted(os.listdir('.')) if f.endswith('.png') and f != 'sheet.png']
S = Image.new('RGBA', (1500, 1000), '#3b78b5'); x = y = 10; row = 0
for n in names:
    im = Image.open(n).convert('RGBA'); im.thumbnail((280, 300))
    if x + im.width > 1490: x = 10; y += row + 10; row = 0
    S.alpha_composite(im, (x, y)); x += im.width + 12; row = max(row, im.height)
S.save('sheet.png'); print(names)
