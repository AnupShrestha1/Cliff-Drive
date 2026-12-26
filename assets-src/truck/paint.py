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
 x,y,w,h=list(regions.values())[-1]
 a=np.array(im.resize((w,h),Image.Resampling.LANCZOS)).astype(float)
 def noise(k):
  return np.array(Image.fromarray(rng.normal(size=(max(2,h//k),max(2,w//k))).astype('f')).resize((w,h)))
 v,u=np.mgrid[0:h,0:w]
 edge=np.minimum.reduce([v,u,h-v-1,w-u-1])
 n=noise(2); g=noise(13); t=noise(43)
 a+=((noise(1)*4+n*4+t*6+g*3)*dirt)[:,:,None]
 m=np.clip(((v/h)**4*.32+np.exp(-edge/14)*.24+g*.063+t*.075+n*.05)*dirt,0,.67)[:,:,None]
 a=a*(1-m)+m*[172,136,99]
 mask=(n+.52*g+.43*t+np.exp(-edge/5)*2.45>4.2-.64*dirt)
 a[mask]=np.array([91,55,35])+noise(2)[mask,None]*16
 sheet.paste(Image.fromarray(np.uint8(np.clip(a,0,255))),(x,y))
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
def trim():
 for a,c in [(2,ink),(10,gold),(15,red),(24,cream),(27,ink)]:d.rectangle((a,a,W-a,H-a),outline=c,width=8 if a!=24 else 3)
 for x in (41,W-41):
  for y in (41,H-41):flower(x,y,31)
def lotus(x,y,a):
 for i in (-3,3,-2,2,-1,1,0):
  t=i*.46;L=a*(1-.1*abs(i))
  def p(u,v):return (x+L*(sin(t)*v+cos(t)*u),y+L*(-cos(t)*v+sin(t)*u))
  poly([p(0,0),p(-.21,.37),p(-.16,.68),p(0,1),p(.16,.68),p(.21,.37)],'#fc4164',cream,5)
  poly([p(0,0),p(-.12,.45),p(0,.83),p(.08,.48)],'#970d48')
 oval(x,y,a*.72,a*.071,mint,ink)
 for j in range(3):oval(x,y+20+j*13,a*(.6-j*.13),3,cream)
for j in range(3):
 begin(['hills','bird','lotus'][j],j*680,0,672,500,teal)
 d.rounded_rectangle((45,50,W-45,H-50),130,'#063547',mint,8)
 if j==0:
  for i in range(36):
   a=i*pi/18
   poly([(670,515)]+[(670+cos(b)*635,515+sin(b)*428) for b in (a,a+pi/18)],['#ff7727','#ffb419'][i%2])
  oval(670,428,228,228,cream,red,13)
  for k,c in enumerate(['#545ba1','#154065','#0b776c','#092f3d']):
   z=540+k*99
   pts=[(63,z),(230,z-212+k*38),(488,z+18),(710,z-75),(874,z+10),(1060,z-248+k*60),(1280,z-26)]
   poly(pts+[(1280,887),(63,887)],c,ink,6)
   for x,y in pts[1:-1:2]:poly([(x-58,y+82),(x,y),(x+93,y+88),(x+32,y+54),(x+18,y+72),(x,y+48)],white if k<2 else mint)
  poly([(650,660),(800,714),(527,768),(935,887),(390,887),(443,769),(728,712)],'#47bdd1',cream)
  for x in [125,200,280,1034,1120,1200]:
   for y in (790,730,670):poly([(x,y-125),(x-64,y+43),(x+64,y+43)],ink,mint)
 elif j==1:
  for k in [0,1]:
   for i in range(15-k*5):
    t=(i/(14-k*5)-.5)*2.76
    x=670+sin(t)*(540-k*168);y=740-cos(t)*(540-k*168)
    d.line((670,792,x,y),mint,9)
    for m,c in enumerate(['#29b884',gold,'#1c98b8','#132686']):
     oval(x,y+12*m,78-m*17,105-m*22,c,cream,3)
  oval(647,751,240,104,'#093391',cream,10)
  pts=[(585,798),(504,704),(527,630),(640,566),(669,511),(648,421),(640,360),(686,318),(779,336),(801,380),(763,426),(728,451),(761,571),(734,651),(675,714)]
  poly(pts,'#234acc',cream,9)
  poly([(778,409),(796,363),(884,419)],gold,ink)
  oval(744,370,28,20,white);oval(748,370,13,14,ink)
  for i in range(3):d.line((693,331,626+i*48,259),cream,5);oval(626+i*48,252,20,24,red,gold)
  for i in range(4):oval(755+i*45,767-i*22,89-i*11,56-i*6,['#19a68b',gold,red,mint][i],cream)
 else:
  for i in range(16):
   t=i*pi/8;oval(672+cos(t)*492,513+sin(t)*330,18,18,gold)
  for x in [230,1114]:lotus(x,702,214)
  lotus(672,766,568)
 trim();end()
begin('tail',0,508,1370,446,'#082f49')
trim()
for x in (172,2568):
 lotus(x,543,175);flower(x,235,70)
for y in (113,632):
 d.line((320,y,2420,y),gold,9)
 for x in range(357,2410,67):poly([(x,y-32),(x+22,y),(x,y+32),(x-22,y)],red,cream)
oval(1260,376,222,235,red,gold,12)
for s,x,w in [('HORN',298,692),('OK',1105,306),('PLEASE',1536,885)]:label(s,(x,209,w,330),gold if s=='OK' else white,'impact.ttf',ink,13,'#ef4222')
label('USE  DIPPER  AT  NIGHT',(464,701,1812,115),gold,'arialbd.ttf')
end()
begin('sign',0,962,1340,146,red)
d.rectangle((9,8,W-9,H-9),outline=gold,width=12)
for x in [146,W-146]:flower(x,147,106,teal)
label('GOODS   CARRIER',(351,46,1978,180),white,'arialbd.ttf',ink,9,'#7a0915');end(.64)
begin('permit',1380,508,656,220,red);trim();label('ALL INDIA',(124,74,1064,140),white,'arialbd.ttf',ink,6);label('P E R M I T',(195,248,922,110),gold,'arialbd.ttf');end()
begin('plate',1380,736,656,133,gold);d.rectangle((7,6,W-8,H-7),outline=ink,width=11);label('GH 00 AT 0001',(47,42,W-94,H-84),ink,'ARIALNB.TTF',None);end(.6)
begin('stop',1380,877,656,133,red);label('STOP',(35,43,646,178));label('रुको',(777,22,469,218),gold,'Nirmala.ttc');end()
begin('eye',0,1116,512,165,'#ec8217')
poly([(18,38),(294,83),(530,191),(761,99),(990,80),(932,169),(595,246),(226,236)],ink)
poly([(134,115),(380,131),(625,174),(881,126),(768,187),(351,220)],white)
oval(506,165,88,81,teal,ink,12);oval(504,165,56,54,ink);oval(531,141,18,18,white)
poly([(91,259),(656,258),(982,175),(638,302)],red);end()
begin('tape',520,1116,512,56,red)
for i in range(0,1024,256):d.rectangle((i,0,i+127,H),gold)
end()
begin('lace',520,1180,512,96,ink)
for i in range(8):
 x=64+i*128
 poly([(x-64,96),(x,11),(x+64,96),(x,179)],teal,gold,6);flower(x,96,43)
for y in (8,184):d.line((0,y,W,y),cream,8)
end()
for i,(name,c) in enumerate([('cab','#fa941b'),('body','#0a6670'),('steel','#7c8079'),('dark','#303236'),('floor','#70655a'),('hub','#ba371e')]):
 begin(name,i%3*492,1290+i//3*376,484,368,c)
 for _ in range(105 if i!=4 else 370):
  x=r.randrange(W);y=r.randrange(H)
  if i==4:
   d.line((x,y,x+r.randrange(-40,19),y+r.randrange(12,138)),r.choice(['#4a4036','#948575']),r.randrange(1,3))
  else:d.line((x,y,x+r.randrange(-10,10),y+r.randrange(6,102)),r.choice(['#4a3528','#b69979']),r.randrange(1,4))
 end(1.6 if i>0 else .88)
begin('dash',1040,1116,992,165,'#171c20')
for j,(x,R) in enumerate([(198,145),(490,108),(785,108),(1085,108),(1392,108),(1750,145)]):
 y=165
 for a,c in [(0,'#889187'),(6,ink),(15,'#242429')]:oval(x,y,R-a,R-a,c)
 for i in range(41):
  t=pi*(.78+i*.036)
  def pt(l):return(x+l*cos(t),y+l*sin(t))
  d.line([pt(R-20),pt(R-40 if i%5==0 else R-27)],cream if i<34 else red,4)
  if not i%5:
   u,v=pt(R-59);label(str(i*3 if j==0 else i),(u-12,v-10,23,20),white,'arialbd.ttf',None)
 t=[2.45,4.5,3.7,5.2,4.4,3.36][j];d.line([pt(-18),pt(R-32)],'#ff5216',7);oval(x,y,15,15,'#ae9875')
 label(['km/h','FUEL','OIL','AIR','TEMP','RPM x100'][j],(x-35,y+31,70,18),cream,'arialbd.ttf',None)
end(.1)
begin('cloth',1476,1290,560,365,'#2a4a52')
for i in range(-H,W,60):
 for k in (1,-1):d.line((i if k>0 else W-i,0,i+H if k>0 else W-i-H,H),'#677374',5)
for i in range(0,W,120):d.line((i,0,i,H),'#ca7833',6)
end(.46)
begin('rubber',1476,1666,302,368,'#272628');end(.59)
for i,c in enumerate([red,gold,mint,cream,'#16884c','#541f16',ink,white]):
 begin(str(i),1350+i*80,1020,72,80,c);end(.25)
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
sheet.save('signwork.jpg',quality=87,subsampling=2)
# Traffic-only shallow relief on the wheel dish.
begin('dish',1788,1922,248,120,'#3c3833')
for a,c in [(240,'#a2927d'),(227,'#b93718'),(213,'#bfae9e'),(204,'#4d4843'),(193,'#817365')]:
 oval(248,120,a,a*.48,c)
for i in range(8):
 t=i*pi/4;x=248+155*cos(t);y=120+74*sin(t)
 oval(x,y,28,14,'#282321','#b6a191')
oval(248,120,115,55,'#ae2c16','#511c0b',7)
for i in range(8):
 t=i*pi/4;oval(248+93*cos(t),120+44*sin(t),14,7,'#e2d7c2','#372d26')
end(.8)
sheet.resize((768,768),Image.Resampling.LANCZOS).save('traffic.jpg',quality=81)
json.dump(regions,open('layout.json','w'))
