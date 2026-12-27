"""blender -b -t 4 --factory-startup --python-exit-code 1 -P build.py -- trike|rocket|army|twelve|electric|dumper [model | draft shot ... | render shot ...]
Builds ../<id>/truck.glb and truck.blend. The mesh, tyre and render helpers are the Euro Cab-over's; sizes come from ../specs.json."""
import sys,re
from pathlib import Path
here=Path(__file__).resolve().parent;argv=sys.argv[sys.argv.index('--')+1:];which=argv[0];what=argv[1] if len(argv)>1 else 'model'
src=here.parent/'euro/build_truck.py';__file__=str(src)
code=src.read_text(encoding='utf-8-sig');code=code[:re.search(r'^setup\(\)',code,re.M).start()]
sys.argv=sys.argv[:sys.argv.index('--')]+['--','render']
exec(compile(code,str(src),'exec'),globals())
root=here.parent/which;os.chdir(root)
layout=json.load(open('layout.json'));S=json.load(open(here.parent/'specs.json'))[which]
FULL={'plate','dash','chev','head','cloth','floor'}|{k for k in layout if layout[k][1]<1170 and k not in('canvas','wood')}
def uv_window(k,width,height):
    if k in FULL:return 1.,1.
    _,_,w,h=layout.get(k,layout['dark'])
    return min(1,width*256/(w-2*UV_INSET)),min(1,height*256/(h-2*UV_INSET))
setup()
T,K,A6,W12,EV,Q=[which==k for k in('trike','rocket','army','twelve','electric','dumper')]
R=S['R'];B=S['bed'];a0,a1,b0,b1=-B['z1'],-B['z0'],B['y0'],B['y1'];dz=b0-1.35;mid=(a0+a1)/2;span=a1-a0;tall=b1-b0
fr,bk=-S['front'],-S['back'];top=2*R+.18
WH=[dict(w,y=-w['z']) for w in S['wheels']];rears=sorted({w['y'] for w in WH if not w['steer']});fronts=sorted({w['y'] for w in WH if w['steer']})
DUAL=not A6
def bolt(p,n,r=.016,h=.014,k='chrome'):rod(p,V(p)+V(n)*h,r,k,6)

def running_gear():
    done={}
    for w in WH:
        s=1 if w['x']>=0 else -1;p=V((w['x'],w['y'],R));name='Wheel_'+w['name'];key=(s,bool(w['steer']))
        if key in done:
            ob=done[key].copy();ob.name=name;ob.location=p;scene.collection.objects.link(ob);parts.append(ob);continue
        Mesh(name,p);dual=DUAL and not w['steer'];P=V((w['x'],w['y'],.52))
        M.o=P
        if dual:
            tire(P+s*.165*X,s,True);a=s*X;c=P-.165*a
            lathe(c,a,[(-.135,.28),(-.135,.43),(-.084,.499),(.084,.499),(.135,.43),(.135,.28)],28,'rubber',True)
            for j in range(28):
                U=rot(tau*j/28+asin(.046/.52),'X');box(c+U@(Z*(sqrt(.52**2-.046**2)-.014)),(.191,.092,.028),'rubber',R=U)
            rod(c-.135*a,c+.23*a,.29,'dark',16)
        else:
            tire(P,s,False)
            if T:lathe(P-.1*X,-X,[(0,.29),(.03,.27),(.02,.16),(.075,.12),(.085,.02)],20,'hub',caps=True)
        wide=1 if dual or w['steer'] and not(A6 or Q) else (.13 if w['steer'] else .15)*1.0/.131 if A6 else .13/.125
        for v in M.v:v.x*=wide;v.y*=R/.52;v.z*=R/.52
        M.o=p;done[key]=M.finish()

