"""Shared brushes for paint.py in twelve/ and dumper/, after Astra's Electric Tipper: one 2048 sheet of signs, dials and worn metal."""
from PIL import Image,ImageDraw,ImageFont,ImageFilter
import numpy as np, random as r, json
from math import sin,cos,pi
r.seed(12);rng=np.random.default_rng(12)
sheet=Image.new('RGB',(2048,2048),'#2a2d30');regions={};INSET=12
cream='#fff2d2';white='#f7f5ee';ink='#12151b'
FULL=('plate','sign','tail','badge','name','num','dash','chev','grill','lens','data')
def rgb(c):return tuple(int(c[i:i+2],16) for i in (1,3,5))
def begin(name,x,y,w,h,c):
 global im,d,W,H,now
 W,H=w*2,h*2;now=name;im=Image.new('RGB',(W,H),c);d=ImageDraw.Draw(im);regions[name]=[x,y,w,h]
def end(dirt=1,target=None,chips=None):
 """Adds dust and grain, keeps a painted tile's average exactly on `target`, and runs its edges out so nothing bleeds in."""
 x,y,w,h=regions[now];a=np.array(im.resize((w,h),Image.Resampling.LANCZOS)).astype(float)
 def noise(k):return np.array(Image.fromarray(rng.normal(size=(max(2,h//k),max(2,w//k))).astype('f')).resize((w,h),Image.Resampling.BICUBIC))
 a+=((noise(1)*3+noise(2)*4+noise(13)*4+noise(47)*7)*dirt)[:,:,None]
 dust=np.clip(noise(29)*.5+noise(9)*.3,0,1)*np.linspace(.15,1,h)[:,None]*.16*dirt;a=a*(1-dust[:,:,None])+np.array([150,126,96])*dust[:,:,None]
 if target:
  for _ in range(4):a+=np.array(rgb(target))+.3-np.clip(a,0,255).mean((0,1))
 tile=np.uint8(np.clip(a,0,255))
 if now in FULL:
  art=Image.fromarray(tile[2:-2,2:-2]).resize((w-2*INSET,h-2*INSET),Image.Resampling.LANCZOS);tile=np.pad(np.asarray(art),((INSET,INSET),(INSET,INSET),(0,0)),mode='edge')
 sheet.paste(Image.fromarray(np.pad(tile,((4,4),(4,4),(0,0)),mode='edge')),(x-4,y-4))
def poly(p,c,line=None,l=3):
 d.polygon(p,c)
 if line:d.line(list(p)+[p[0]],line,l,joint='curve')
def oval(x,y,a,b,c,o=None,l=3):d.ellipse((x-a,y-b,x+a,y+b),c,o,l)
def label(s,rect,c=cream,font='ROCKEB.TTF',outline=None,border=5,shadow=None,deep=0,two=None):
 """Lettering squeezed into a box; `deep` gives it a painted block shadow, `two` a second colour for its lower half."""
 f=ImageFont.truetype('C:/Windows/Fonts/'+font,220);a,b,e,g=f.getbbox(s);k=Image.new('L',(e-a+10,g-b+10));ImageDraw.Draw(k).text((5-a,5-b),s,255,font=f)
 x,y,w,h=map(int,rect);m=k.crop(k.getbbox()).resize((w,h),Image.Resampling.LANCZOS)
 for i in range(deep,0,-1):im.paste(shadow,(x+i,y+i),m)
 if outline:
  for i in range(16):im.paste(outline,(int(x+border*cos(i*pi/8)),int(y+border*sin(i*pi/8))),m)
 im.paste(c,(x,y),m)
 if two:
  q=m.copy();ImageDraw.Draw(q).rectangle((0,0,w,int(h*.52)),0);im.paste(two,(x,y),q)
def text(s,x,y,w,h,c=white,f='bahnschrift.ttf'):label(s,(x-w/2,y-h/2,w,h),c,f)
def dial(x,y,R,name,marks,at,red=.8,unit=''):
 oval(x,y,R,R,'#8f979c');oval(x,y,R*.93,R*.93,'#1a1d20');oval(x,y,R*.88,R*.88,'#0c0e10')
 for i in range(31):
  a=(140+i*260/30)*pi/180;big=i%(30//(len(marks)-1))==0 if len(marks)>1 else i%6==0
  d.line([(x+R*.83*cos(a),y+R*.83*sin(a)),(x+R*(.67 if big else .75)*cos(a),y+R*(.67 if big else .75)*sin(a))],'#ff5a3a' if i/30>=red else white,max(3,int(R*(.035 if big else .02))))
 for i,m in enumerate(marks):
  a=(140+i*260/(len(marks)-1))*pi/180;text(m,x+R*.5*cos(a),y+R*.5*sin(a),R*.105*len(m)+R*.03,R*.17)
 text(name,x,y+R*(.42 if len(marks)>4 else .72),min(R*.6,R*.11*len(name)),R*.13,'#ffcf5c')
 a=(140+at*260)*pi/180;poly([(x-R*.05*sin(a),y+R*.05*cos(a)),(x+R*.7*cos(a),y+R*.7*sin(a)),(x+R*.05*sin(a),y-R*.05*cos(a))],'#ff4a22');oval(x,y,R*.12,R*.12,'#31363a','#6d757a',3)
def scratches(n,cols,long=40,lean=.35):
 for _ in range(n):
  x=r.randrange(W);y=r.randrange(H);q=r.expovariate(1/long);d.line((x,y,x+r.uniform(-lean,lean)*q,y+q),r.choice(cols),r.randrange(1,4))
def save():
 sheet.save('signwork.jpg',quality=90,subsampling=0,optimize=True);json.dump(regions,open('layout.json','w'))
