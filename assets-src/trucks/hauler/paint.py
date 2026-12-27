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
 a+=((noise(1)*2+n*3+t*5+g*3)*dirt)[:,:,None]
 m=np.clip(((v/h)**4*.32+np.exp(-edge/12)*.15+g*.063+t*.075+n*.05)*dirt,0,.67)[:,:,None]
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
green='#198353'
pine='#0a513c'
def vine(x,y,s):
 for j in range(6):
  a=x+28*sin(j*1.6)*s;b=y-91*j
  poly([(a,b),(a+58*s,b-43),(a+83*s,b-112),(a+18*s,b-63)],mint,pine)
  if j: d.line([last,(a,b)],gold,6)
  if j%2:flower(a,b,39,'#ef2858')
  last=(a,b)
def frame():
 for v,c,w in [(16,pine,9),(31,mint,4),(47,gold,4)]:
  d.rounded_rectangle((v,v,W-v,H-v),92-v,outline=c,width=w)
 for x in (70,W-70):
  for y in (70,H-70):flower(x,y,33)
def cow(x,y,S,flip,c):
 # profile, turned head, long ears, dewlap and dangling bell
 def P(u,v):return (x+u*S*flip,y+v*S)
 def line(pts,c=ink,w=5):d.line([P(*p) for p in pts],c,int(S*w),joint='curve')
 def shape(pts,k=c):poly([P(*p) for p in pts],k,ink,max(2,int(S*5)))
 def E(u,v,a,b,k):oval(*P(u,v),S*a,S*b,k,ink,max(2,int(S*4)))
 line([(152,-235),(196,-211),(215,-116),(233,-68)],ink,12)
 shape([(224,-75),(245,-79),(259,-33),(240,-42)],ink)
 for a,t in [(102,1),(-101,-1),(125,-1),(-131,1)]:
  v=30*t;u=41*t
  shape([(a-24,-147),(a+24,-149),(a+v+11,-71),(a+u+9,-8),(a+u-10,-8),(a+v-12,-63)],'#c3bca4' if t>0 else c)
  shape([(a+u-12,-17),(a+u+10,-17),(a+u+12,0),(a+u-22,0)],ink)
 E(69,-118,43,25,'#efa784')
 shape([(-167,-251),(-116,-291),(-66,-285),(-39,-259),(94,-266),(152,-249),(175,-211),(159,-159),(139,-134),(95,-147),(18,-111),(-68,-117),(-119,-135),(-147,-115),(-177,-155),(-212,-237)])
 line([(-154,-166),(-95,-237),(-28,-226),(47,-249)],red,20)
 shape([(-95,-251),(30,-246),(15,-168),(-76,-170)],'#e93a4c')
 shape([(-82,-239),(19,-235),(4,-180),(-67,-181)],'#153f7b')
 oval(*P(-36,-209),21*S,21*S,gold)
 for j in range(5):line([(-71+18*j,-169),(-73+18*j,-144)],gold,7)
 E(-164,-160,13,17,gold)
 for s in [-1,1]:
  a=-203
  shape([(a+24*s,-286),(a+64*s,-326),(a+65*s,-363),(a+42*s,-332),(a+9*s,-311)],'#896357')
  shape([(a+39*s,-287),(a+111*s,-309),(a+96*s,-272),(a+56*s,-257)],'#edb397')
 shape([(-266,-280),(-246,-311),(-204,-317),(-159,-304),(-144,-262),(-180,-189),(-228,-187)])
 for u in (-237,-176):E(u,-268,9,12,ink)
 E(-205,-202,37,21,'#de9683')
 for u in (-223,-191):E(u,-205,5,4,ink)
begin('herd',0,0,390,600,green)
frame()
oval(390,548,280,375,pine,'#b5eabb',6)
for s in [-1,1]:vine(363+259*s,993,-s)
oval(390,935,230,34,'#102e26')
cow(425,776,1.13,1,white)
cow(354,938,.69,-1,'#fff1ce')
for x in [143,635]:flower(x,1040,51)
lotus(390,1108,132)
flower(390,150,65,'#f45c4e');end(.67)
begin('bird',398,0,390,600,green);frame()
oval(390,568,279,423,pine,mint,6)
for k in range(3):
 for i in range(13-k*3):
  t=(i/(12-3*k)-.5)*2.95
  x=388+sin(t)*(302-k*75);y=754-cos(t)*(492-k*122)
  d.line((390,865,x,y),gold,5)
  for a,c in enumerate(['#05b991',gold,'#149dbb','#19206e']):
   oval(x,y+7*a,47-a*10,68-14*a,c,cream,3)
