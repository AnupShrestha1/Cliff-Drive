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
 n=noise(6); g=noise(13); t=noise(43)
 a+=((noise(1)*.42+n*.85+t*6+g*3)*dirt)[:,:,None]
 m=np.clip(((v/h)**4*.32+np.exp(-edge/14)*.24+g*.063+t*.075+n*.018)*dirt,0,.67)[:,:,None]
 a=a*(1-m)+m*[172,136,99]
 mask=(n+.52*g+.43*t+np.exp(-edge/5)*2.45>4.45-.64*dirt)
 a[mask]=np.array([91,55,35])+noise(2)[mask,None]*16
 if list(regions)[-1] not in ('fur','brown','hoof','eye'):a*= (1-.32*np.exp(-v/(h*.085))-.16*np.exp(-(h-v)/9))[:,:,None]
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


palette=dict(paint_bus='148d89',paint_cab='d64826',paint_jeep='788057',dark='191a20',steel='989389',rim='cec6ad',black='25262a',cream='ffe7ac',
 yellow='ffba14',red='df301d',blue='2479a0',tank='86c9ce',wood='98532a',canvas='4c5140',seat='753927',gold='ff8210',
 fur='f4dfba',brown='874326',hoof='332526',eye='110f0b',rust='643a24',tin='596364',white='eee8d5',mud='986738')
for i,(k,c) in enumerate(palette.items()):
 begin(k,i%8*256,i//8*256,256,256,'#'+c)
 if k=='wood':
  for j in range(115):
   x=r.randrange(W);y=r.randrange(H);oval(x,y,r.randrange(1,5),r.randrange(14,190),r.choice(['#a86a42','#693719','#794726']))
 if k=='dark':
  for j in range(0,W,48):
   d.line((j,0,j+21,245,j,512),'#101114',10)
 if k in ['canvas','black','blue']:
  for j in range(16):
   x=j*32;poly([(x,510),(x+14,510),(x+r.randrange(-22,22),r.randrange(65,440))],tuple(int(v*.78) for v in im.getpixel((0,0))))
 end(.35 if k in ['eye','dark','hoof'] else 1.33 if k in ['mud','steel','rust'] else .84)
for i,(s,c) in enumerate(zip(['HILL EXPRESS','HORN PLEASE','WATER TANKER','KEEP DISTANCE','CHAI','HP 07  4821'],[ink,red,teal,ink,red,gold])):
 begin(s,i%2*1024,1024+i//2*240,1024,240,c)
 trim()
 label(s,(120,81,1800,303),ink if i==5 else cream,outline=ink if i!=5 else None,border=10,shadow=red if i in (0,2,3) else None)
 end(.61)
begin('stripe',0,1744,1536,304,ink)
for y,c in [(18,gold),(39,cream),(70,red),(524,cream),(566,gold),(588,ink)]:d.rectangle((0,y,W,H),c)
for j in range(0,W,384):
 poly([(j,300),(j+210,83),(j+374,300),(j+210,511)],teal,cream,10)
 flower(j+205,300,143,gold)
end(.66)
begin('lens',1536,1744,304,304,ink)
for j in range(290,0,-1):
 a=int(251-111*(j/290)**4);oval(304,304,j,j,(a,a,int(a*.91)))
for j in range(64,550,24):
 h=(253**2-(j-304)**2)**.5
 d.line((j,304-h,j,304+h),'#969589',6)
oval(304,304,81,81,white,'#b19767',9)
end(.3)
sheet.save('traffic.jpg',quality=81,optimize=True)
json.dump(regions,open('layout.json','w'),indent=2)



