"""Paints the Twelve-wheeler's sheet: mountain signs, plates, dials and worn paint."""
import os,sys
from pathlib import Path
os.chdir(Path(__file__).resolve().parent);exec(open('../kit_paint.py',encoding='utf8').read())
navy='#12254a';gold='#ffc23a';orange='#e0701a'
def night():
 for j in range(H):
  k=j/H;d.line((0,j,W,j),tuple(int(a+(b-a)*k) for a,b in zip((13,27,58),(33,62,112))))
def peaks(cx,base,w,h,flip=1):
 """Three snowy summits, each with a lit and a shaded side."""
 for dx,s in ((-.56,.62),(.55,.7),(0,1)):
  x=cx+dx*w*flip;a=w*.62*s;t=base-h*s
  poly([(x-a,base),(x,t),(x+a,base)],'#6f8fc4');poly([(x,t),(x+a,base),(x+a*.12,base),(x+a*.17,t+h*s*.5)],'#3f5c93')
  poly([(x,t),(x-a*.42,t+h*s*.42),(x-a*.2,t+h*s*.33),(x-a*.06,t+h*s*.5),(x+a*.1,t+h*s*.34),(x+a*.25,t+h*s*.46),(x+a*.4,t+h*s*.4)],white)
def frame(c,l=10,m=20,rad=26):d.rounded_rectangle((m,m,W-m,H-m),rad,outline=c,width=l)
def bolts():
 for x in (52,W-52):
  for y in (52,H-52):oval(x,y,11,11,'#c9ced2','#4c545c',3)
begin('sign',0,0,2040,300,navy);night()
oval(W*.105,H*.42,96,96,'#ffd873');peaks(W*.105,H*.80,215,330);peaks(W*.895,H*.80,215,330,-1)
label('BOULDER EXPRESS',(W*.2,H*.17,W*.6,H*.5),'#ffd45a','ROCKEB.TTF','#5b1f0c',7,'#a63c12',14,'#ff9d2e')
d.line((W*.2,H*.80,W*.335,H*.80),gold,7);d.line((W*.665,H*.80,W*.8,H*.80),gold,7);text('BIG ROCKS. BIG HILLS.',W*.5,H*.80,W*.29,H*.095,white,'ROCKB.TTF')
frame(gold);frame('#d9571a',5,40,16);bolts();end(.55)
begin('tail',0,308,1240,300,navy);night()
label('KEEP DISTANCE',(W*.09,H*.18,W*.82,H*.36),'#ffd45a','ROCKEB.TTF','#5b1f0c',6,'#a63c12',11,'#ff9d2e');text('12 TYRES. NO HURRY.',W*.5,H*.75,W*.6,H*.13,white,'ROCKB.TTF')
frame(gold);bolts();end(.6)
begin('plate',1248,308,792,150,'#ffc928');d.rounded_rectangle((16,16,W-16,H-16),20,outline=ink,width=8);text('GH 00 BH 0012',W/2,H/2,W-230,H-120,ink,'ARIALNB.TTF')
for x in (66,W-66):oval(x,H/2,12,12,'#8c7a3c')
end(.3)
begin('name',1248,466,792,142,'#0f1218');text('MOUNTAIN LINE',W/2,H/2,W*.72,H*.46,white,'ROCKEB.TTF')
for s in(-1,1):
 for i in range(3):poly([(W/2+s*(W*.4+i*30),H*.3),(W/2+s*(W*.4+i*30+20),H*.3),(W/2+s*(W*.4+i*30+6),H*.7),(W/2+s*(W*.4+i*30-14),H*.7)],orange)
