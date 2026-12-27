"""Draw the signwriter's sheet at double size, then stipple and weather."""
from PIL import Image,ImageDraw,ImageFont,ImageOps
import numpy as np, random as r, math,json,os
from math import sin,cos,pi
os.chdir(os.path.dirname(os.path.abspath(__file__)))
r.seed(17)
rng=np.random.default_rng(11)
sheet=Image.new('RGB',(2048,2048),'#293533')
regions={}
cream='#fff1b3';gold='#ffbc16';red='#c52718';ink='#091a2e';teal='#06636a';mint='#72e2bf';white='#fffadc'
def begin(name,x,y,w,h,c):
 global im,d,W,H
 W,H=w*2,h*2
 im=Image.new('RGB',(W,H),c); d=ImageDraw.Draw(im)
 regions[name]=[x,y,w,h]
def end(dirt=1):
 name=list(regions)[-1]
 x,y,w,h=regions[name]
 a=np.array(im.resize((w,h),Image.Resampling.LANCZOS)).astype(float)
 def noise(k):
  return np.array(Image.fromarray(rng.normal(size=(max(2,h//k),max(2,w//k))).astype('f')).resize((w,h)))
 v,u=np.mgrid[0:h,0:w]
 edge=np.minimum.reduce([v,u,h-v-1,w-u-1])
 n=noise(2); g=noise(13); t=noise(43)
 a+=((noise(1)*2+n*3+t*5+g*3)*dirt)[:,:,None]
 m=np.clip(((v/h)**4*.32+np.exp(-edge/12)*.15+g*.063+t*.075+n*.05)*dirt,0,.67)[:,:,None]
 a=a*(1-m)+m*[172,136,99]
 mask=(n+.52*g+.43*t+np.exp(-edge/5)*2.45>4.2-.64*dirt)
 a[mask]=np.array([91,55,35])+noise(2)[mask,None]*16
 if name in ('cab','body'):
  # Compensate for the blue shift when the green tile is JPEG-encoded.
  target=[31,122,68.55] if name=='cab' else [242,180,28]
  for i in range(4):a=np.clip(a+target-a.mean((0,1)),0,255)
 tile=np.uint8(np.clip(a+.5,0,255))
 sheet.paste(Image.fromarray(np.pad(tile,((4,4),(4,4),(0,0)),mode='edge')),(x-4,y-4))
def poly(points,c,line=None,l=3):
 d.polygon(points,c)
 if line:d.line(points+[points[0]],line,l,joint='curve')
def oval(x,y,a,b,c,o=None,l=3):d.ellipse((x-a,y-b,x+a,y+b),c,o,l)
def label(s,rect,c=cream,font='impact.ttf',outline=ink,border=4,shadow=None):
 f=ImageFont.truetype('C:/Windows/Fonts/'+font,150)
 a,b,e,g=f.getbbox(s); mask=Image.new('L',(e-a+10,g-b+10))
 ImageDraw.Draw(mask).text((5-a,5-b),s,255,font=f)
 x,y,w,h=map(int,rect)
 m=mask.crop(mask.getbbox()).resize((w,h),Image.Resampling.LANCZOS)
 if shadow: im.paste(shadow,(x+border*2,y+border*3),m)
 if outline:
  for i in range(12):im.paste(outline,(int(x+border*cos(i*pi/6)),int(y+border*sin(i*pi/6))),m)
 im.paste(c,(x,y),m)
def flower(x,y,a,c=red):
 for i in range(8):
  t=i*pi/4;oval(x+cos(t)*a*.65,y+sin(t)*a*.65,a*.33,a*.33,c,cream,2)
 oval(x,y,a*.36,a*.36,gold,ink)

pine='#083733';scarlet='#df301d'
def border():
 for i,col,l in [(9,ink,13),(18,gold,7),(29,cream,3)]:
  d.rounded_rectangle((i,i,W-i,H-i),42-i,outline=col,width=l)
def crown(x,y,a):
 def P(u,v):return (x+u*a,y+v*a)
 poly([P(-1,-.5),P(-.42,0),P(0,-.8),P(.42,0),P(1,-.5),P(.75,.49),P(-.75,.49)],gold,cream,5)
 d.line([P(-.72,.65),P(.72,.65)],gold,11)
 for i in (-1,0,1):
  oval(*P(i,-.55 if i else -.87),a*.092,a*.092,cream)
  oval(*P(i*.45,.22),a*.079,a*.079,scarlet)
def spray(x,y,s,t,scale):
 def P(u,v):return (x+s*scale*u,y+t*scale*v)
 d.line([P(i,29*sin(i/64)) for i in range(320)],gold,5)
 for i in (40,126,219):
  v=29*sin(i/64)
  poly([P(i,v),P(i+30,v-35),P(i+86,v-49),P(i+52,v-12)],mint)
  poly([P(i,v),P(i+32,v+33),P(i+71,v+42),P(i+52,v+9)],'#45af76')
 flower(*P(328,-25),43*scale,scarlet)
def diamond(x,y,r,c):
 poly([(x-r,y),(x,y-r),(x+r,y),(x,y+r)],c,cream,3)
begin('sidesign',0,0,2040,420,pine);border()
for s in (-1,1):
 x=W/2+s*1677
 for i,c in [(296,ink),(278,gold),(249,scarlet),(198,cream),(158,teal),(127,ink)]:oval(x,420,i,i,c)
 flower(x,420,113,scarlet)
 for j in range(16):
  a=j*pi/8;oval(x+222*cos(a),420+222*sin(a),8,8,cream)
 for y,t in [(111,1),(729,-1)]:
  spray(x-s*93,y,-s,t,.98)
  poly([(x-s*438,y-5),(x-s*1310,y-13),(x-s*1554,y),(x-s*1310,y+13),(x-s*438,y+5)],gold)
  diamond(W/2+s*78,y,24,mint)
  flower(W/2,y,48)
for txt,x,w in [('SMALL',719,916),('BUT',1743,568),('TOUGH',2414,947)]:
 label(txt,(x,208,w,375),gold,'ROCKEB.TTF',ink,17,scarlet)
 label(txt,(x,208,w,375),cream if txt=='BUT' else '#ffcb42','ROCKEB.TTF',white,3)
end(.58)
begin('tail',0,428,1440,484,pine);border()
for s in [-1,1]:
 x=W/2+s*1217
 for y,t in [(103,1),(865,-1)]:
  spray(x,y,-s,t,1.14)
 for y in (221,701):diamond(x,y,31,mint)
 for i,c in [(158,gold),(142,red),(119,cream),(96,teal)]:oval(x,460,i,i,c)
 flower(x,460,86,scarlet)
 for y in [117,864]:
  poly([(x-s*464,y),(x-s*978,y-12),(x-s*1120,y),(x-s*978,y+12)],gold)
  diamond(W/2,y,34,red)
label('HORN PLEASE',(427,206,2008,318),white,'ROCKEB.TTF',ink,16,scarlet)
label('I AM ONLY LITTLE',(626,625,1628,137),gold,'arialbd.ttf',ink,7)
for x in [486,W-486]:flower(x,687,62)
end(.56)
begin('sign',0,920,1440,259,'#9e1b14');border()
for x in (263,W-263):crown(x,265,147)
label('LITTLE KING',(508,119,W-1016,249),white,'ROCKEB.TTF',ink,14,'#621021');end(.43)
begin('plate',1448,428,592,124,gold)
d.rounded_rectangle((10,10,W-10,H-10),20,outline=ink,width=10)
label('GH 00 TW 0003',(51,37,W-102,H-74),ink,'ARIALNB.TTF',None);end(.24)
begin('lace',0,1187,628,90,ink)
for i in range(10):
 x=63+125*i
 poly([(x-65,90),(x,9),(x+65,90),(x,171)],teal,gold,6);flower(x,90,42)
for y in (7,172):d.line((0,y,W,y),cream,7)
end(.4)
begin('tape',636,1187,360,90,red)
for i in range(-150,720,180):poly([(i,0),(i+90,0),(i+170,H),(i+80,H)],gold)
end(.5)
begin('dial',1448,560,592,592,'#142225')
x=y=592
for a,c in [(0,'#c8a164'),(13,ink),(26,'#112124')]:oval(x,y,x-a,x-a,c)
for i in range(61):
 t=pi*(.80+i*1.40/60)
 def pt(l):return(x+l*cos(t),y+l*sin(t))
 d.line([pt(546),pt(446 if i%5==0 else 505)],cream if i<50 else scarlet,13 if i%5==0 else 6)
 if not i%10:
  u,v=pt(356);num=str(i*2);w=len(num)*64
  label(num,(u-w/2,v-53,w,106),white,'arialbd.ttf',None)
label('km/h',(493,362,198,69),gold,'arialbd.ttf',None)
d.rectangle((391,821,793,927),fill=ink,outline=cream,width=7)
for i,ch in enumerate('037284'):
 if i==5:d.rectangle((724,826,787,922),cream)
 label(ch,(404+i*66,839,40,70),ink if i==5 else cream,'arialbd.ttf',None)
t=3.53
poly([pt(485),(567,636),pt(-123),(619,550)],'#ff541c',red)
oval(x,y,58,58,cream);oval(x,y,46,46,ink)
for j,c in enumerate((mint,gold,scarlet)):oval(493+j*99,989,27,27,c)
end(.06)
begin('flap',1004,1187,432,90,'#201e20')
for s in [-1,1]:
 x=W/2+s*100
 poly([(x,76),(x+s*289,58),(x+s*289,94),(x,94)],gold)
 poly([(x,114),(x+s*289,111),(x+s*289,141)],red)
crown(432,91,77);end(.86)
begin('trim',1448,1160,592,117,pine)
for s in [-1,1]:
 spray(W/2+s*101,120,s,1,1.18)
flower(W/2,120,91)
for y in [13,215]:d.line((0,y,W,y),gold,8)
end(.52)
for i,(name,c) in enumerate([('cab','#1f7a45'),('body','#f2b41c'),('steel','#a5a6a0'),('dark','#2b3034'),('floor','#786b5a'),('hub','#ddd4bc')]):
 begin(name,i%3*492,1290+i//3*376,484,368,c)
 for _ in range(43 if i!=4 else 530):
  x=r.randrange(W);y=r.randrange(H)
  if i==4:
   d.line((x,y,x+r.randrange(-40,19),y+r.randrange(12,138)),r.choice(['#4a4036','#948575']),r.randrange(1,3))
  else:
   d.line((x,y,x+r.randrange(-15,15),y+r.randrange(3,29)),r.choice(['#695641','#ccb58b']),r.randrange(1,3))
 end((1.33 if i==4 else .72) if i>1 else .54)
begin('cloth',1476,1290,560,365,'#7e4028')
for i in range(0,W,112):
 for a,c,w in [(0,'#411f19',10),(9,'#ae6942',4)]:d.line((i+a,0,i+a,H),c,w)
 for j in range(0,H,17):d.line((i+16,j,i+16,j+8),'#dca879',2)
end(.48)
begin('rubber',1476,1666,302,368,'#272628')
# top half used for tread and seals, dust gathers towards the bottom of the skirts
for i in range(9700):
 y=H-int((r.random()**1.88)*356)
 x=r.randrange(W);a=r.uniform(1,4)
 oval(x,y,a,a*1.3,r.choice(['#705443','#8d7965','#695246','#453c31','#403930']))
end(.67)
regions['mud']=[1476,1850,302,184]
regions['rubber']=[1476,1666,302,174]
regions['tyre']=[1476,1712,302,282]
for i,c in enumerate([red,gold,mint,cream,'#16884c','#541f16',ink,white]):
 begin(str(i),1788+i*32,1922,24,120,c);end(.25)
begin('lens',1788,1666,248,248,'#454340')
for i in range(244,0,-1):
 k=int(142+85*cos(i/41)+22*sin(i/7))
 oval(248,248,i,i,(k,k,min(k+6,255)))
for i in range(17):
 x=24+i*28
 h=int((233**2-(248-x)**2)**.5)
 d.line((x,248-h,x,248+h),'#959391',6)
 d.line((x+7,248-h,x+7,248+h),white,4)
oval(248,248,74,74,'#cfcbac','#827d68',6);oval(248,248,48,48,white)
end(.39)
sheet.save('signwork.jpg',quality=88,subsampling=2)
json.dump(regions,open('layout.json','w'))
