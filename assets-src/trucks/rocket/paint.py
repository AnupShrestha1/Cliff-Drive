"""Draw the signwriter's sheet at double size, then stipple and weather."""
from PIL import ImageColor, Image,ImageDraw,ImageFont,ImageOps
import numpy as np, random as r, math,json,os
from math import sin,cos,pi
os.chdir(os.path.dirname(os.path.abspath(__file__)))
r.seed(17)
rng=np.random.default_rng(11)
sheet=Image.new('RGB',(2048,2048),'#293533')
regions={}
enamel={}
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
 mask=(n+.52*g+.43*t+np.exp(-edge/5)*2.45>5.0-.64*dirt)
 a[mask]=np.array([91,55,35])+noise(2)[mask,None]*16
 if (x,y) in [(0,1290),(492,1290)]:
  # Keep floating-point sources until JPEG chroma and quantization are accounted for.
  a += np.array((196,38,46) if x==0 else (27,111,140))-a.mean((0,1))
  enamel[x]=a.copy()
 sheet.paste(Image.fromarray(np.pad(np.uint8(np.clip(a,0,255)),((4,4),(4,4),(0,0)),mode='edge')),(x-4,y-4))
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

def rgb(c):return ImageColor.getrgb(c) if isinstance(c,str) else c
def mix(a,b,t):return tuple(round(u*(1-t)+v*t) for u,v in zip(rgb(a),rgb(b)))
def grad(y,h,a,b):
 for i in range(h):d.line((0,y+i,W,y+i),mix(a,b,i/h))
def glow(x,y,a,b,c,e):
 for j in range(101,0,-1):oval(x,y,a*j/101,b*j/101,mix(c,e,(1-j/101)**.75))
def bow(x,y,u,v,a,b):
 return [((1-t)**2*x+2*t*(1-t)*u+t*t*a,(1-t)**2*y+2*t*(1-t)*v+t*t*b) for t in np.linspace(0,1,15)]
def petal(x,y,t,h,w,c,e,edge=cream,curve=0):
 # Each leaf tapers around a curved midrib. Pull the highlight in short strokes.
 def pt(a,b):return (x+h*a*cos(t)-(w*b+curve*a*a)*sin(t),y+h*a*sin(t)+(w*b+curve*a*a)*cos(t))
 for j in range(7):
  f=1-j/8
  pts=[pt(a*(.67+.33*f)+.28*(1-f),s*f*sin(a*pi)**.7) for s in (1,-1) for a in np.linspace(0,1,13)[::s]]
  poly(pts,mix(c,e,j/6),edge if not j else None,max(1,int(w*.12)))
 d.line([pt(q,0) for q in [.1,.28,.5,.75]],cream,max(1,int(w*.07)))
def flower(x,y,a,c=red,n=8):
 oval(x,y,a*.67,a*.67,ink)
 for i in range(n):
  t=i*2*pi/n
  petal(x,y,t,a,.35*a,c,mix(c,'#ffdbac',.59),cream,a*.08)
 oval(x,y,a*.35,a*.35,'#a31916',cream,3)
 oval(x,y,a*.22,a*.22,gold)
 for j in range(n):oval(x+.262*a*cos(2*pi*j/n),y+.262*a*sin(2*pi*j/n),a*.04,a*.04,white)