def mudguard(s,y,k='rubber',hw=.325,xc=.922,ends=True,gap=.008):
    prof=[(-hw,R+gap),(hw,R+gap),(hw,R+gap+.014),(-hw,R+gap+.014)]
    for a in range(12):
        t=a*pi/12;f=lambda x,r,u:(s*(xc+x),y+r*cos(u),R+.18+r*sin(u))
        for (x,r),(xx,rr) in zip(prof,prof[1:]):
            M.face([f(x,r,t),f(xx,rr,t),f(xx,rr,t+pi/12),f(x,r,t+pi/12)][::s],k,[(a/12,0),(a/12,1),((a+1)/12,1),((a+1)/12,0)][::s],smooth=x!=xx)
    if ends:
        for t in(-1,1):box((s*xc,y+t*(R+gap+.014),R+.09),(hw*2-.005,.022,.18),k)
    box((s*.54,y,top+.012),(.10,.094,.1),'dark')

RAIL=.375 if Q else .42
def chassis():
    Mesh('Chassis');z=.982+dz;f0=fr+.28 if not T else -1.62;L=a1-.25-f0
    for s,_ in SIDES:
        box((s*RAIL,f0+L/2,z),(.15 if not Q else .13,L,.277),'dark',.009)
        for i in range(int(L/.33)):
            bolt((s*(RAIL+.077 if not Q else RAIL+.066),f0+.15+i*.33,z+(.07 if i%2 else -.07)),s*X,k='steel')
    for i in range(6):box((0,f0+.15+(L-.3)*i/5,z+.01),(.83,.11,.18),'dark')
    for y in rears:
        rod((-.637,y,R),(.637,y,R),.085,'dark',12);rod((0,y-.15,R),(0,y+.15,R),.2,'dark',12)
        rod((0,y-.16,R),(0,y-.2,R),.07,'steel',10)
    for y in fronts:
        if T:continue
        rod((-.886,y,R),(.886,y,R),.038,'dark',10);rod((-.542,y,R),(.542,y,R),.085,'steel',10)
        if A6:rod((.12,y-.13,R),(.12,y+.13,R),.17,'dark',12)
    for y in rears+([] if T else fronts):
        for s,_ in SIDES:
            for j in range(4):box((s*(RAIL-.0),y,R+.16+j*.036),(.105,.72+j*.13,.03),'dark' if j%2 else 'steel')
            for t in(-1,1):beam((s*RAIL,y+t*.48,R+.24),(s*RAIL,y+t*.52,z-.05),.07,.08,'dark')
    chain=([] if T else [fronts[-1]+.3 if not W12 else fronts[-1]+.3])
    if chain:rod((0,chain[0],R+.12),(0,rears[0]-.2,R),.055,'steel',10)
    if len(rears)>1:rod((0,rears[0]+.15,R),(0,rears[1]-.15,R),.055,'steel',10)
    if not T:box((0,fronts[0]+(.1 if not EV else .3),z-.12),(.66 if not Q else .56,1.05,.6),'dark',.06)
    for s,_ in SIDES:
        box((s*.427,-S['hinge'][1],S['hinge'][0]-.09),(.214,.233,.18),'dark',.019)
        for y in rears:
            if A6:mudguard(s,y,'dark',.2,.98)
            else:mudguard(s,y,'body' if Q or T else 'rubber')
        for y in([rears[0]-R-.05] if not(W12) else [])+[rears[-1]+R+.05]:
            box((s*.93,y,.50+dz*.6),(.6 if DUAL else .42,.022,.56),'rubber',.007);front(s*.93,y+.013,.27+dz*.6,.4,.05,'1' if K or T else '3',1)
    if W12:
        for s,_ in SIDES:mudguard(s,fronts[1],'rubber',.2,1.02,gap=.035)
    # tail beam, lamps and plate
    y=bk-.12;zl=.62+dz*.8
    for s,_ in SIDES:box((s*.45,y-.1,zl+.17),(.1,.11,.5+dz*.4),'dark',.01)
    box((0,y,zl),(2.38,.14,.24),'dark' if not Q else '1',.025,True)
    front(0,y+.073,zl,.6,.12,'plate',1)
    for s,L_ in SIDES:
        box((s*.92,y+.07,zl),(.5,.06,.17),'rubber',.015)
        for x,w,k in[(.76,.12,'reverse'),(.92,.18,'brake'),(1.08,.1,'blink')]:box((s*x,y+.105,zl),(w,.03,.115),k,.01)
        front(s*.5,y+.073,zl,.3,.1,'chev',1)
        empty('Lamp_T'+L_,(s*.92,y+.13,zl))
    lathe((0,y+.14,zl+.24),Z,[(.02*sin(i*tau/6),.085+.02*cos(i*tau/6)) for i in range(6)],14,'steel',True);box((0,y+.03,zl+.24),(.22,.16,.12),'steel',.01)
    # what hangs between the axles
    ya=(fronts[-1]+R+(.68 if K else .42)) if not T else -.95;yb=rears[0]-R-.17;ln=yb-ya;c=(ya+yb)/2
    if W12:ya=fronts[-1]+R+.2;ln=yb-ya;c=(ya+yb)/2
    zt=.80+dz*.7
    if ln>.35:
        if EV:
            for s,_ in SIDES:
                box((s*.86,c,zt),(.62,ln,.6),'3',.05,True);side(s,1.175,c,zt,ln-.12,.44,'cells')
                box((s*1.18,c,zt-.29),(.03,ln-.1,.03),'0')
        else:
            lathe((.86,c,zt),Y,[(-ln/2,.2),(-ln/2+.02,.25),(-ln/2+.06,.28),(ln/2-.06,.28),(ln/2-.02,.25),(ln/2,.2)],22,'chrome' if K else 'hub' if T or A6 or Q else 'steel',caps=True)
            for t in(-.3,.3):lathe((.86,c+t*ln,zt),Y,[(-.03,.275),(-.03,.297),(.03,.297),(.03,.275)],20,'dark')
            rod((.86,c,zt+.27),(.86,c,zt+.33),.06,'dark',10)
            box((-.86,c,zt),(.56,ln,.5),'dark' if not A6 else 'cab',.03,True)
            side(-1,1.146,c,zt,min(ln-.1,.5),.3,{'army':'small','trike':'chev','twelve':'number','dumper':'stripe','rocket':'lace'}[which]) if ln>.4 else None
        for s,_ in SIDES:box((s*.62,c,z-.02),(.4,.1,.1),'dark')
    # exhaust
    if EV:e=V((-.45,bk-.3,.7))
    elif A6 or Q or W12:
        x=-1.0 if not Q else -1.08;y=a0-.24 if not Q else a0-.32;zz=b0+.02;h=1.35 if not Q else 1.25
        rod((x,y,zz-(.09 if W12 else .35)),(x,y,zz+h),.055,'chrome' if W12 else 'dark',12);rod((x,y,zz+.1),(x,y,zz+h*.7),.085,'steel',14)
        rod((x,y,zz+h),(x,y+.12,zz+h+.1),.055,'dark',10);e=V((x,y+.14,zz+h+.12))
    else:
        rod((-.535,rears[0]-.7,R+.12),(-.535,rears[-1]+R+.12,R+.2),.036,'dark',10);rod((-.535,rears[-1]+R+.12,R+.2),(-.72,bk-.12,R+.22),.05,'steel',10);e=V((-.75,bk-.08,R+.22))
    empty('Exhaust',e)
    extras()
    M.finish()