for x in [325,399]:
 d.line((x,810,x+12,941,x+55,953),gold,10)
oval(398,786,165,92,'#142fa3',cream,7)
poly([(419,826),(493,739),(473,655),(393,592),(387,539),(423,493),(413,445),(380,421),(310,427),(283,459),(298,513),(337,534),(312,642),(335,709)],'#2250c6',cream,8)
poly([(296,459),(219,502),(301,494)],gold,ink)
oval(334,469,23,17,white);oval(330,469,12,12,ink)
for i in range(3):
 d.line((374,430,344+i*46,353),cream,5);oval(344+i*46,345,19,24,red,gold)
for i in range(4):oval(432+i*44,781-i*21,81-i*10,60-i*7,['#19a68b',gold,red,mint][i],cream)
for x in [150,620]:flower(x,975,61)
lotus(390,1092,141);end(.67)
# Slab letters drawn on a 60 by 100 grid, with a displaced red and navy shadow
glyphs={
'H':[(0,0),(18,0),(18,39),(42,39),(42,0),(60,0),(60,100),(42,100),(42,57),(18,57),(18,100),(0,100)],
'I':[(0,0),(40,0),(40,14),(30,14),(30,86),(40,86),(40,100),(0,100),(0,86),(10,86),(10,14),(0,14)],
'L':[(0,0),(20,0),(20,83),(39,83),(40,68),(56,68),(56,100),(0,100)],
'S':[(10,0),(51,0),(60,11),(60,32),(41,32),(41,16),(19,16),(19,36),(51,47),(60,58),(60,90),(50,100),(9,100),(0,90),(0,67),(18,67),(18,84),(41,84),(41,63),(8,51),(0,41),(0,12)],
'T':[(0,0),(62,0),(62,29),(49,29),(48,16),(41,16),(41,100),(21,100),(21,16),(14,16),(13,29),(0,29)],
'O':[(11,0),(50,0),(60,12),(60,89),(49,100),(11,100),(0,89),(0,12)],
'N':[(0,0),(20,0),(43,62),(43,0),(60,0),(60,100),(41,100),(17,40),(17,100),(0,100)],
'E':[(0,0),(55,0),(55,17),(19,17),(19,40),(47,40),(47,57),(19,57),(19,83),(55,83),(55,100),(0,100)],
'C':[(10,0),(50,0),(60,10),(60,36),(41,36),(41,17),(19,17),(19,83),(41,83),(41,65),(60,65),(60,89),(50,100),(10,100),(0,90),(0,11)],
'A':[(13,0),(47,0),(60,100),(41,100),(38,78),(21,78),(19,100),(0,100)],
'R':[(0,0),(49,0),(60,12),(60,49),(48,60),(63,100),(41,100),(28,62),(19,62),(19,100),(0,100)]}
holes={'R':[(19,16),(40,16),(40,45),(19,45)],'A':[(30,15),(37,62),(23,62)],'O':[(19,16),(41,16),(41,84),(19,84)]}
for j,word in enumerate(('HILL','STONE','CARRIER')):
 begin(word,796+j*416,0,408,600,green)
 frame()
 for y in [291,902]:
  for s in [-1,1]:
   poly([(408+312*s,y),(408+79*s,y-13),(408+79*s,y+12)],gold)
  flower(408,y,56)
 for y in [133,1070]:
  for s in [-1,1]:
   for i in range(3):
    x=408+s*(45+i*75)
    poly([(x,y-19),(x+20,y),(x,y+19),(x-20,y)],mint)
 widths=[max(x for x,y in glyphs[c])+10 for c in word]
 for i,ch in enumerate(word):
  def letter(pts,off):
   return [(72+661*(sum(widths[:i])+x+.044*(100-y))/(sum(widths)-10)+off,456+y*2.79+off*1.62+22*cos(pi*(i+.5)/len(word)*2)) for x,y in pts]
  for off,c,b,w in [(14,red,ink,12),(0,gold,ink,10),(0,gold,white,4)]:poly(letter(glyphs[ch],off),c,b,w)
  pts=letter(glyphs[ch],0);d.line(pts[:2],white,10)
  if ch in holes:poly(letter(holes[ch],0),pine,ink,6)
 end(.71)
begin('tail',0,610,1310,428,'#0a5345')
trim()
for x in (190,W-190):
 lotus(x,621,166);flower(x,283,82)
for y in (137,592):
 d.line((335,y,W-335,y),gold,10)
 for x in range(370,W-334,72):poly([(x,y-24),(x+18,y),(x,y+24),(x-18,y)],red,cream)
