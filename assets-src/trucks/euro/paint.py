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
 tile=np.uint8(np.clip(a,0,255))
 # Fit printed details into the new sampling window, preserving the plate
 # frame, gauge markings and visor text right out to their original edges.
 if next(reversed(regions)) in ('plate','name','dash','nav','chev','grill','lens'):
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

begin('dash',0,0,1240,460,ink)
blue='#67cbff'
for y in range(H):
 v=round(34*(1-y/H))
 d.line((0,y,W,y),(5,10+v//2,16+v))
for j,x in enumerate([483,1997]):
 y=456
 for a,b,w,c in [(135,405,10,'#618195'),(135,405,35,'#243d4d'),(135,223,17,blue),(365,405,20,'#ff602a')]:
  R=372 if w==10 else 354
  d.arc((x-R,y-R,x+R,y+R),a,b,c,w)
 for i in range(49):
  t=pi*(.75+i/32)
  def pt(l):return(x+l*cos(t),y+l*sin(t))
  d.line([pt(345),pt(304 if i%4==0 else 327)],white if i<42 else '#ff6630',7)
  if i%8==0:
   u,v=pt(257);s=str(i//8*(5 if j else 20))
   text(s,u,v,38*len(s),52)
 t=pi*(.75+(.4 if j else .015))
 d.line([pt(182),pt(351)],'#ff743e',17)
 text('12' if j else '0',x,y,151 if j else 80,117)
 text('rpm x100' if j else 'km/h',x,y+137,216 if j else 132,48,blue)
 for i in range(10):d.rectangle((x-186+38*i,781,x-153+38*i,806),blue if i<7-j else '#3b556c')
text('N',1240,283,115,151,'#89ffb9')
text('14:36',1090,106,167,49)
text('18 C',1400,106,132,49)
for i in (-1,1):
 x=1240+141*i
 d.line((x,381,x+i*44,610),white,10)
 d.line((x,610,x+i*41,710),white,10)
d.rounded_rectangle((1181,454,1299,657),12,'#507083',white,6)
d.rectangle((1191,576,1289,609),ink)
text('085142 km',1240,808,332,51)
end(.035)

begin('nav',1250,0,788,460,'#192638')
for i in range(-6,10):
 x=210*i
 d.line((x,0,x+410,H),'#314155',15)
 d.line((0,x,W,x-440),'#314155',15)
poly([(0,880),(550,421),(700,405),(943,0),(1160,0),(680,557),(0,940)],'#1c4962')
d.line([(310,H),(762,650),(650,386),(1320,87)],blue,32)
poly([(760,515),(770,709),(718,662),(625,697)],white,ink,5)
d.rectangle((0,0,640,172),'#165877')
text('1.6 km',316,86,362,86)
text('14:36',1377,784,277,82)
end(.05)
begin('plate',0,478,708,150,'#f6f6f0')
d.rounded_rectangle((10,10,W-10,H-10),24,outline=ink,width=12)
text('RDG 0003',W/2,H/2,W-225,H-99,'#0b1115','ARIALNB.TTF')
for x in [64,W-64]:oval(x,H/2,11,11,'#505050')
end(.28)
begin('chev',0,652,1560,159,'#ffda33')
for sign in (-1,1):
 for x in range(0,W//2+380,380):
  poly([(W//2+sign*(x+u),y) for u,y in [(0,0),(190,0),(442,H),(252,H)]],'#df241b')
end(.18)
begin('name',730,480,840,124,'#20272e')
text('R I D G E L I N E',W/2,H/2,W-104,H-80,white,'arialbd.ttf')
end(.16)
begin('grill',0,830,1520,380,'#11161a')
for y in range(0,H,25):
 d.line((0,y,W,y),'#353a3c',5)
 for x in range((y//25%2)*18,W,36):d.line((x,y,x+7,y+25),'#2d343a',4)
end(.14)
for i,c in enumerate(['#577790','#cb2a18','#e1e8e8','#b5bec5','#11161a','#65737d','#6cd3fc','#ffd457']):
 begin(str(i),1584+110*(i%4),493+100*(i//4),92,80,c);end(.19)
for i,(name,c) in enumerate([('cab','#e6e6e4'),('body','#e4e5e4'),('steel','#949ea5'),('dark','#343c43'),('floor','#747e83'),('hub','#c8cfd2')]):
 begin(name,i%3*492,1290+i//3*376,484,368,c)
 if i==4:
  for _ in range(460):
   x=r.randrange(W);y=r.randrange(H)
   d.line((x,y,x+r.randrange(-13,16),y+r.randrange(6,83)),r.choice(['#626b73','#858a8d']),r.randrange(1,4))
 end([.25,.29,.58,.39,.95,.39][i])
begin('cloth',1476,1290,560,365,'#425263')
for i in range(-H,W,18):
 d.line((i,0,i+H,H),'#596877',4)
 d.line((W-i,0,W-i-H,H),'#374552',4)
for x in [100,W-100]:d.line((x,0,x,H),'#96b5c4',9)
end(.48)
begin('rubber',1476,1666,302,368,'#212329');end(.51)
begin('lens',1788,1666,248,248,'#454340')
for i in range(244,0,-1):
 k=int(142+85*cos(i/41)+22*sin(i/7))
 oval(248,248,i,i,(k,k,min(k+6,255)))
for i in range(17):
 x=24+i*28
 h=int((233**2-(248-x)**2)**.5)
 d.line((x,248-h,x,248+h),'#959391',6)
 d.line((x+7,248-h,x+7,248+h),white,4)
oval(248,248,74,74,'#cedbe6','#827d68',6);oval(248,248,48,48,white)
end(.39)
sheet.save('signwork.jpg',quality=90,subsampling=2)
json.dump(regions,open('layout.json','w'))