def extras():
    if EV: # battery tower between cab and bed
        y=(-1.7+a0-.12)/2;d=a0-.14+1.7
        box((0,y,1.85),(2.3,d,1.42),'3',.06,True)
        for s,_ in SIDES:
            side(s,1.153,y,1.85,d-.08,min(1.2,(d-.08)*1.04),'bolt');box((s*1.15,y,2.52),(.03,d-.1,.03),'0')
    if A6: # spare wheel upright behind the cab, jerry cans
        for s in(1,-1):
            for i in range(2):
                box((s*1.08,rears[0]-R-.36+i*.0,1.18),(.16,.2,.3),'cab',.03) if i==0 else None
        box((.0,a0-.1,1.36),(1.9,.08,.06),'dark')
    if Q: # deck, ladders, hand rails
        zf=1.52
        for s,_ in SIDES:
            box((s*1.07,(-3.45+a0-.15)/2,zf),(.32,-(-3.45-(a0-.15)),.05),'cab',.01,True)
            patch((s*1.07,(-3.45+a0-.15)/2,zf+.027),X*.3,Y*(a0-.15+3.4),'grip')
            x=s*1.2
            for y in(-3.4,-2.9,-2.3,-1.7,-1.2):
                if s>0 and y==-1.7:continue
                rod((x,y,zf),(x,y,zf+.72),.017,'1',8)
            for z in(.38,.72):
                rod((x,-3.4,zf+z),(x,-1.2 if s<0 else -2.3,zf+z),.017,'1',8);rod((x,-3.4,zf+z),(s*.62,-3.4,zf+z),.017,'1',8)