end(.25)
begin('num',0,616,300,300,ink);oval(W/2,H/2,292,292,navy,gold,14);oval(W/2,H/2,250,250,None,'#d9571a',7);label('12',(W*.24,H*.25,W*.52,H*.5),white,'ROCKEB.TTF','#0a1020',7,'#d9571a',12);end(.4)
begin('dash',308,616,1200,300,'#1a1d20')
for j in range(H):d.line((0,j,W,j),tuple(int(v*(1.12-.35*j/H)) for v in (30,33,37)))
d.rounded_rectangle((18,18,W-18,H-18),46,outline='#4a5157',width=6)
dial(310,320,250,'AIR',['0','4','8','12'],.68,2);dial(840,300,272,'RPM x100',['0','5','10','15','20','25','30'],.23);dial(1410,300,272,'km/h',['0','20','40','60','80','100','120'],0,2)
dial(1880,190,150,'FUEL',['E','1/2','F'],.75,2);dial(2190,190,150,'WATER',['40','80','120'],.45)
for i,c in enumerate(('#43d17a','#ffb822','#3aa0ff','#ff4a30','#ffb822')):d.rounded_rectangle((1800+i*96,440,1866+i*96,496),12,c,'#0b0d0f',5)
end(.15)
begin('chev',1516,616,524,96,'#f4c431')
for x in range(-270,W+200,230):poly([(x,0),(x+115,0),(x+225,H),(x+110,H)],'#cf2b1c')
end(.5)
begin('data',1516,720,524,196,'#1d2228');frame('#7f8990',5,16,14)
for i,(a,b) in enumerate((('TYRES ALL ROUND','8.5 BAR'),('DIESEL ONLY','300 L'),('LOOK UP BEFORE TIPPING',''))):
 if b:text(a,W*.36,H*(.24+.26*i),W*.52,H*.12,cream,'ARIALNB.TTF');text(b,W*.82,H*(.24+.26*i),W*.2,H*.12,gold,'ARIALNB.TTF')
 else:text(a,W*.5,H*(.24+.26*i),W*.82,H*.13,gold,'ARIALNB.TTF')
end(.6)
begin('grill',0,924,900,300,'#0b0d10')
for j in range(24):
 for i in range(-1,40):poly([(i*48+(j%2)*24,j*26+3),(i*48+(j%2)*24+20,j*26+13),(i*48+(j%2)*24,j*26+23),(i*48+(j%2)*24-20,j*26+13)],'#050608','#3d454c',4)
end(.25)
for i,c in enumerate(('#e0701a','#f4f1e6','#c8231a','#26292e','#0d0f12','#6b747c','#f2b93a','#8c6a45')):begin(str(i),908+284*(i%4),924+154*(i//4),274,146,c);end(.35)
for i,(n,c) in enumerate((('cab','#1d4f9c'),('body','#e0861a'),('steel','#90959a'),('dark','#2b2e33'),('floor','#6e645a'),('hub','#b9bec2'))):
 begin(n,i%3*492,1290+i//3*376,484,368,c)
 if i<2:scratches(150,[tuple(max(0,min(255,v+a)) for v in rgb(c)) for a in (-16,-9,10,18)],16)
 if i==2:scratches(160,['#7a8085','#a9aeb2'],30)
 if i==4:scratches(520,['#574d44','#857a6e','#9a9085','#7a5a40'],38)
 end((.5,.7,.6,.5,1.3,.4)[i],c if i<2 else None)
begin('cloth',1476,1290,560,365,'#2c3c5e')
for i in range(-H,W*2,30):d.line((i,0,i+H//2,H),'#3a4d76',5);d.line((i,0,i-H//2,H),'#22304d',5)
for x in (130,W-130):d.rectangle((x-26,0,x+26,H),orange)
end(.6)
begin('rubber',1476,1666,302,368,'#232325');end(.6)
begin('lens',1788,1666,248,248,'#cfdbe2')
for i in range(248,0,-4):
 k=int(178+50*cos(i/21)+14*sin(i/7));oval(W/2,H/2,i,i,(k,min(255,k+6),min(255,k+12)))
for x in range(20,W,30):d.line((x,0,x,H),'#a9bbc6',3)
oval(W/2,H/2,58,58,'#fffbe6','#8a959c',6);end(.1)
save()
