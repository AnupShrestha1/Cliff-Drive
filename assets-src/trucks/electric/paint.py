"""Paint the fleet livery, road grime, displays and metalwork on one UV atlas."""
from PIL import Image,ImageDraw,ImageFont,ImageOps
import numpy as np, random as r, math,json,os
from math import sin,cos,pi
os.chdir(os.path.dirname(os.path.abspath(__file__)))
r.seed(17)
rng=np.random.default_rng(11)
sheet=Image.new('RGB',(2048,2048),'#293533')
regions={}
GUTTER=8
UV_INSET=12  # matches the sampling window in build_truck.py
white='#edf6ff';ink='#091321';cream=white
def begin(name,x,y,w,h,c):
 global im,d,W,H
 W,H=w*2,h*2
 im=Image.new('RGB',(W,H),c); d=ImageDraw.Draw(im)
 regions[name]=[x,y,w,h]
def end(dirt=1):
 x,y,w,h=list(regions.values())[-1]
 a=np.array(im.resize((w,h),Image.Resampling.LANCZOS)).astype(float)
 def noise(k):
  return np.array(Image.fromarray(rng.normal(size=(max(2,h//k),max(2,w//k))).astype('f')).resize((w,h)))
 n=noise(2); g=noise(13); t=noise(43)
 a+=((noise(1)*4+n*4+t*6+g*3)*dirt)[:,:,None]
 if next(reversed(regions)) in ('cab','body'):
  v=np.linspace(0,1,h)
  shade=2-5*v**4-3*np.exp(-v*24)
  a+=(shade-shade.mean())[:,None,None]
  # Dither chroma so JPEG rounding doesn't shift the fleet colour.
  target=np.array([20,160,143] if next(reversed(regions))=='cab' else [43,54,64])
  a+=rng.normal(0,1.6,a.shape)
  a+=target+.5-a.mean(axis=(0,1))
 tile=np.uint8(np.clip(a,0,255))
 # Fit printed details into the new sampling window, preserving the plate
 # frame, gauge markings and visor text right out to their original edges.
 if next(reversed(regions)) in ('plate','sign','tail','bolt','dash','nav','chev','grill','lens'):
  size=(w-2*UV_INSET,h-2*UV_INSET)
  art=Image.fromarray(tile[2:-2,2:-2]).resize(size,Image.Resampling.LANCZOS)
  tile=np.pad(np.asarray(art),((UV_INSET,UV_INSET),)*2+((0,0),),mode='edge')
 # Each tile owns four pixels of the shared gap, including the corners.
 # PIL clips the extension at the outer boundary of the atlas.
 pad=GUTTER//2
 bleed=np.pad(tile,((pad,pad),(pad,pad),(0,0)),mode='edge')
 sheet.paste(Image.fromarray(bleed),(x-pad,y-pad))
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

def text(s,x,y,w,h,c=white,f='bahnschrift.ttf'):
 label(s,(x-w/2,y-h/2,w,h),c,f,None)


mint='#56f9d2'; dim='#85adc0'; ice='#ddfff7'
def bolt(x,y,w,h,c=mint):
 poly([(x+w*u,y+h*v) for u,v in [(.23,-.5),(-.45,.08),(-.06,.08),(-.25,.50),(.46,-.1),(.06,-.1)]],c)
def contours(x0,x1,col,period=39):
 for i in range(-15,65):
  d.line([(x,i*period+x*.18+93*sin(x/171+i*.054)+61*cos(x/96-i*.02)+21*sin(x/51+i*.151)) for x in range(x0,x1,5)],col,3)
def fade(a,b):
 for j in range(H):d.line((0,j,W,j),tuple(int(x+(y-x)*j/H) for x,y in zip(a,b)))
begin('dash',0,0,1232,420,ink)
fade((13,34,46),(4,12,22))
for i,x in enumerate([454,2010]):
 y=419
 for radius,w,c,a,b in [(372,4,'#65979e',141,399),(354,24,'#304754',141,399),(354,20,mint,141,[179,348][i]),(354,16,'#ff9960',375,399)]:
  d.arc((x-radius,y-radius,x+radius,y+radius),a,b,c,w)
 for j in range(37):
  a=(141+j*258/36)*pi/180
  def p(v):return (x+v*cos(a),y+v*sin(a))
  d.line([p(323),p(290 if j%6==0 else 309)],ice,7 if j%6==0 else 4)
  if j%6==0 and not i:
   s=str(j//6*20);text(s,*p(247),len(s)*29,39)
 if i:
  bolt(x,y-175,76,101)
  text('84%',x,y-12,300,121)
  text('327 km',x,y+149,235,62,mint)
  text('R A N G E',x,742,220,41,dim)
 else:
  text('0',x,y,116,167)
  text('km/h',x,y+151,161,56,mint)
  text('P   R   N   D',x,742,319,52,dim)
  d.rounded_rectangle((x-181,691,x-99,789),18,mint);text('P',x-140,741,39,56,ink)
text('14:36',1045,105,185,60)
text('18\u00b0C',1430,105,158,60)
text('READY',1232,243,246,60,mint)
for s in [-1,1]:
 d.line([(1232+s*96,348),(1232+s*239,633)],dim,8)
 for j in range(3):d.line((1232+s*(52+25*j),360+84*j,1232+s*(67+25*j),401+84*j),white,6)
d.rounded_rectangle((1160,403,1304,615),22,'#8fe9de',white,6)
d.rectangle((1173,445,1291,577),ink)
text('005 142 km',1232,742,332,51)
end(.025)

begin('nav',1240,0,792,420,ink)
fade((32,61,71),(13,33,50));contours(0,W,'#355560',53)
d.line([(10,940),(393,597),(512,407),(871,290),(1100,-11)],'#257294',54,joint='curve')
for j in range(3):
 d.line([(j*197,0),(j*197+330,360),(1100,470),(1545,740)],'#64808e',11)
route=[(592,860),(688,683),(999,539),(999,453),(807,368),(816,271),(1237,122),(1477,-10)]
d.line(route,ink,52,joint='curve');d.line(route,mint,31,joint='curve')
poly([(847,523),(815,691),(756,645),(674,641)],white,ink,6)
d.rounded_rectangle((25,25,661,248),33,ink)
d.line([(115,199),(115,121),(203,121)],white,20)
poly([(236,121),(181,69),(181,175)],white)
text('1.6 km',452,129,302,79,mint)
d.rectangle((0,717,W,H),ink)
text('18 min',212,776,230,55)
text('9.2 km',752,776,208,55,mint)
text('14:54',1367,776,184,55)
end(.04)

def slogan(k,x,y,w,h,words):
 begin(k,x,y,w,h,ink)
 fade((21,31,40),(9,16,23))
 contours(0,W,'#24333d',37)
 # The print has a matte centre with fine contour lines at the ends.
 for j in range(W):
  a=max(0,min(1,(min(j,W-j)-165)/570))
  if a: d.line((j,0,j,H),tuple(round(u*(1-a)+v*a) for u,v in zip((23,34,43),(13,21,29))))
 # replace hard termination with fading pin dots
 for s in (-1,1):
  for i in range(17):
   for j in range(16):
    xx=205+i*36+(j%2)*18
    rad=max(1,5-i*.28)
    oval(xx if s<0 else W-xx,22+j*40,rad,rad,'#34535a')
 bolt(H*.57,H*.48,H*.55,H*.76)
 d.line((H*1.04,H*.24,H*1.04,H*.74),'#548189',5)
 text(words,(W+H*.97)/2,H*.48,W-1.63*H,H*(.44 if k=='sign' else .40),'#fff9ec','bahnschrift.ttf')
 for i in range(3):
  u=W-132-44*i
  poly([(u,H*.86),(u+23,H*.86),(u+41,H*.80),(u+18,H*.80)],mint)
 d.line((H*1.34,H*.86,W-251,H*.86),mint,6)
 end(.14)
slogan('sign',0,428,2032,322,'ALL ROCK, NO SMOKE')
slogan('tail',0,758,1320,266,'SILENT. PLEASE LOOK.')
begin('plate',1328,758,704,150,'#007340')
d.rounded_rectangle((14,14,W-14,H-14),23,outline=ice,width=7)
text('GH 00 EV 0001',W/2,H/2,W-196,H-108,'#ffffff','ARIALNB.TTF')
for x in [59,W-59]:oval(x,H/2,11,11,'#bbc3c4')
end(.18)
begin('chev',1328,916,704,108,'#ffca24')
for x in range(-270,W+200,295):poly([(x,0),(x+146,0),(x+251,H),(x+105,H)],'#df2919')
end(.25)
begin('bolt',0,1032,244,244,'#111c23')
oval(244,244,219,219,None,mint,12);bolt(244,244,245,337)
end(.12)
begin('grill',252,1032,924,244,'#0d1319')
for j in range(18):
 y=j*29
 d.line((0,y,W,y),'#45515a',5)
 for x in range(j%2*21,W,42):d.line((x,y,x+8,y+29),'#303e47',5)
end(.26)
for i,c in enumerate(['#51eed3','#fe4911','#dce5e6','#acbbbe','#0b1016','#647381','#beffef','#ffb822']):
 begin(str(i),1184+212*(i%4),1032+126*(i//4),204,118,c);end(.15)
for i,(name,c) in enumerate([('cab','#14a08f'),('body','#2b3640'),('steel','#86929c'),('dark','#323d46'),('floor','#727c82'),('hub','#cdd6da')]):
 begin(name,i%3*492,1290+i//3*376,484,368,c)
 if i<2:
  for _ in range(750):
   x=r.randrange(W);y=int(H*(1-r.random()**3));a=r.randrange(-10,15)
   d.line((x,y,x+r.randint(-3,3),y+r.randrange(1,18)),tuple(int(c[j:j+2],16)+a for j in (1,3,5)),2)
 if i==4:
  for _ in range(820):
   x=r.randrange(W);y=r.randrange(H)
   d.line((x,y,x+r.randrange(-18,16),y+r.randrange(2,101)),r.choice(['#4b5358','#a1a4a2','#8a8277']),r.randrange(1,4))
 end([.28,.36,.53,.37,1.14,.32][i])
begin('cloth',1476,1290,560,365,'#53646b')
for i in range(-H,W*2,24):
 d.line((i,0,i+H//2,H),'#718189',4)
 d.line((i,0,i-H//2,H),'#34454d',4)
for x in [100,W-100]:
 for y in range(0,H,31):d.line((x,y,x,y+22),mint,10)
end(.56)
begin('rubber',1476,1666,302,368,'#212226');end(.47)
begin('lens',1788,1666,248,248,'#ebf8ff')
for x in range(0,W,32):d.line((x,0,x,H),'#b7d2df',4)
end(.09)
sheet.save('signwork.jpg',quality=92,subsampling=0)
json.dump(regions,open('layout.json','w'))