def body():
    Mesh('TipperBody',(0,-S['hinge'][1],S['hinge'][0]));cut=.0
    box((0,mid+.02,b0-.054),(2.37,span+.24,.108),'steel',.008,True,finish={(2,1):'floor'})
    box((0,a0-.05,(b0+b1)/2),(2.38,.10,tall),'body',.005,True,finish={(1,1):'floor'})
    rim=['rubber','hub'][K or T];hi=b1
    for i in range(7):box((0,a0+.1+i*(span-.2)/6,b0-.16),(1.17,.1,.1),'dark')
    ribs=[-1.0,-.5,0,.5,1.0]
    for x in ribs:box((x,a0-.115,(b0+b1)/2),(.08,.035,tall-.08),'body',.008)
    box((0,a0-.06,b1+.02),(2.42,.13,.06),'body',.012,True)
    for s,_ in SIDES:
        box((s*1.163,mid,(b0+b1)/2),(.066,span,tall),'body',.004,True,finish={(0,-s):'floor'})
        box((s*.43,mid,b0-.168),(.13,span+.1,.119),'dark',.007)
        rod((s*.32,-S['hinge'][1],S['hinge'][0]),(s*.584,-S['hinge'][1],S['hinge'][0]),.075,'steel',14)
        box((s*1.19,mid,b1+.012),(.112,span+.2,.06),'steel' if W12 or Q else 'wood' if K else 'body' if not EV else 'rubber',.012,True)
        box((s*1.19,mid,b0-.05),(.108,span+.2,.11),'body' if not K else 'wood',.012,True)
        n={'trike':6,'rocket':5,'army':7,'twelve':9,'electric':0,'dumper':6}[which]
        # end posts, then ribs or panels
        for y in(a0-.02,a1-.03):box((s*1.2,y,(b0+b1)/2),(.09,.09,tall-.02),'body' if not K else 'wood',.014,True)
        if K:
            w=span/5
            for i in range(5):
                y=a0+w*(i+.5);side(s,1.199,y,(b0+b1)/2,w-.09,tall-.16,'p%d'%(i if s<0 else 4-i),True)
                if i:box((s*1.214,a0+w*i,(b0+b1)/2),(.05,.07,tall-.06),'wood',.01,True)
            for z in(b0+.055,b1-.05):box((s*1.212,mid,z),(.04,span-.05,.05),'1',.008,True)
            for i in range(24): # fretwork along the top
                y=a0+.1+i*(span-.2)/23
                box((s*1.2,y,b1+.075),(.03,.11,.11),['0','1','2','4'][i%4],.012,R=rot(pi/4,'X'))
        elif EV:
            side(s,1.199,mid,(b0+b1)/2+.1,span-.3,(span-.3)*330/2040,'side',True);box((s*1.2,mid,b0+.12),(.014,span-.25,.022),'0')
        else:
            sg={'trike':(.72,.25),'army':(.62,.3),'twelve':(.80,.36),'dumper':(.80,.44)}[which];w=min(span*sg[0],3.9);ar=layout['side'];h=w*ar[3]/ar[2]
            zs=(b0+b1)/2+(.06 if not Q else .02);yc=mid
            for i in range(n+1):
                y=a0+.06+i*(span-.12)/n
                cover=abs(y-yc)<w/2+.03
                for za,zb in([(b0+.02,zs-h/2-.03),(zs+h/2+.03,b1-.02)] if cover else [(b0+.02,b1-.02)]):
                    if zb-za>.06:box((s*1.212,y,(za+zb)/2),(.06,.085 if not Q else .13,zb-za),'body',.014,True)
            box((s*1.205,yc,zs),(.036,w+.05,h+.05),'dark',.008,True);side(s,1.2245,yc,zs,w,h,'side',True)
            if Q:side(s,1.199,a1-.36,b0+.13,.5,.18,'stripe');
        for i in range(4):box((s*1.243,a0+.35+i*(span-.7)/3,b0-.05),(.014,.1,.04),'blink')
    if T: # rack behind the cab
        for x in(-1,0,1):rod((x*.9,a0-.06,b1),(x*.9,a0-.06,b1+.24),.022,'steel',8)
        rod((-.9,a0-.06,b1+.24),(.9,a0-.06,b1+.24),.024,'steel',8)
    if W12 or A6: # short canopy lip keeps stones off the cab
        box((0,a0-.21,b1+.1),(2.3,.34,.05),'body',.012,True)
        for x in(-.9,-.3,.3,.9):beam((x,a0-.08,b1-.12),(x,a0-.32,b1+.07),.05,.04,'body')
    if Q: # the great canopy
        z=3.16;y0,y1=-2.98,a0-.02
        box((0,(y0+y1)/2,z),(2.44,y1-y0,.07),'body',.02,True)
        for s,_ in SIDES:
            box((s*1.19,(y0+y1)/2,z+.09),(.06,y1-y0,.17),'body',.014,True)
            beam((s*1.0,a0-.1,b1-.1),(s*1.0,a0-.5,z-.04),.1,.09,'body',.01)
        box((0,y0+.03,z+.05),(2.44,.07,.2),'body',.02,True);front(0,y0-.007,z+.05,2.3,.14,'stripe')
        for x in(-.8,-.4,0,.4,.8):box((x,(y0+y1)/2,z-.06),(.09,y1-y0-.1,.07),'body',.012,True)
        box((0,a0-.05,(b1+z)/2),(2.38,.09,z-b1+.06),'body',.01,True)
    if K: # chains and little bells along both sides
        for s,_ in SIDES:
            for i in range(14):
                y=a0+.18+i*(span-.3)/13
                if any(abs(y-w)<R+.18 for w in rears):continue
                h=.3
                rod((s*1.215,y,b0-.12),(s*1.215,y,b0-.12-h),.008,'chrome',4,cap=False)
                lathe((s*1.215,y,b0-.12-h),-Z,[(0,.012),(.02,.03),(.06,.036),(.075,.045)],8,'1')
    TB=M.finish()
    Mesh('Tailgate',(0,a1+.08,b1-.03));yc=a1+.036
    box((0,yc,(b0+b1)/2),(2.255,.072,tall),'body',.006,True,finish={(1,-1):'floor'})
    for z in(b0+.05,b1-.04):box((0,a1+.085,z),(2.25,.045,.09),'body' if not K else 'wood',.01,True)
    ar=layout['tail'];h=min(tall-.34,1.7*ar[3]/ar[2]);w=h*ar[2]/ar[3];zc=(b0+b1)/2+.02
    box((0,a1+.078,zc),(w+.06,.02,h+.06),'dark',.006);front(0,a1+.0895,zc,w,h,'tail',1,True)
    for s,_ in SIDES:
        for x in(1.06,(w/2+1.06)/2+.02):box((s*x,a1+.09,(b0+b1)/2),(.07,.036,tall-.14),'body',.01,True)
        rod((s*.8,a1+.08,b1-.03),(s*1.225,a1+.08,b1-.03),.036,'dark',12)
        for z in(b0+.1,):box((s*1.1,a1+.115,z),(.09,.05,.14),'steel',.008)
    G=M.finish(TB)
    y=a0+.42;foot=.57+dz*.3;end=b0-.112
    Mesh('Ram',(0,y,foot));l=end-foot
    rod((0,y,foot),(0,y,foot+l*.58),.145,'dark' if not Q else 'cab',16);rod((0,y,foot+l*.58),(0,y,end),.105,'chrome',16)
    for t in(.02,.5):rod((0,y,foot+l*t),(0,y,foot+l*t+.045),.157,'hub',16)
    return TB,G,M.finish()

