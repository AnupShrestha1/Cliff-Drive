from PIL import Image
from pathlib import Path
import json,struct
a=Image.new('RGB',(1200,5*225))
for i,p in enumerate(sorted(Path('renders').glob('*.png'))):
 a.paste(Image.open(p).resize((400,225)),(400*(i%3),225*(i//3)))
a.save('review.png')
b=open('traffic.glb','rb').read()
g=json.loads(b[20:20+struct.unpack_from('<I',b,12)[0]])
print(len(b),g['images'],[(m['name'],m.get('alphaMode')) for m in g['materials']])
for m in g['meshes']:
 print(m['name'],sum(g['accessors'][p['attributes']['POSITION']]['count'] for p in m['primitives']),sum(g['accessors'][p['indices']]['count'] for p in m['primitives'])//3)


from io import BytesIO
assert len(b)<=2500000
nodes=g['nodes']
roots={nodes[i]['name'] for i in g['scenes'][g['scene']]['nodes']}
assert roots==set('Bus Tanker Jeep Auto Barrel Hut Excavator Goat'.split())
assert len(nodes)==len(g['meshes'])==13
assert len(g['images'])==1
assert set(m['name'] for m in g['materials'])==set('Metal Glass Paint Art Dark Lamp Fur'.split())
for m in g['materials']:
 p=m['pbrMetallicRoughness']
 if m['name']=='Glass':assert m['alphaMode']=='BLEND' and abs(p['baseColorFactor'][3]-.35)<.001
 else:assert g['textures'][p['baseColorTexture']['index']]['source']==0
for n in nodes:
 print(n['name'],n.get('translation','origin'))
 if n['name']=='Goat':assert len(n['children'])==5
 if n['name'] in roots:assert not n.get('translation')
assert len(list(Path('renders').glob('*.png')))==14
for p in Path('renders').glob('*.png'):assert Image.open(p).size==(960,540)
print('Total',sum(g['accessors'][p['indices']]['count'] for m in g['meshes'] for p in m['primitives'])//3)

