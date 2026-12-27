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
 a+=((noise(1)*3+n*3+t*4+g*2)*dirt)[:,:,None]
 m=np.clip(((v/h)**4*.27+np.exp(-edge/14)*.24+g*.063+t*.075+n*.05)*dirt,0,.67)[:,:,None]
 a=a*(1-m)+m*[172,136,99]
 mask=(n+.52*g+.43*t+np.exp(-edge/5)*2.1>4.2-.64*dirt)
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

# Hand-painted fillets, bronzed signwriting and spun dials
red='#b3171e'; ink='#190f15'; gold='#f3ba54'; cream='#fff1b0'
panels=json.load(open('decals.json'))
panel='#101319'
def edge(name,weight):
 # Stroke across the cut line, leaving gold bleed for texture filtering.
 rows=panels[name]
 border=[(x,top) for x,top,bottom in rows]+[(x,bottom) for x,top,bottom in rows[::-1]]
 d.line(border+[border[0]],gold,weight,joint='curve')
 end(0)
def curve(P,width=6,c=gold):
 pts=np.array(P)
 n=len(P)-1
 for m in (1,-1):
  q=[]
  for t in np.linspace(0,1,101):
   x,y=sum(math.comb(n,i)*(1-t)**(n-i)*t**i*p for i,p in enumerate(pts))
   q.append((W/2+m*x,y))
  d.line(q,c,width,joint='curve')
def flourish(y,f):
 for pts,b in [([(0,0),(280,-6),(340,-190),(510,-125),(480,1),(385,-23),(443,-74)],9),
               ([(70,13),(410,-7),(615,-175),(917,-99)],6),
               ([(185,3),(508,13),(583,-96),(744,-80)],12),
               ([(20,-26),(90,-17),(450,-202),(420,-110)],4)]:
  p=[(.83*x,y+h*f) for x,h in pts]
  curve(p,b+12,ink);curve(p,b)
 for m in [1,-1]:
  poly([(W/2+m*x,y+v*f) for x,v in [(0,13),(100,-15),(0,-65)]],ink,gold,5)
begin('door',0,0,1000,616,panel)
flourish(170,-1);flourish(1062,1)
# two-tone shadow, arched baseline
label('BIG RIDGE',(129,408,1742,287),cream,'georgiaz.ttf',panel,16,'#88602b')
A=np.array(im);A[545:780,:,0:3]=np.where((A[545:780,:,1]>180)[:,:,None],[255,190,70],A[545:780,:,:])
for i in range(W):A[260:850,i]=np.roll(A[260:850,i],round(104*(i/(W/2)-1)**2-53),axis=0)
im=Image.fromarray(A);d=ImageDraw.Draw(im)
label('H A U L I N G',(345,735,1310,181),cream,'MTCORSVA.TTF',panel,12,'#88602b')
for m in (-1,1):
 poly([(1000+m*x,y) for x,y in [(708,832),(895,799),(713,875)]],panel,gold,8)
edge('door',38)
begin('scroll',1008,0,1032,270,panel)
curve([(0,242),(242,271),(569,503),(705,265),(573,210),(572,330),(623,274)],12)
curve([(0,259),(101,271),(610,439),(463,283)],7,cream)
curve([(555,298),(480,119),(346,276),(170,213),(0,107)],10,gold)
curve([(603,331),(824,229),(809,280),(943,293)],10,gold)
curve([(0,372),(262,399),(714,374),(936,341)],5,cream)
edge('scroll',32)
begin('plate',1008,278,514,206,'#f0ebd3')
for a,c in [(16,ink),(23,'#b89850')]:d.rounded_rectangle((a,a,W-a,H-a),24,outline=c,width=8)
label('BIG 0004',(102,89,W-204,H-178),'#132534','ARIALNB.TTF',None)
for i in [101,W-101]:
 for j in [50,H-50]:oval(i,j,15,9,'#554536')
end(.42)
begin('grate',1530,278,510,206,'#bdc4c5')
for j in range(5):
 for i in range(13):
  x,y=i*81+5+j%2*40,38+j*84
  oval(x,y+3,23,24,'#fbfaf3');oval(x,y,23,23,'#1d2225')