def cab_shell(yf,yb,w,zf,zb,zt,zr,rk,dy0,dy1,k='cab',roof='cab',split=False,rr=.13,rear_window=True):
    """A cab from its main lines: windscreen foot yf, back yb, half width w, floor, belt, window top and roof heights, rake, door from dy0 to dy1."""
    box((0,(yf+yb)/2,zf+.03),(2*w-.08,yb-yf-.06,.06),'dark',.01)
    if rear_window:
        for x,ww in((-w*.72,w*.52),(w*.72,w*.52)):box((x,yb-.05,(zb+zt)/2),(ww,.09,zt-zb),k,.01,True)
        box((0,yb-.05,(zf+zb)/2),(2*w-.03,.1,zb-zf),k,.02,True)
        for x in(-w*.455,0,w*.455):box((x,yb-.05,(zb+zt)/2),(.035,.05,zt-zb),'rubber')
    else:box((0,yb-.05,(zf+zt)/2),(2*w-.03,.1,zt-zf),k,.025,True)
    loft([(zt-.03,w-.015,yf+rk-.05,yb+.01,rr*.6),(zt+.02,w+.012,yf+rk-.09,yb+.02,rr),(zr-.07,w,yf+rk-.06,yb+.015,rr),(zr-.015,w-.05,yf+rk,yb-.03,rr),(zr,w-.16,yf+rk+.12,yb-.14,rr*.8)],roof,5,True)
    for s,_ in SIDES:
        x=s*(w-.065);d=V((0,rk,zt-zb)).normalized()
        beam((x,yf+.055,zb-.03),(x,yf+rk+.05,zt+.01),.125,.12,k,.028)
        beam((s*(w-.135),yf+.02,zb),(s*(w-.135),yf+rk+.02,zt),.03,.035,'rubber')
        # between pillar and door, and the panel behind the door
        if dy0-yf>.03:
            box((s*(w-.05),(yf+dy0)/2,(zf+zb)/2),(.1,dy0-yf+.0,zb-zf),k,.018,True)
            M.face([V((s*(w-.01),y,z)) for y,z in[(yf+.12,zb),(dy0,zb),(dy0,zt),(yf+rk+.1,zt)]][::s],k) if dy0-yf-rk-.1>.05 else None
        if yb-dy1>.06:
            box((s*(w-.05),(dy1+yb)/2,(zf+zt)/2),(.1,yb-dy1,zt-zf),k,.02,True)
        box((s*(w-.05),(dy0+dy1)/2,zf+.04),(.105,dy1-dy0,.09),k,.012,True)
        box((s*(w-.045),(dy0+dy1)/2,zt+.0),(.1,dy1-dy0,.05),k,.012)
    box((0,yf+.075,(zf+zb)/2),(2*w-.06,.08,zb-zf),k,.015,True)
    # windscreen frame
    for z,y in((zb,yf),(zt,yf+rk)):box((0,y+.03,z),(2*w-.2,.06,.05),'rubber',.01)
    if split:beam((0,yf+.02,zb),(0,yf+rk+.02,zt),.04,.04,k,.006)
    n=rk/(zt-zb);ys=lambda z:yf+(z-zb)*n
    for s,_ in SIDES:
        p=V((s*w*.62,ys(zb+.02)-.03,zb+.02));q=V((s*w*.18,ys(zb+.12)-.03,zb+.12));rod(p+.05*Y,p-.02*Y,.022,'dark',8);rod(p,q,.01,'dark',6)
        beam((s*w*.02+s*.02,ys(zb+.06)-.022,zb+.06),(s*w*.56,ys(zb+.2)-.022,zb+.2),.02,.014,'rubber')
    # furniture
    zt2=zt-.02;box((0,(yf+rk+yb)/2+.04,zt2+.02),(2*w-.24,yb-yf-rk-.16,.05),'in',.015)
    box((0,yf+.27,zb-.12),(2*w-.24,.34,.26),'in',.05);box((0,yf+.2,zb-.0),(2*w-.22,.3,.05),'rubber',.02)
    ex=EX;box((ex,yf+.4,zb-.02),(.52,.16,.17),'rubber',.03);patch((ex,yf+.482,zb-.02),-X*.46,Z*.1,'dash')
    sy=yb-.36
    for x in((ex,-ex) if w>.85 else (ex*.0,)):
        ww=.54 if w>.85 else 1.1
        box((x,sy-.06,zf+.3),(ww*.8,.42,.36),'dark',.02);box((x,sy-.08,zf+.5),(ww,.5,.15),'cloth',.045)
        box((x,sy+.17,zf+.82),(ww-.02,.14,.6),'cloth',.05,R=rot(-.1,'X'));
        if w>.85:box((x,sy+.215,zf+1.18),(.3,.1,.17),'cloth',.04,R=rot(-.1,'X'))
    rod(HUB-AX*.42,HUB-AX*.02,.045,'dark',12)
    return ys

