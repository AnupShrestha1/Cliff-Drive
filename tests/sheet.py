"""python tests/sheet.py out.jpg cols name name ... : puts lab screenshots side by side"""
import sys
from PIL import Image
out, cols, names = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
ims = [Image.open(f'node_modules/.shots/{n}.jpg').convert('RGB') for n in names]
W = 1920 // cols; hs = [round(i.height * W / i.width) for i in ims]; H = max(hs)
s = Image.new('RGB', (W * cols, H * -(-len(ims) // cols)))
for k, i in enumerate(ims): s.paste(i.resize((W, hs[k]), Image.LANCZOS), ((k % cols) * W, (k // cols) * H))
s.save(out, quality=88)