oval(1223,369,220,235,red,gold,12)
for s,x,w in [('HORN',302,648),('OK',1070,295),('PLEASE',1507,812)]:label(s,(x,229,w,292),gold if s=='OK' else white,'ROCKEB.TTF',ink,12,'#df4b21')
label('U S E    D I P P E R    A T    N I G H T',(453,659,1690,103),gold,'arialbd.ttf')
end(.85)
begin('sign',0,1048,1020,132,'#c34718')
for i,c in [(5,gold),(17,cream)]:d.rectangle((i,i,W-i,H-i),outline=c,width=5)
for x in [128,W-128]:flower(x,132,94,teal)
label('GOODS   CARRIER',(302,55,1428,144),white,'ROCKEB.TTF',ink,7,'#862008');end(.45)
begin('plate',1040,1048,620,116,gold);d.rectangle((7,6,W-8,H-7),outline=ink,width=11);label('GH 00 BH 0002',(51,35,W-102,H-70),ink,'ARIALNB.TTF',None);end(.35)
begin('stop',1670,1048,360,116,red);label('STOP',(50,31,620,168),'#ffffff','arialbd.ttf');end(.5)
begin('lace',0,1188,628,90,ink)
for i in range(10):
 x=63+125*i
 poly([(x-65,90),(x,9),(x+65,90),(x,171)],teal,gold,6);flower(x,90,42)
for y in (7,172):d.line((0,y,W,y),cream,7)
end(.46)
begin('tape',642,1188,360,90,red)
for i in range(0,720,180):d.rectangle((i,0,i+89,H),gold)
end()
begin('white',1320,610,354,428,'#e1e3dc')
for j in range(90):
 x=r.randrange(W);y=r.randrange(H)
 d.line((x,y,x+r.randrange(-6,6),y+r.randrange(2,54)),'#c4bbb2',2)
end(.84)
begin('wood',1684,610,352,428,'#bc461c')
for i in range(300):
 x=r.randrange(W);y=r.randrange(H)
 d.line((x,y,x+r.randrange(-6,6),y+r.randrange(12,356)),r.choice(['#e76221','#a3431c','#96311a']),r.randrange(1,7))
end(.92)
for i,(name,c) in enumerate([('cab','#d4241c'),('body','#198353'),('steel','#90908b'),('dark','#303236'),('floor','#70655a'),('hub','#333439')]):
 begin(name,i%3*492,1290+i//3*376,484,368,c)
 for _ in range(105 if i!=4 else 370):
  x=r.randrange(W);y=r.randrange(H)
  if i==4:
   d.line((x,y,x+r.randrange(-40,19),y+r.randrange(12,138)),r.choice(['#4a4036','#948575']),r.randrange(1,3))
  else:d.line((x,y,x+r.randrange(-10,10),y+r.randrange(6,62)),r.choice(['#4a3528','#928371']),r.randrange(1,3))
 end((1.26 if i==4 else .82) if i>1 else .69)
begin('dash',1024,1174,1012,108,'#171c20')
for j in range(6):
 x=161+j*337;y=108;R=102
 for a,c in [(0,'#d9c8a3'),(5,ink),(9,'#111c1e')]:oval(x,y,R-a,R-a,c)
 for i in range(41):
  t=pi*(.89+i*.0305)
  def pt(l):return(x+l*cos(t),y+l*sin(t))
  d.line([pt(90),pt(73 if i%5==0 else 84)],cream if i<34 else red,4)
  scales=['0 1 2 3 4','E F','0 4 8','0 5 10','C H','0 30 60 90 120'][j].split()
  step=40//(len(scales)-1)
  if not i%step:
   u,v=pt(57)
   num=scales[i//step];width=len(num)*12
   label(num,(u-width/2,v-11,width,22),white,'arialbd.ttf',None)
 t=[3.36,4.5,3.7,5.2,4.4,2.80][j]
 d.line([pt(-16),pt(78)],'#ff5312',7);oval(x,y,10,10,'#b1a987')
 label(['RPM x1000','FUEL','OIL','AIR','TEMP','km/h'][j],(x-42,y+34,84,23),cream,'arialbd.ttf',None)
end(.08)
begin('cloth',1476,1290,560,365,'#2a4a52')
for i in range(-H,W,60):
 for k in (1,-1):d.line((i if k>0 else W-i,0,i+H if k>0 else W-i-H,H),'#677374',5)
for i in range(0,W,120):d.line((i,0,i,H),'#ca7833',6)
end(.46)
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
 begin(str(i),1788+i*32,1922,26,120,c);end(.25)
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
sheet.save('signwork.jpg',quality=84,subsampling=2)
json.dump(regions,open('layout.json','w'))