def doors(w,zf,zb,zt,dy0,dy1,k='cab',plain=False):
    for s,L in SIDES:
        Mesh('Door_'+L,(s*(w-.0),dy0+.01,(zf+zb)/2));c=(dy0+dy1)/2;l=dy1-dy0-.02;x=s*(w-.042)
        box((x,c,(zf+.09+zb)/2),(.1,l,zb-zf-.1),k,.02,True)
        box((x,c,zt-.05),(.085,l,.07),k,.014,True)
        for y in(dy0+.055,dy1-.055):box((x,y,(zb+zt)/2),(.085,.09,zt-zb-.03),k,.014,True)
        for y in(dy0+.115,dy1-.115):box((x,y,(zb+zt)/2),(.06,.035,zt-zb-.08),'rubber')
        for z in(zb+.01,zt-.1):box((x,c,z),(.066,l-.18,.035),'rubber')
        X1=w+.009
        box((s*(X1+.012),dy1-.17,zb-.1),(.028,.16,.05),'chrome' if not(A6 or Q) else 'dark',.012)
        for z in(zf+.22,zb-.14):rod((s*X1,dy0+.03,z-.05),(s*X1,dy0+.03,z+.05),.02,'dark',8)
        if not plain:
            for z in(zb-.03,zf+.17):box((s*X1,c,z),(.012,l-.06,.018),'dark' if A6 else 'steel',.004)
        box((s*(w-.115),c,(zf+zb)/2+.05),(.04,l-.12,zb-zf-.24),'in',.012);box((s*(w-.14),c,zb-.16),(.05,l*.55,.06),'rubber',.015)
        door_art(s,X1,c,l,zf,zb)
        M.finish()

