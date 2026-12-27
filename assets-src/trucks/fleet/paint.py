"""python paint.py trike|rocket|army|twelve|electric|dumper : paints ../<id>/signwork.jpg and its layout.json
Brushes and lettering come from the Bonnet Hauler's paint.py; everything below 1174 px has the same place on every sheet."""
import sys
from pathlib import Path
here=Path(__file__).resolve().parent;which=sys.argv[1]
src=here.parent/'hauler/paint.py';__file__=str(src)
code=src.read_text(encoding='utf-8-sig');exec(compile(code[:code.index("begin('herd'")],str(src),'exec'),globals())
out=here.parent/which;out.mkdir(exist_ok=True)
sheet=Image.new('RGB',(2048,2048),'#293533');regions={}
r.seed(sum(map(ord,which)))
LOOK={ # cab, body, steel, dark, bed floor, wheels, seats
 'trike':('#1f7a45','#f2b41c','#8d8f8a','#2c2f31','#7b6a55','#e8e2cf','#6d3a24'),
 'rocket':('#c4262e','#1b6f8c','#a39a86','#2a2b30','#7a5a3b','#c4262e','#8c1f3d'),
 'army':('#5b6236','#4d5430','#6a6d58','#2b2e25','#6b665a','#4b5230','#5d5a3c'),
 'twelve':('#1d4f9c','#e0861a','#90959a','#26292e','#75695d','#b9bec2','#2b3b5c'),
 'electric':('#14a08f','#2b3640','#9aa6ad','#1f262b','#6f7a80','#d5dde0','#26444d'),
 'dumper':('#f0a818','#eba21a','#8b8c88','#26282a','#6e6455','#f0a818','#3a3d42')}[which]
def scratch(n,cols,long=60):
 for _ in range(n):
  x=r.randrange(W);y=r.randrange(H);d.line((x,y,x+r.randrange(-12,12),y+r.randrange(6,long)),r.choice(cols),r.randrange(1,3))
