"""Paints the Quarry Dumper's sheet: pit signs, hazard stripes, chunky dials and rock-worn metal."""
import os,sys
from pathlib import Path
os.chdir(Path(__file__).resolve().parent);exec(open('../kit_paint.py',encoding='utf8').read())
yellow='#ffc21e';coal='#17181a'
def slab():
 for j in range(H):d.line((0,j,W,j),tuple(int(a+(b-a)*j/H) for a,b in zip((33,34,37),(17,18,20))))
 for _ in range(W//5):
  x=r.randrange(W);y=r.randrange(H);a=r.randrange(3,16);poly([(x+a*cos(k*2.1+a),y+a*.6*sin(k*2.1+a)) for k in range(3)],r.choice(['#26282b','#1a1b1d','#2e3033']))
def stripes(x0,x1,y0,y1,step=76,a=yellow,b='#111214'):
 k=Image.new('RGB',(x1-x0,y1-y0),a);q=ImageDraw.Draw(k);h=y1-y0
 for x in range(-h-step,x1-x0+step,step):q.polygon([(x,h),(x+step//2,h),(x+step//2+h,0),(x+h,0)],b)
 im.paste(k,(x0,y0))
def rock(cx,base,w,h):
 """The pit's mark: a square-shouldered stone mountain, cut in steps."""
 f=lambda p:[(cx+x*w,base-y*h) for x,y in p]
 poly(f([(-1,0),(-.86,.33),(-.62,.38),(-.5,.72),(-.24,.78),(-.08,1),(.2,.94),(.36,.62),(.62,.56),(.74,.24),(1,0)]),'#d9a01c')
 poly(f([(.0,.98),(.2,.94),(.36,.62),(.62,.56),(.74,.24),(1,0),(.12,0),(.2,.4),(.04,.6)]),'#8a6413')
 poly(f([(-.5,.72),(-.24,.78),(-.08,1),(-.16,.66),(-.4,.56)]),'#ffe08a');poly(f([(-.86,.33),(-.62,.38),(-.5,.2),(-.78,.16)]),'#ffe08a');poly(f([(-.2,.44),(.04,.5),(.02,.28),(-.24,.24)]),'#f6c447')
 for x,y in ((-.45,.32),(-.12,.14),(.5,.3)):d.line(f([(x,y),(x+.1,y-.1),(x+.06,y-.2)]),'#5d4410',6)
def wear(n):
 for _ in range(n):
  x=r.randrange(W);y=r.randrange(H);q=r.expovariate(1/26);d.line((x,y,x+q,y+r.uniform(-.4,.4)*q),r.choice(['#4a4640','#6b6455','#2a2b2d']),r.randrange(1,4))
def bolts(m=44):
 for x in (m,W-m):
  for y in (m,H-m):oval(x,y,13,13,'#9da2a4','#2f3335',4)
begin('sign',0,0,2040,400,coal);slab()
stripes(0,150,0,H);stripes(W-150,W,0,H);d.rectangle((150,0,162,H),yellow);d.rectangle((W-162,0,W-150,H),yellow)
rock(W*.165,H*.80,250,420)
label('STONE MOUNTAIN PIT',(W*.25,H*.15,W*.655,H*.45),yellow,'ROCKEB.TTF','#0a0a0b',7,'#7d4f08',14,'#f39a16');text('GIVE WAY OR GET FLATTER',W*.578,H*.79,W*.5,H*.125,'#f6f1e2','ROCKB.TTF')
wear(260);end(.85)
begin('tail',0,408,1240,300,coal);slab();stripes(0,W,0,64);stripes(0,W,H-64,H);label('KEEP BACK 50 M',(W*.07,H*.25,W*.86,H*.5),yellow,'ROCKEB.TTF','#0a0a0b',6,'#7d4f08',12,'#f39a16');wear(150);end(.9)
begin('plate',1248,408,792,150,'#ffc928');d.rounded_rectangle((16,16,W-16,H-16),20,outline=ink,width=8);text('PIT 07',W/2,H/2,W*.42,H-104,ink,'ARIALNB.TTF')
for x in (90,W-90):oval(x,H/2,15,15,'#8c7a3c','#5a4c20',4)
end(.45)
begin('chev',1248,566,792,142,yellow);stripes(0,W,0,H,210);end(.7)
begin('num',0,716,420,300,coal);slab();d.rounded_rectangle((26,26,W-26,H-26),34,outline=yellow,width=14);label('07',(W*.2,H*.2,W*.6,H*.6),yellow,'ROCKEB.TTF','#0a0a0b',6,'#7d4f08',14,'#f39a16');wear(40);bolts(66);end(.7)
begin('dash',428,716,1100,300,'#1c1d1f')
for j in range(H):d.line((0,j,W,j),tuple(int(v*(1.15-.4*j/H)) for v in (34,35,36)))
bolts(36)
dial(300,300,262,'RPM x100',['0','5','10','15','20','25'],.3);dial(860,300,262,'km/h',['0','10','20','30','40','50','60'],0,2)
dial(1300,190,152,'OIL',['0','5','10'],.7,2);dial(1640,190,152,'WATER',['40','80','120'],.5);dial(1980,190,152,'FUEL',['E','1/2','F'],.82,2)
for i,c in enumerate(('#43d17a','#ffb822','#ff4a30','#3aa0ff','#ffb822','#43d17a')):d.rounded_rectangle((1210+i*150,430,1310+i*150,514),14,c,'#08090a',7)
end(.25)
begin('data',1536,716,504,300,'#1d1f21');stripes(0,W,0,60);d.rounded_rectangle((16,76,W-16,H-16),14,outline='#7f8990',width=5)
for i,(a,c) in enumerate((('HYDRAULIC OIL 240 L',cream),('KEEP HANDS CLEAR',yellow),('LOOK UP BEFORE TIPPING',yellow),('NO RIDERS ON THE DECK',cream))):text(a,W*.5,H*(.34+.165*i),W*.8,H*.085,c,'ARIALNB.TTF')
end(.7)
begin('grill',0,1024,900,258,'#0c0d0e')
for j in range(24):
 for i in range(-1,40):poly([(i*48+(j%2)*24,j*26+3),(i*48+(j%2)*24+20,j*26+13),(i*48+(j%2)*24,j*26+23),(i*48+(j%2)*24-20,j*26+13)],'#060607','#4a4d4e',5)
end(.5)
for i,c in enumerate(('#ffc21e','#f1eee4','#c8231a','#2a2b2d','#0e0f10','#75797a','#ef8b1d','#8c7c62')):begin(str(i),908+284*(i%4),1024+130*(i//4),274,120,c);end(.5)
for i,(n,c) in enumerate((('cab','#f0a818'),('body','#eba21a'),('steel','#8d8f8e'),('dark','#2c2d2f'),('floor','#75695a'),('hub','#aeb1b0'))):
 begin(n,i%3*492,1290+i//3*376,484,368,c)
 if i<2:scratches(170,[tuple(max(0,min(255,v+a)) for v in rgb(c)) for a in (-26,-14,8,14)],15)
 if i==2:scratches(200,['#74797c','#a9aba8','#7b6a55'],30)
 if i==4:scratches(700,['#574d44','#8d8272','#a3998a','#7a5a40'],44)
 end((.6,.8,.8,.7,1.5,.7)[i],c if i<2 else None)
begin('cloth',1476,1290,560,365,'#2b2c2e')
for i in range(-H,W*2,30):d.line((i,0,i+H//2,H),'#3a3b3d',5);d.line((i,0,i-H//2,H),'#202123',5)
for x in (130,W-130):d.rectangle((x-20,0,x+20,H),'#d99a1c')
end(.8)
begin('rubber',1476,1666,302,368,'#262524');end(.9)
begin('lens',1788,1666,248,248,'#cfdbe2')
for i in range(248,0,-4):
 k=int(178+50*cos(i/21)+14*sin(i/7));oval(W/2,H/2,i,i,(k,min(255,k+6),min(255,k+12)))
end(.1)
save()