def door_art(s,x,c,l,zf,zb):
    z=(zf+zb)/2+.03
    if K:side(s,x+.004,c,z,min(l-.14,.62),(zb-zf)*.5,'lace')
    if A6:side(s,x+.004,c,z,.44,.208,'num')
    if W12:side(s,x+.004,c+.1,z,.42,.318,'number')
    if EV:side(s,x+.004,c,z,.32,.333,'bolt')
    if Q:side(s,x+.004,c,z,.5,.31,'number')

def glass(yf,rk,w,zb,zt,dy0,dy1,split=False):
    Mesh('Glass')
    for i in range(-5,5):
        a,b=[(j*(w-.13)/5) for j in(i,i+1)];u=(i+5)/10
        M.face([(a,yf+.02,zb),(b,yf+.02,zb),(b,yf+rk+.02,zt),(a,yf+rk+.02,zt)],'glass',[(u,0),(u+.1,0),(u+.1,1),(u,1)])
    for s,_ in SIDES:side(s,w-.045,(dy0+dy1)/2,(zb+zt)/2,dy1-dy0-.2,zt-zb-.08,'glass')
    M.finish()

def mirrors(style=0):
    mx,my,mz=S['mirror'];my=-my if my>0 else my
    x0=CW-.02
    y=-S['mirror'][2];z=S['mirror'][1]
    for s,L in SIDES:
        Mesh('Mirror_'+L,(s*x0,y+.1,z+.2))
        for t in(.27,-.27):rod((s*x0,y+.12,z+t),(s*mx,y,z+t*.96),.016,'dark' if not K else 'chrome',8)
        rod((s*mx,y,z-.29),(s*mx,y,z+.29),.016,'dark' if not K else 'chrome',8)
        c=s*mx
        loft([(z-.22,.08,y-.05,y+.04,.03,c),(z-.19,.115,y-.08,y+.045,.04,c),(z+.19,.115,y-.08,y+.045,.04,c),(z+.22,.08,y-.05,y+.04,.03,c)],'rubber' if not K else '0',4)
        box((c,y+.046,z),(.19,.014,.36),'chrome',.006)
        if K:
            for j in range(6):rod((c,y,z-.29),(c+.05*cos(j*tau/6),y+.05*sin(j*tau/6),z-.52),.012,['0','1'][j%2],4)
        M.finish()