for i,(name,c) in enumerate(zip(('cab','body','steel','dark','floor','hub'),LOOK)):
 begin(name,i%3*492,1290+i//3*376,484,368,c)
 if i==4:scratch(420,['#4a4036','#948575'],140)
 elif which not in('electric',):scratch(60 if i<2 else 90,['#4a3528','#928371'])
 end({0:.55,1:.55,4:1.2}.get(i,.75)*(.5 if which=='electric' and i!=4 else 1.15 if which in('army','dumper') else 1))
begin('cloth',1476,1290,560,365,LOOK[6])
for i in range(-H,W,60):
 for k in(1,-1):d.line((i if k>0 else W-i,0,i+H if k>0 else W-i-H,H),tuple(int(v*.8) for v in bytes.fromhex(LOOK[6][1:])),5)
end(.4)
begin('rubber',1476,1666,302,368,'#262628');end(.62)
begin('lens',1788,1666,248,248,'#454340')
for i in range(244,0,-1):
 k=int(142+85*cos(i/41)+22*sin(i/7));oval(248,248,i,i,(k,k,min(k+6,255)))
for i in range(17):
 x=24+i*28;h=int((233**2-(248-x)**2)**.5);d.line((x,248-h,x,248+h),'#959391',6);d.line((x+7,248-h,x+7,248+h),white,4)
oval(248,248,74,74,'#cfcbac','#827d68',6);oval(248,248,48,48,white);end(.3)
chips={'electric':['#0fd6bd','#ffb516','#f2f7f7','#0b1013','#1b2329','#8fa1a9','#5ce1ff','#ffffff'],'army':['#8d2a20','#c9a227','#d8d4bd','#e8e3cd','#39402a','#54452c','#15170f','#e9e6d6']}.get(which,[red,gold,mint,cream,'#3a3f45' if which in('twelve','dumper') else '#16884c','#541f16','#10151b',white])
for i,c in enumerate(chips):begin(str(i),1788+i*32,1922,26,120,c);end(.2)
PLATE={'trike':'GH 00 TW 0003','rocket':'HILL QUEEN 5','army':'66 X 0006','twelve':'GH 00 BH 0012','electric':'GH 00 EV 0001','dumper':'PIT 07'}[which]
begin('plate',0,1174,560,108,'#2f9e4f' if which=='electric' else '#23251c' if which=='army' else gold);ink2=white if which in('army','electric') else ink
d.rectangle((7,6,W-8,H-7),outline=ink2,width=10);label(PLATE,(56,38,W-112,H-76),ink2,'ARIALNB.TTF',None);end(.3)
begin('dash',568,1174,900,108,'#171c20')
for j in range(6):
 x=130+j*308;y=108
 for a,c in[(0,'#d9c8a3'),(5,ink),(9,'#111c1e')]:oval(x,y,98-a,98-a,c)
 for i in range(31):
  t=pi*(.8+i*.0467);d.line((x+86*cos(t),y+86*sin(t),x+(66 if i%5==0 else 78)*cos(t),y+(66 if i%5==0 else 78)*sin(t)),cream if i<26 else red,4)
 t=[3.4,4.5,3.7,5.2,4.4,2.8][j];d.line((x,y,x+74*cos(t),y+74*sin(t)),'#ff5312',7);oval(x,y,10,10,'#b1a987')
end(.05)
begin('chev',1476,1174,564,108,'#ffc928')
for sg in(-1,1):
 for x in range(0,W//2+240,240):poly([(W//2+sg*(x+u),y) for u,y in[(0,0),(120,0),(300,H),(180,H)]],'#c92318' if which!='dumper' else '#1b1c1e')
end(.3)

def panel(edge=gold,inner=None,c=None):
 d.rounded_rectangle((8,8,W-9,H-9),40,outline=edge,width=12)
 if inner:d.rounded_rectangle((32,32,W-33,H-33),28,outline=inner,width=5)
def spray(x,y,n,s,cols):
 for i in range(n):
  a=i*2.4;q=s*(i/n)**.6;flower(x+q*cos(a),y+q*sin(a)*.8,s*.17,cols[i%len(cols)])
if which=='trike':
 begin('side',0,0,2040,360,'#173c2a');panel(gold,cream)
 label('SMALL   BUT   TOUGH',(560,190,2960,340),gold,'ROCKEB.TTF',ink,12,red)
 for x in(280,W-280):
  for k,c in enumerate([gold,red,cream,'#1f7a45']):oval(x,360,220-k*46,220-k*46,c,ink,4)
  flower(x,360,58)
 end(.55)
 begin('tail',0,368,1300,420,'#173c2a');panel(gold,cream)
 label('HORN  PLEASE',(260,170,2080,300),cream,'ROCKEB.TTF',ink,12,red);label('I AM ONLY LITTLE',(560,570,1480,120),gold,'arialbd.ttf',None)
 for x in(150,W-150):flower(x,660,86)
 end(.6)
 begin('visor',0,796,1300,190,'#b9271d');panel(gold);label('LITTLE  KING',(560,80,1480,220),cream,'ROCKEB.TTF',ink,10);
 for x in(300,W-300):poly([(x-130,250),(x-150,110),(x-70,180),(x,80),(x+70,180),(x+150,110),(x+130,250)],gold,ink,6)
 end(.45)
 begin('canvas',1308,368,732,618,'#26282a')
 for y in range(0,H,14):d.line((0,y,W,y),'#303336',3)
 end(.7)
elif which=='rocket':
 deep=['#0e4a66','#7a1630','#0f5a3c','#3a2a78','#8a4310']
 def frame2(c):
  d.rectangle((0,0,W,H),c);d.rectangle((12,12,W-13,H-13),outline=gold,width=14);d.rectangle((34,34,W-35,H-35),outline=red,width=10);d.rectangle((52,52,W-53,H-53),outline=cream,width=4)
  for x in(78,W-78):
   for y in(78,H-78):flower(x,y,40)
 def scene(x,y,a,b):
  oval(x,y,a+16,b+16,gold,ink,5);m=Image.new('L',(W,H));ImageDraw.Draw(m).ellipse((x-a,y-b,x+a,y+b),fill=255)
  s=Image.new('RGB',(W,H),'#5fc3e6');q=ImageDraw.Draw(s)
  q.ellipse((x+a*.35,y-b*.75,x+a*.62,y-b*.75+a*.27),fill='#ffd23c')
  for dx,h,c in[(-.55,.62,'#6c7fa8'),(.1,.85,'#53679a'),(.62,.55,'#7487b3')]:
   q.polygon([(x+a*(dx-.6),y+b*.25),(x+a*dx,y-b*h),(x+a*(dx+.6),y+b*.25)],fill=c);q.polygon([(x+a*(dx-.16),y-b*(h-.22)),(x+a*dx,y-b*h),(x+a*(dx+.16),y-b*(h-.22)),(x+a*(dx+.04),y-b*(h-.3)),(x+a*(dx-.05),y-b*(h-.2))],fill='#ffffff')
  q.rectangle((x-a,y+b*.2,x+a,y+b),fill='#1f8f7c')
  for i in range(7):q.line((x-a+i*a*.3,y+b*(.34+.08*(i%3)),x-a+i*a*.3+a*.25,y+b*(.34+.08*(i%3))),fill='#bff3e4',width=6)
  q.polygon([(x-a,y+b*.55),(x-a*.2,y+b*.5),(x+a*.3,y+b*.75),(x+a,y+b*.6),(x+a,y+b),(x-a,y+b)],fill='#2f9a3f')
  im.paste(s,(0,0),m)
 def bird(x,y,s,f=1): # a chukar partridge
  P=lambda u,v:(x+u*s*f,y+v*s)
  for u in(-18,16):d.line([P(u,60),P(u+4,104),P(u+22,108)],'#e2431e',int(s*7))
  poly([P(-120,-6),P(-60,-44),P(20,-58),P(70,-30),P(78,18),P(40,58),P(-30,66),P(-90,34)],'#8f97a3',ink,5)
  poly([P(-120,-6),P(-168,10),P(-150,34),P(-90,34)],'#6d7480',ink,5)
  poly([P(48,-40),P(60,-100),P(96,-116),P(122,-92),P(110,-52),P(80,-14)],'#f3e6c7',ink,5)
  poly([P(118,-100),P(156,-88),P(118,-78)],red,ink,4);oval(*P(98,-94),8*s,8*s,ink,red,3)
  d.line([P(60,-98),P(84,-84),P(108,-52),P(78,-18)],ink,int(s*9))
  for i in range(5):d.line([P(-34+i*22,-30+i*4),P(-44+i*22,46-i*4)],['#7a1630',cream][i%2],int(s*8))
 begin('p0',0,0,400,580,deep[0]);frame2(deep[0]);bird(390,560,2.3);spray(400,960,7,190,[red,'#f45c9e',gold]);lotus(400,330,130);end(.45)
 begin('p1',408,0,400,580,deep[1]);frame2(deep[1]);scene(400,520,290,330);spray(400,990,6,170,[gold,'#19a68b']);flower(400,130,62,'#19a68b');end(.45)
 begin('p2',816,0,400,580,deep[2]);frame2(deep[2]);spray(400,560,24,360,[red,'#f45c9e',gold,'#e9e3ff']);oval(400,560,120,120,gold,ink,6);oval(400,560,92,92,'#7a1630',cream,5);flower(400,560,64,gold);end(.45)
 begin('p3',1224,0,400,580,deep[3]);frame2(deep[3])
 for k in range(3):
  for i in range(13-k*3):
   t=(i/(12-3*k)-.5)*2.8;x=400+sin(t)*(300-k*78);y=720-cos(t)*(470-k*120)
   for a,c in enumerate(['#05b991',gold,'#149dbb','#19206e']):oval(x,y+7*a,48-a*10,66-14*a,c,cream,3)
 oval(400,730,130,100,'#1f5fd0',cream,6);poly([(360,700),(380,480),(350,400),(400,350),(450,400),(430,480),(450,700)],'#2f74ea',cream,6);poly([(352,400),(300,420),(356,430)],gold,ink);oval(388,398,12,14,white,ink,4)
 for i in(-1,0,1):d.line((400,350,400+i*40,280),cream,5);oval(400+i*40,272,15,18,red,gold)
 spray(400,1000,5,170,[red,gold]);end(.45)
 begin('p4',1632,0,400,580,deep[4]);frame2(deep[4]);bird(410,560,2.3,-1);spray(400,960,7,190,['#19a68b','#f45c9e',cream]);lotus(400,330,130);end(.45)
 begin('taj',0,588,1240,578,'#7a1630')
 for i in range(0,W,124):
  for j in range(0,H,124):poly([(i,j+62),(i+62,j),(i+124,j+62),(i+62,j+124)],['#8f1b3a','#0e4a66'][(i//124+j//124)%2],gold,5)
 scene(W//2,620,430,360)
 for s in(-1,1):
  x=W//2+s*770
  oval(x,640,250,250,gold,ink,6)
  for k,c in enumerate([red,'#0f5a3c',cream,'#19206e']):oval(x,640,226-k*46,226-k*46,c,gold,5)
  flower(x,640,64)
  for q in(-1,1):flower(x+q*30,250,58,['#f45c9e',gold][q>0]);flower(x+q*70,1010,54)
 d.rectangle((10,H-168,W-10,H-14),'#101a33',gold,8);label('QUEEN   OF   THE   HILL   ROAD',(380,H-140,W-760,84),gold,'ROCKEB.TTF',None);end(.35)
 begin('tail',1248,588,792,360,'#0e4a66');frame2('#0e4a66')
 label('SLOWLY',(300,130,984,190),gold,'ROCKEB.TTF',ink,10,red);label('BUT  SURELY',(260,400,1064,170),cream,'ROCKEB.TTF',ink,10,red)
 for x in(170,W-170):flower(x,360,74)
 end(.5)
 begin('lace',1248,956,792,100,'#101a33')
 for i in range(13):
  x=61+122*i;poly([(x-61,100),(x,14),(x+61,100),(x,186)],['#1b6f8c',red][i%2],gold,6);flower(x,100,40)
 end(.35)
 begin('wood',1248,1064,792,102,'#7b3a17')
 for i in range(300):y=r.randrange(H);x=r.randrange(W);d.line((x,y,x+r.randrange(60,420),y+r.randrange(-3,3)),r.choice(['#93481d','#5f2c10','#a5562a']),r.randrange(1,6))
 end(.5)
elif which=='army':
 begin('canvas',0,0,1000,700,'#6b6a45')
 for y in range(0,H,12):d.line((0,y,W,y),'#62613f',3)
 for x in range(0,W,12):d.line((x,0,x,H),'#73724c',2)
 for x in range(250,W,500):d.line((x,0,x,H),'#4b4a30',8)
 end(1.0)
 begin('side',1008,0,1032,240,'#353a22');d.rectangle((14,14,W-15,H-15),outline='#e8e3cd',width=8)
 label('MOUNTAIN  ROAD  WORKS',(110,120,W-220,150),'#e8e3cd','STENCIL.TTF',None);label('ROCK  AND  GRAVEL  ONLY',(500,320,W-1000,70),'#c9a227','STENCIL.TTF',None);end(.7)
 begin('num',1008,248,508,240,'#353a22');d.rectangle((14,14,W-15,H-15),outline='#e8e3cd',width=8);label('6 X 6',(110,110,W-220,260),'#e8e3cd','STENCIL.TTF',None);end(.7)
 begin('tail',1008,496,1032,204,'#353a22');label('KEEP  BACK',(240,80,W-480,240),'#c9a227','STENCIL.TTF',None);end(.8)
 begin('small',1524,248,516,240,'#2a2e1c');label('TYRES 2.4 BAR',(70,60,W-140,110),'#e8e3cd','STENCIL.TTF',None);label('MAX 40 KM/H',(130,280,W-260,110),'#c9a227','STENCIL.TTF',None);end(.6)
elif which=='twelve':
 begin('side',0,0,2040,330,'#101c33');panel(gold,'#6fa8ff')
 label('BOULDER   EXPRESS',(640,150,2800,350),gold,'ROCKEB.TTF','#02060f',12,red)
 for x in(330,W-330):
  poly([(x-230,480),(x-90,190),(x-20,320),(x+70,130),(x+230,480)],'#6fa8ff',cream,8);poly([(x+20,240),(x+70,130),(x+122,240),(x+80,220),(x+58,262)],white)
 end(.5)
 begin('tail',0,338,1400,300,'#101c33');panel(gold)
 label('KEEP  DISTANCE',(230,90,2340,250),cream,'ROCKEB.TTF','#02060f',10,red);label('TWELVE TYRES. ONE HANDBRAKE.',(520,430,1760,100),gold,'arialbd.ttf',None);end(.6)
 begin('visor',0,646,1400,170,'#101c33');panel(gold);label('MOUNTAIN  LINE',(700,70,1400,200),gold,'ROCKEB.TTF','#02060f',8)
 for x in(360,W-360):
  for i in range(-2,3):poly([(x+i*90-34,250),(x+i*90,90),(x+i*90+34,250)],['#6fa8ff',red][i%2],cream,5)
 end(.4)
 begin('grill',0,824,1400,342,'#14181c')
 for y in range(0,H,22):d.line((0,y,W,y),'#30363b',6)
 end(.4)
 begin('number',1408,338,632,478,'#101c33');panel(gold,'#6fa8ff');label('12',(300,140,664,680),gold,'ROCKEB.TTF','#02060f',12,red);end(.5)
elif which=='electric':
 bolt=lambda x,y,s:[(x+u*s,y+v*s) for u,v in[(18,-100),(-52,14),(-6,14),(-22,100),(54,-22),(6,-22)]]
 begin('side',0,0,2040,330,'#0c1216')
 for i in range(0,W,46):
  for j in range(0,H,40):
   if (i*7+j*13)%5<i/W*5:oval(i+(j//40%2)*23,j,5,5,'#16343a')
 d.line((60,H-60,W-60,H-60),'#0fd6bd',10);poly(bolt(300,320,2.3),'#0fd6bd')
 label('ALL ROCK, NO SMOKE',(660,190,2800,240),white,'bahnschrift.ttf',None);end(.12)
 begin('tail',0,338,1400,300,'#0c1216');poly(bolt(260,300,2.2),'#0fd6bd');label('SILENT. PLEASE LOOK.',(560,200,2000,190),white,'bahnschrift.ttf',None);d.line((560,470,2560,470),'#0fd6bd',10);end(.15)
 begin('cells',0,646,1000,520,'#1b2329')
 for i in range(5):
  x=60+i*380;d.rounded_rectangle((x,60,x+330,H-60),24,'#242f37','#0b1013',8)
  for y in range(130,H-120,46):d.line((x+44,y,x+286,y),'#0e1417',16)
 end(.3)
 begin('bolt',1008,646,500,520,'#0c1216');oval(500,520,430,430,'#0c1216','#0fd6bd',24);poly(bolt(500,520,3.3),'#0fd6bd');end(.1)
 begin('glow',1516,646,524,120,'#c9fff6');end(.02)
 begin('visor',1408,338,632,200,'#0c1216');label('VOLT',(330,90,604,220),'#0fd6bd','bahnschrift.ttf',None);end(.08)
 begin('mesh',1516,774,524,392,'#10171b')
 for y in range(0,H,40):
  for x in range((y//40%2)*26,W,52):poly([(x,y),(x+20,y+12),(x+20,y+30),(x,y+42),(x-20,y+30),(x-20,y+12)],'#1d2930')
 end(.2)
else:
 begin('side',0,0,1500,330,'#1a1b1d');panel(gold)
 label('STONE   MOUNTAIN   PIT',(200,130,2600,300),gold,'ROCKEB.TTF',None);label('GIVE WAY OR GET FLATTER',(680,490,1640,80),cream,'arialbd.ttf',None);end(.8)
 begin('number',1508,0,532,330,'#1a1b1d');panel(gold);label('07',(240,100,584,460),gold,'impact.ttf',None);end(.7)
 begin('tail',0,338,1500,260,'#1a1b1d');label('KEEP  BACK  50 M',(200,120,2600,280),gold,'impact.ttf',None);end(.9)
 begin('grill',0,606,1500,560,'#141618')
 for y in range(0,H,40):
  d.line((0,y,W,y),'#34383b',14);d.line((0,y+12,W,y+12),'#0a0b0c',8)
 end(.8)
 begin('grip',1508,606,532,560,'#4a4c4c')
 for y in range(0,H,64):
  for x in range(0,W,64):
   s=1 if(x//64+y//64)%2 else -1;d.line((x+14,y+32-18*s,x+50,y+32+18*s),'#8d8f8c',9)
 end(.9)
 begin('stripe',1508,338,532,260,gold)
 for x in range(-H,W,170):poly([(x,0),(x+85,0),(x+85+H,H),(x+H,H)],'#1b1c1e')
 end(.7)
sheet.save(out/'signwork.jpg',quality=84,subsampling=2)
json.dump(regions,open(out/'layout.json','w'))
print(which,(out/'signwork.jpg').stat().st_size)