def rose(x,y,a,c='#ba0839'):
 oval(x,y,a,a,'#620e2d',cream,4)
 for j in range(5):
  for k in range(6-j//2):
   t=2*pi*k/(6-j//2)+j*.59
   u=a*(.96-j*.17)*r.uniform(.93,1.065)
   for i in range(8):
    l=u*(.96-i*.047)
    pts=[(x+l*cos(t+q),y+l*sin(t+q)) for q in np.linspace(-.58,.58,15)]
    pts+=[(x+u*.25*cos(t),y+u*.25*sin(t))]
    poly(pts,mix('#ffc297',c,min(i*.25,1)) if i<5 else mix(c,'#580c34',(i-4)/3))
 oval(x,y,6,6,gold)
def sprig(x,y,t,h):
 for j in range(5):
  for s in (-1,1):
   f=j*.17
   petal(x+cos(t)*h*f,y+sin(t)*h*f,t+s*.77,h*(.41-.046*j),h*.071,'#045c44','#a4e14a',mint,s*h*.08)
 d.line((x,y,x+h*cos(t),y+h*sin(t)),gold,4)
def border():
 for a,c,w in [(2,ink,10),(12,gold,9),(21,red,9),(30,cream,4),(43,gold,3)]:
  d.rounded_rectangle((a,a,W-a,H-a),max(2,a*2-29),outline=c,width=w)
 for x in (68,W-68):
  for y in (68,H-68):flower(x,y,46)
def lake():
 h=int(H*.61)
 grad(0,h,'#057fc4','#ffeab0')
 glow(.69*W,.28*H,W*.113,H*.114,'#ffbb42','#fff9cc')
 for j in range(56):
  x=r.randrange(W);y=r.randint(H//8,h-50)
  oval(x,y,r.randrange(8,104),r.randint(1,5),'#ffebcc')
 for i,(x,y,w,c,e) in enumerate([(.24,.29,.41,'#465690','#93aec3'),(.72,.31,.42,'#644579','#d89e7c'),(.475,.16,.42,'#204581','#7eb4c7')]):
  x*=W;y*=H;w*=W
  poly([(x-w,h),(x,y),(x+w,h)],c)
  for s in (1,-1):
   for j in range(42):
    v=j/42;u=x+s*w*v;z=y+(h-y)*v+r.uniform(-11,8)
    poly([(u,z),(u+s*w/38,z+r.randint(1,22)),(u-s*w*r.uniform(.1,.47),h+1)],mix(c,e,r.uniform(.48,.98) if s==1 else r.uniform(.01,.37)))
   for j in range(26):
    v=j/76;u=x+s*w*v;z=y+(h-y)*v
    poly([(u,z-6),(u+s*w*.026,z+8),(u-s*w*.042,z+H*r.uniform(.025,.167)*(1-2.85*v))],white if s==1 else '#c6e4ff')
 grad(h,H-h,'#39dbd9','#004684')
 for j in range(320):
  x=r.randrange(W);y=r.randrange(h,H)
  oval(x,y,r.randint(3,48),r.uniform(.6,3),r.choice([white,mint,'#2089a2']))
 for s in (0,1):
  for j in range(4):
   u=W*s;v=h+H*(j*.119+s*.044);w=W*(.55-.047*j)*(1-2*s)
   poly([(u,v-H*.19),(u+w,v),(u,v+H*.06)],['#35624a','#469e3c','#165a47','#073d40'][j])
   d.line((u,v+H*.06,u+w,v),cream,4)
   for k in range(20):
    f=r.uniform(.1,.91)
    x=u+w*f;y=v-H*.18*(1-f);a=H*r.uniform(.07,.23)*(1-f)
    for i in range(4):
     b=a*(1+i)*.058;z=y+i*.2*a
     poly([(x-b,z),(x,z-a*.53),(x+b,z)],'#073c3c')
 for i in range(4):
  x=W*(.36+i*.092);y=H*(.12+.032*sin(i*1.75))
  d.line([(x-17,y-6),(x,y+4),(x+13,y-7)],ink,4)
def panel(i,bg):
 begin(['pearl','patti','valley','sher','vase','chukar'][i],i*341,0,332,544,bg)
 glow(332,514,316,499,bg,mix(bg,'#ffd276',.39))
 for y in range(100,1030,84):
  for x in range(93,600,84):
   oval(x,y,5,5,gold)
   for s in (-1,1):oval(x+s*10,y,3,3,white)
def foot():
 for s in (-1,1):
  sprig(335,961,-1.57+s*1.24,226)
 flower(332,945,74,'#fa2946')
 border();end(.42)
panel(0,'#42165e')
for j in range(3):
 n=17-4*j
 for i in range(n):
  t=(i/(n-1)-.5)*3.37
  x=332+sin(t)*(249-j*56);y=661-cos(t)*(493-j*119)
  d.line((332,790,x,y),gold,5)
  petal(x,y,math.atan2(y-742,x-332)+pi,195,42,'#045645','#16b782')
  for a,b,c in [(42,74,cream),(39,69,'#168452'),(32,52,gold),(25,41,'#06c6db'),(18,26,'#0a2579'),(10,16,ink)]:
   oval(x,y+23-b*.29,a,b,c)
  oval(x+5,y+6,5,6,white)
for x in (292,363):d.line((x,805,x-8,884,x-42,891),gold,9)
oval(337,744,117,117,'#052373',cream,7)
for t in range(8):
 petal(318,761,-.84+t*.20,145,33,'#0d6299',mint,cream,32)
for i in range(4):
 x=216+i*38;d.line((282,410,x,341-18*sin(i)),gold,6);oval(x,339-18*sin(i),14,24,'#157bf4',gold)
poly([(235,437),(167,490),(260,478)],gold,ink,5)
pts=bow(239,436,292,355,358,434)+bow(358,434,295,567,388,643)+bow(388,643,374,774,283,821)+bow(283,821,190,747,289,571)+[(277,487),(241,474)]
poly(pts,'#0f45af',cream,6)
d.line(bow(331,458,281,571,344,647),'#36cbef',15)
oval(272,442,27,19,white);oval(268,440,11,13,ink);oval(265,435,4,4,white)
for i in range(7):d.arc((225+i*3,634-17*i,292+i*3,723-15*i),15,137,mint,4)
foot()
panel(1,'#005455')
for i in range(14):
 t=2*pi*i/14;sprig(332,538,t,245+144*abs(sin(t)))
for i in range(10):
 t=2*pi*i/10;flower(332+181*cos(t),526+290*sin(t),76+16*sin(t*3),[gold,'#df1640','#a02391',red,white][i%5])
for i in range(6):
 t=pi*i/3;rose(332+112*cos(t),537+143*sin(t),85,'#ff5424')
rose(332,525,119)
foot()
panel(2,'#941c43')
lake()
for x in [85,575]:flower(x,973,66)
border();end(.41)
panel(3,'#083c52')
for i in range(15):sprig(329,540,i*2*pi/15,239+195*abs(sin(i*2*pi/15)))
for s in [-1,1]:
 x=332+s*177;oval(x,322,90,109,ink,gold,6);oval(x,333,66,85,'#f79c49');oval(x,335,49,61,'#673034')
oval(332,516,243,284,'#d65413',cream,6)
glow(332,512,237,280,'#bc370d','#ffbe27')
oval(332,706,135,126,white,ink,8);oval(332,698,102,97,ink)
oval(332,732,65,43,'#d8484b')
for s in (-1,1):
 def shape(pts,c):poly([(332+s*x,y) for x,y in pts],c)
 for i in range(76):
  x=r.uniform(77,204);y=r.uniform(359,653)
  shape([(x,y),(x+4,y+6),(x+36,y-33)],'#fdac32')
 shape([(22,484),(86,392),(173,386),(112,410),(187,425),(118,489)],white)
 shape([(24,565),(77,503),(173,473),(211,433),(194,526),(258,495),(224,567),(276,540),(219,655),(217,704),(122,755)],white)
 for j in range(3):
  shape([(252-11*j,451+78*j),(203,494+69*j),(114,524+66*j),(198,503+72*j),(206,517+77*j)],ink)
  shape([(146+j*31,289+j*33),(68+j*28,362+j*12),(90+j*24,325+j*15)],ink)
  shape([(0,269+38*j),(127-19*j,292+28*j),(62,293+34*j),(14,313+38*j),(0,327+38*j)],ink)
 shape([(29,449),(91,427),(175,421),(128,466),(70,480),(38,470),(53,516)],ink)
 oval(332+s*88,452,28,20,'#fdd636')
 oval(332+s*88,450,12,18,ink);oval(330+s*84,444,6,6,white)
 oval(332+s*64,640,79,77,white,ink,6)
 shape([(38,711),(73,705),(56,758)],cream)
 for i in range(4):
  x=332+s*(57+i*16);y=637+i%2*18
  oval(x,y,5,5,ink)
  d.line(bow(x,y,332+s*159,y-18,332+s*248,y+i*21),ink,3)
poly([(262,593),(302,578),(363,578),(402,593),(332,650)],'#9f3320',ink,10)
foot()
panel(4,'#541744')
for i in range(10):sprig(332,521,-.34-.268*i,239+134*sin(i*pi/10))
for x,y,a,c in [(205,310,93,'#fa432d'),(454,314,103,'#fc7829'),(332,212,115,'#d30e43'),(162,461,87,'#ee2860'),(491,471,89,'#ff1849'),(331,409,120,'#ff512d')]:rose(x,y,a,c)
for s in [-1,1]:oval(332+131*s,657,75,99,None,gold,22)
for i in range(2):
 for y in range(545,873):
  a=np.interp(y,[545,569,606,710,752,835,872],[145,137,85,166,157,73,142])-6*i
  d.line((332-a,y,332+a,y),cream if not i else mix('#01acc8','#07265b',.5+.49*cos((y-611)/34)))
for y,w in [(561,137),(599,89),(821,94),(853,113)]:d.line((332-w,y,332+w,y),gold,9)
flower(332,710,100,'#ef0841')
foot()
panel(5,'#984112')
for s in (-1,1):
 sprig(330,820,-1.57+s*1.10,274)
 flower(332+163*s,811,74,'#dd2545')
flower(410,227,108,'#e30c39')
for x in [222,319]:d.line((x,640,x+20,810,x-66,844),'#fd7021',17)
poly([(383,593),(554,684),(580,759),(360,683)],ink,cream)
oval(306,574,201,150,'#ffc565',cream,7)
for i in range(7):
 x=146+i*40;petal(x,564,1.2,102+27*sin(i*.4),22,ink,white,ink,17)
oval(211,410,113,152,'#b8b3a2',cream,6)
poly([(128,332),(52,390),(147,374)],red,cream,4)
oval(201,376,97,92,cream,ink,5)
d.line([(116,340),(162,351),(249,336),(296,374),(281,468),(235,498),(154,499),(113,444)],ink,22,joint='curve')
oval(161,354,20,23,red);oval(161,354,14,16,ink);oval(156,347,5,6,white)
for i in range(7):
 petal(236,536+i*8,.35,336-i*34,48-i*2,'#412942','#c18b65',cream,-38)
foot()

def band(y,w,n):
 for i in range(n):
  x=W/2-w+(2*i+1)*w/n;a=w/n
  poly([(x-a,y),(x,y-38),(x+a,y),(x,y+38)],teal if i%2 else red,gold,5)
  oval(x,y,17,17,white,ink)
begin('tail',0,554,906,480,'#042638')
glow(906,482,875,443,'#032131','#096d87')
for s in (-1,1):
 x=905+s*692
 for t in (-1,1):
  sprig(x,477,t*1.61,314)
  rose(x,487+t*202,77)
 flower(x,480,129,'#ff6726')
for y in [108,843]:band(y,535,12)
label('SLOWLY',(355,169,1090,273),gold,'ROCKEB.TTF',ink,13,'#e23012')
label('BUT SURELY',(334,506,1135,245),white,'ROCKEB.TTF',ink,12,'#db3014')
border();end(.5)
begin('lake',916,554,480,480,ink);lake()
for i,c in enumerate([ink,gold,red,cream]):oval(480,480,479-14*i,479-14*i,None,c,16)
end(.36)
begin('sun',1406,554,350,350,ink)
for i,c in enumerate([red,cream,'#8f082a',gold,teal,ink]):oval(350,350,349-15*i,349-15*i,c)
for i in range(24):
 t=i*pi/12;petal(350,350,t,283,37,red if i%2 else '#039fb0',gold if i%2 else mint)
 oval(350+307*cos(t),350+307*sin(t),12,12,white)
flower(350,350,195,'#ea193a',12);flower(350,350,101,teal)
end(.35)
begin('wood',1766,554,277,480,'#99471b')
for i in range(950):
 x=r.randrange(W);y=r.randrange(-400,H)
 d.line(bow(x,y,x+13,y+212,x-3,y+r.randrange(40,690)),r.choice(['#8a3e19','#803716','#b65821','#9e4918','#753614']),r.randrange(1,6))
end(.76)
begin('tape',1406,914,350,120,'#911427')
for i in range(8):
 x=87*i
 poly([(x,0),(x+43,0),(x+87,119),(x+43,239),(x,239),(x+43,119)],gold if i%2 else white)
 oval(x+23,120,12,12,mint)
end(.34)
begin('sign',0,1044,1110,133,ink)
for i,c in [(4,gold),(16,red),(25,cream)]:d.rectangle((i,i,W-i,H-i),outline=c,width=6)
for x in [120,W-120]:flower(x,133,82)
label('QUEEN OF THE HILL ROAD',(225,54,W-450,149),gold,'ROCKEB.TTF',ink,6,'#db2a0e')
end(.27)
begin('plate',1120,1044,574,117,'#ffbc19');d.rectangle((7,6,W-8,H-7),outline=ink,width=11);label('HILL QUEEN 5',(51,35,W-102,H-70),ink,'ARIALNB.TTF',None);end(.22)
begin('chip',1704,1044,338,117,'#ba203a');band(117,341,5);end(.28)
begin('lace',0,1187,600,94,ink)
for i in range(9):
 x=67+133*i
 poly([(x-69,94),(x,12),(x+69,94),(x,176)],teal,gold,6);flower(x,94,53,'#ff253c')
for y in (7,180):d.line((0,y,W,y),cream,6)
end(.37)
begin('vine',610,1187,404,94,'#652013')
for i in range(5):
 x=80+i*162;petal(x,94,-2.44,88,22,'#006a4c',mint);petal(x,94,.7,88,22,'#006a4c',mint)
 flower(x,94,53,'#ed1446')
end(.41)
begin('door',984,1666,484,368,'#642412')
glow(484,368,455,355,'#642412','#bf601a')
for s in (-1,1):
 for j in range(4):
  sprig(484,467,-1.57+s*(.49+j*.40),302+34*j)
 for x,y in [(158,410),(291,181),(326,558)]:rose(484+x*s,y,76)
flower(484,369,231,'#168597',14);flower(484,369,156,'#f9183c',10)
border();end(.45)
for i,(name,c) in enumerate([('cab','#c4262e'),('body','#1b6f8c'),('steel','#90908b'),('dark','#303236'),('floor','#70655a')]):
 begin(name,i%3*492,1290+i//3*376,484,368,c)
 for _ in range(105 if i!=4 else 370):
  x=r.randrange(W);y=r.randrange(H)
  if i==4:
   d.line((x,y,x+r.randrange(-40,19),y+r.randrange(12,138)),r.choice(['#4a4036','#948575']),r.randrange(1,3))
  else:d.line((x,y,x+r.randrange(-10,10),y+r.randrange(6,62)),r.choice(['#4a3528','#928371']),r.randrange(1,3))
 end((1.26 if i==4 else .82) if i>1 else .47)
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

begin('cloth',1476,1290,560,365,'#661534')
for j in range(-1,10):
 for i in range(-1,12):
  x=112*i+56*(j%2);y=j*91
  for m in range(44):
   a=113-m*2;b=91-1.61*m
   poly([(x-a,y),(x,y-b),(x+a,y),(x,y+b)],mix('#380c21','#b62a4a',(m/43)**.7))
# Diagonal seams and brass upholstery buttons
for j in range(9):
 for i in range(11):
  x=112*i+56*(j%2);y=j*91
  d.line((x-56,y-91,x,y,x+56,y-91),'#40132d',6)
  oval(x,y,13,14,ink);oval(x,y-2,9,10,gold);oval(x-2,y-6,4,3,white)
end(.24)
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
# Correct the decoded tile averages to the nearest sRGB code point.
for attempt in range(12):
 for x,patch in enamel.items():
  px=np.uint8(np.clip(np.rint(patch),0,255))
  sheet.paste(Image.fromarray(np.pad(px,((4,4),(4,4),(0,0)),mode='edge')),(x-4,1286))
 sheet.save('signwork.jpg',quality=82,optimize=True,subsampling=2)
 with Image.open('signwork.jpg') as jpg:
  errs=[]
  for x,target in ((0,(196,38,46)),(492,(27,111,140))):
   mean=np.asarray(jpg.crop((x,1290,x+484,1658))).mean((0,1))
   diff=target-mean
   if abs(diff).max()>=.5:
    errs.append(diff)
    enamel[x]+=diff*.72
 if not errs:break
print('Decoded enamel residuals over half a level:',errs)
json.dump(regions,open('layout.json','w'))