end(.25)
begin('waist',1008,492,1032,124,panel)
edge('waist',36)
for j,title in enumerate(['MPH','RPM x100','OIL PSI','FUEL','VOLTS','WATER','AIR 1','AIR 2']):
 begin('dial'+str(j),j*256,624,248,248,'#171819')
 for a,c in [(244,'#736454'),(236,'#07080b'),(221,'#25252a'),(185,'#18191d')]:oval(248,248,a,a,c)
 for i in range(41):
  t=pi*(.785+i*.03575)
  def pt(l):return(248+l*cos(t),248+l*sin(t))
  d.line([pt(218),pt(180 if i%5==0 else 202)],cream if i<34 else '#ff4b22',7 if i%5==0 else 3)

 for i in range(9):
  t=pi*(.785+i*.17875);x,y=pt(145)
  val=str(int([10*i,4*i,10*i,0,8+i,80+20*i,15*i,15*i][j]))
  if j==3:val={0:'E',4:'1/2',8:'F'}.get(i,'')
  if val:label(val,(x-13*len(val),y-20,26*len(val),40),'#fff5df','ARIALNB.TTF',None)
 label(title,(173,305,150,39),cream,'ARIALNB.TTF',None)
 if not j:label('036721',(181,370,134,28),white,'ARIALNB.TTF',None)
 t=[2.52,3.55,4.64,4.15,5.11,4.78,5.69,5.56][j]
 d.line([pt(-56),pt(195)],'#fa4c1a',13);oval(248,248,27,27,'#ccaf8b','#faf4d3',6);oval(248,248,21,21,ink)
 end(.06)
begin('wood',0,880,1040,398,'#682e17')
for _ in range(1600):
 y=r.randrange(H);x=r.randrange(W)
 d.arc((x-800,y,x+800,y+r.randint(1,96)),180,360,r.choice(['#84361b','#581f14','#693119','#9a4b20']),width=r.randint(1,4))
end(.35)
begin('cloth',1048,880,992,398,'#b47244')
# diamond tufting with puckered seams
v,u=np.mgrid[0:H,0:W];a=np.sin((v+u)*pi/200);b=np.sin((v-u)*pi/200)
f=np.abs(a*b)**.28
im=Image.fromarray(np.uint8(np.clip(np.asarray(im).astype(float)+(f*98-72+9*np.sin(v*pi/100))[:,:,None],0,255)));d=ImageDraw.Draw(im)
for j in range(9):
 for i in range(10):
  x,y=200*i+100*(j%2),j*100
  oval(x,y,19,17,'#4a2117');oval(x,y-4,13,13,'#c08559','#66381a',3)
end(.33)
for i,(name,c) in enumerate([('cab',red),('body','#791018'),('steel','#94979a'),('dark','#313135'),('floor','#776960'),('hub','#c0c5c9')]):
 begin(name,i%3*492,1290+i//3*376,484,368,c)
 for _ in range([22,64,50,40,890,18][i]):
  x=r.randrange(W);y=r.randrange(H)
  d.line((x,y,x+r.randrange(-22,22),y+r.randrange(4,118)),r.choice(['#762526','#95312a']) if i==1 else r.choice(['#77322a','#b35336']) if i==0 else r.choice(['#62483b','#ab8660']) if i!=4 else r.choice(['#524538','#a1907a']),r.randrange(1,4))
 end([.46,.89,.74,.55,1.56,.32][i])
begin('rubber',1476,1290,560,366,'#232328');end(.42)
begin('lens',1476,1666,386,272,'#5e6266')
for i in range(380,0,-1):
 k=int(165+60*cos(i/64)+24*sin(i/10))
 oval(386,272,i,i*.72,(k,k,min(k+6,255)))
for i in range(23):
 x=15+i*34
 d.line((x,14,x,H-14),'#91989a',7);d.line((x+9,14,x+9,H-14),white,4)
for j in range(6):d.line((8,30+j*94,W-8,30+j*94),'#cacdc7',4)
oval(386,272,74,60,'#cbc9a9','#807b64',6);oval(386,272,54,42,white)
end(.19)
begin('mesh',1870,1666,166,272,'#101318')
for j in range(24):d.line((0,j*23,W,j*23),'#45474b',6)
end(.18)
begin('tread',1476,1946,562,94,'#919598')
for i in range(36):
 for j in range(5):
  x,y=i*32,j*40;t=11*(-1)**(i+j)
  d.line((x,y-t,x+20,y+t),'#313539',10);d.line((x,y-t-3,x+20,y+t-3),'#c3c7c8',8)
end(.36)
sheet.save('signwork.jpg',quality=88,subsampling=2,optimize=True)
json.dump(regions,open('layout.json','w'))



