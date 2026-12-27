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
# Print each tile with a four pixel gutter. Paint colours are specified in sRGB.
def end(dirt=1,paint=False):
 x,y,w,h=list(regions.values())[-1]
 a=np.array(im.resize((w,h),Image.Resampling.LANCZOS),dtype=float)
 def noise(k):
  return np.array(Image.fromarray(rng.normal(size=(max(2,h//k),max(2,w//k))).astype('f')).resize((w,h)))
 v,u=np.mgrid[0:h,0:w]
 edge=np.minimum.reduce([v,u,h-v-1,w-u-1])
 n=noise(2);g=noise(12);t=noise(39); grain=noise(1)
 a+=((grain*4+n*3+t*4+g*2.7)*dirt)[:,:,None]
 m=np.clip(((v/h)**5*.34+np.exp(-edge/12)*.15+g*.06+t*.06+n*.043)*dirt,0,.65)[:,:,None]
 a=a*(1-m)+m*[165,132,94]
 score=n+.48*g+.5*t+.36*grain+np.exp(-abs(edge-13)/5)*1.55
 mask=score>4.8-.68*dirt
 a[mask]=np.array([80,51,34])+grain[mask,None]*15
 if paint:
  a+=np.exp(-abs(edge-13)/3)[:,:,None]*16
  a[score>4.85]=[166,149,118]
  # Compensate for the sub-unit chroma bias of this JPEG palette.
  bias=(-.4,.07,-.77) if name=='cab' else (.05,-.2,-.65)
  a+=np.array(paint)+bias-a.mean((0,1))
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


ink='#252622';gold='#ffb526';cream='#fff5d6'
def stencil(s,rect,c):label(s,rect,c,'STENCIL.TTF',None)
def frame():
 d.rectangle((29,29,W-30,H-30),outline='#9c8b68',width=5)
 for x in (53,W-54):
  for y in (52,H-53):
   oval(x,y,13,13,'#151410');oval(x,y-3,9,9,'#b8ab8b','#5d564c',3)
def scuff(n):
 for i in range(n):
  x=r.randrange(W);y=r.randrange(H)
  d.line((x,y,x+r.randrange(-5,10),y+r.randrange(2,20)),r.choice(['#514639','#494535','#957452']),r.randrange(1,5))
begin('works',0,0,1536,350,ink)
frame()
stencil('MOUNTAIN ROAD WORKS',(126,112,W-252,268),cream)
stencil('ROCK AND GRAVEL ONLY',(604,445,W-1208,142),gold)
for x in [138,W-540]:
 d.rectangle((x,505,x+402,517),gold)
scuff(2600);end(.78)
begin('keep',0,358,1060,258,ink)
frame()
stencil('KEEP BACK',(139,94,W-278,H-188),gold)
scuff(1600);end(.78)
begin('door',1544,0,504,228,ink)
frame();stencil('6 X 6',(105,100,W-210,H-200),cream);scuff(200);end(.59)
begin('plate',1068,358,592,258,'#111413')
d.rounded_rectangle((34,35,W-34,H-35),27,outline='#aea998',width=6)
label('66 X 0006',(105,111,W-210,H-222),'#fffef6','ARIALNB.TTF',None)
for x in [69,W-69]:oval(x,H/2,12,12,'#ada89e')
end(.42)
begin('haz',1544,236,504,114,'#edac19')
for i in range(-2,8):
 x=i*177
 poly([(x,0),(x+84,0),(x+185,H),(x+101,H)],'#bf2516')
scuff(140);end(.59)
begin('grate',1668,358,380,258,'#80807a')
for j in range(11):
 for i in range(17):
  x,y=i*46+12+j%2*23,j*47+27
  oval(x,y+4,16,16,'#d1cabb');oval(x,y,16,16,'#171718')
end(.47)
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

# Woven canvas with stitched edges and padded ribs
begin('cloth',0,880,570,398,'#747054')
v,u=np.mgrid[0:H,0:W]
f=np.sin(u*pi/151)**2
im=Image.fromarray(np.uint8(np.clip(np.array(im,dtype=float)+(9*np.sin(v*1.65)+6*np.cos(u*1.78)-24*np.exp(-f*14)+6*f)[:,:,None],0,255)))
d=ImageDraw.Draw(im)
for x in range(151,W,151):
 for y in range(0,H,17):d.line((x+6,y,x+6,y+10),'#b2a582',3)
end(.54)
begin('wall',578,880,398,398,'#252323')
for rad,col,b in [(360,'#363434',5),(350,'#19181a',4),(267,'#151518',6),(253,'#45403e',6)]:
 oval(398,398,rad,rad,None,col,b)
for i in range(88):
 t=i*pi/44
 d.line([(398+rr*cos(t),398+rr*sin(t)) for rr in (330,345)],'#494641',5)
for i in range(9100):
 t=r.random()*2*pi;rad=r.gauss(366+14*sin(9*t)+10*sin(13*t),42);x,y=398+rad*cos(t),398+rad*sin(t)
 oval(x,y,r.expovariate(.45),r.expovariate(.6),r.choice(['#554333','#866c4c','#352f29']))
end(.38)
begin('mud',984,880,350,398,'#1c1c1e')
for i in range(7200):
 x,y=r.randrange(W),r.randrange(H)
 oval(x,y,r.uniform(1,5),r.uniform(1,5+y/135),r.choice(['#4b4036','#695437','#39312b']))
end(.68)
begin('tool',1342,880,198,398,'#ad6938')
for i in range(210):
 x=r.randrange(W);y=r.randrange(H)
 d.line((x,y,x+4,y+169),r.choice(['#76442d','#d18a48']),3)
end(.55)
begin('data',1548,880,500,210,'#181919')
for i,title in enumerate(['TRANSFER CASE','LOW    N    HIGH','STOP BEFORE SHIFT']):
 label(title,(68,55+i*110,W-136,75),gold if i==0 else cream,'ARIALNB.TTF',None)
end(.2)
begin('tyres',1548,1098,500,180,ink)
stencil('TYRES ALL ROUND',(54,52,W-108,97),cream)
stencil('KEEP 60 PSI',(144,196,W-288,94),gold)
end(.6)
for i,(name,c) in enumerate([('cab','#5b6236'),('body','#4d5430'),('steel','#827f75'),('dark','#333439'),('floor','#655747'),('hub','#66683e')]):
 begin(name,i%3*492,1290+i//3*376,484,368,c)
 for _ in range([77,117,125,90,420,87][i]):
  x=r.randrange(W);y=r.randrange(H)
  l=r.expovariate(.035 if i!=4 else .03)
  d.line((x,y,x+r.uniform(-.54,.54)*l,y+l),r.choice(['#534128','#9b875b','#695336']) if i!=4 else r.choice(['#4a3f35','#8d7a66','#776652','#57493c']),r.randrange(1,4))
 end([.77,.94,.74,.55,1.42,.72][i], [(91,98,54),(77,84,48),False,False,False,False][i])
begin('rubber',1476,1290,560,366,'#212022');end(.48)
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