def column(ang=.87,rad=.225,k='rubber'):
    empty('Cam_Driver',CAMP)
    r=rot(-ang,'X');Mesh('SteeringWheel',HUB,r);pt=lambda x,y,z=0:HUB+r@V((x,y,z))
    lathe(HUB,r@Z,[(.021*sin(i*tau/8),rad+.021*cos(i*tau/8)) for i in range(8)],32,k,True)
    for t in(.18,pi-.18,pi*1.5):beam(pt(0,0),pt(rad*cos(t),rad*sin(t)),.04,.022,'in' if not K else 'chrome',.006)
    rod(pt(0,0,-.02),pt(0,0,.03),.06,'0' if K or EV else 'rubber',14)
    M.finish()

def lamp(x,y,z,r,ring='chrome',depth=.1):
    lathe((x,y+depth,z),-Y,[(0,r*.7),(depth*.4,r*1.08),(depth*.9,r*1.14),(depth,r*1.1),(depth-.004,r)],20,ring);lens(x,y+.002,z,r)
def grid_front(x,y,z,w,h,k):front(x,y,z,w,h,k,-1,True)
def arch(s,yw,x0,x1,k,r=None,t0=0,t1=pi,th=.035,n=12):
    """A curved wing over a wheel, from x0 (inner) to x1 (outer)."""
    r=r or R+.03;f=lambda x,q,u:(s*x,yw+q*cos(u),R+.18+q*sin(u))
    prof=[(x0,r),(x1,r),(x1+.012,r+th*.5),(x1,r+th),(x0,r+th)]
    for i in range(n):
        a,b=[t0+(t1-t0)*j/n for j in(i,i+1)]
        for (x,q),(xx,qq) in zip(prof,prof[1:]):
            M.face([f(x,q,a),f(xx,qq,a),f(xx,qq,b),f(x,q,b)][::s],k,[(i/n,0),(i/n,1),((i+1)/n,1),((i+1)/n,0)][::s],smooth=True)
    for t,d in((t0,1),(t1,-1)):
        pts=[f(x,q,t) for x,q in prof];M.face(pts[::-s*d] if d*s>0 else pts,k,[(0,0),(1,0),(1,.5),(1,1),(0,1)][::-1] if d*s>0 else [(0,0),(1,0),(1,.5),(1,1),(0,1)])
exec(compile((here/'bodies.py').read_text(encoding='utf-8'),str(here/'bodies.py'),'exec'),globals())
running_gear();b,g,r=body();chassis();front_end()
bpy.context.view_layer.update()
print('Total',sum(len(o.data.loop_triangles) for o in parts),flush=True)
export();bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=str(root/'truck.blend'))
if what!='model':
    mode=what;args[:]=[what,'4' if what=='draft' else '10']+(argv[2:] or ['front34','rear34'])
    tip='tipped' in args
    if tip:args.remove('tipped')
    if len(args)>2:render(b,g,r)
