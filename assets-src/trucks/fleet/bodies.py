# The six different fronts. Run by build.py, which has the helpers. Truck faces -Y, +X is its left, metres.
def seat(ex,hy,hz,ey,ez,w,ang=.87):
    global EX,HUB,AX,CAMP,CW
    EX=ex;HUB=V((ex,hy,hz));AX=rot(-ang,'X')@Z;CAMP=V((ex,ey,ez));CW=w
def lamps_empty(x,y,z):
    for s,L in SIDES:empty('Lamp_H'+L,(s*x,y,z))
def bumper_bar(y,z,h,k,d=.2,w=1.225,plate=0,pz=None):
    Mesh('Bumper',(0,y+d,z));box((0,y+d/2,z),(2*w,d,h),k,.035,True)
    front(0,y-.004,z if pz is None else pz,.56,.108,'plate')
def louvres(s,x,y,z,n,k='dark',p=.07,h=.11):
    for i in range(n):box((s*x,y+i*p,z),(.02,.028,h),k,.006,R=rot(-.2,'X'))
def ridge(rows,k,nx=8,cap=True):
    """Bonnet: rings from front to back, each (y, half width, bottom z, top z, corner radius)."""
    rings=[]
    for y,w,z0,z1,q in rows:
        half=[(w,z0),(w,(z0+z1-q)/2),(w,z1-q)]+[(w-q+q*cos(a),z1-q+q*sin(a)) for a in[i*pi/12 for i in range(1,7)]]+[((w-q)*.5,z1+.008)]
        rings.append([V((x,y,z)) for x,z in[(-x,z) for x,z in half]+[(0,z1+.012)]+half[::-1]])
    n=len(rings[0])-1
    for i,(a,b) in enumerate(zip(rings,rings[1:])):
        for j in range(n):M.face([a[j],a[j+1],b[j+1],b[j]],k,[(u/n,v/(len(rings)-1)) for u,v in[(j,i),(j+1,i),(j+1,i+1),(j,i+1)]],True)
    if cap:
        a=rings[0];m=len(a)-1
        for j in range(m//2):
            p=[a[j],a[m-j],a[m-j-1],a[j+1]]
            p=[q for i,q in enumerate(p) if all((q-o).length>1e-5 for o in p[:i])]
            if len(p)>2:M.face(p,k,[(.5+q.x/2,q.z/2) for q in p])

def front_end():{'trike':trike,'rocket':rocket,'army':army,'twelve':twelve,'electric':electric,'dumper':dumper}[which]()

def trike():
    yf,yb,w,zf,zb,zt,zr,rk,d0,d1=-2.62,-.72,.79,1.27,1.84,2.52,2.74,.16,-2.2,-1.0
    seat(-.3,-2.1,1.82,-1.35,2.32,w)
    bumper_bar(-3.3,.66,.1,'chrome',.07,.62,pz=.86)
    for s,_ in SIDES:
        rod((s*.45,-3.24,.66),(s*.45,-3.0,.82),.03,'dark',8);rod((s*.6,-3.27,.6),(s*.6,-3.27,.86),.022,'chrome',8)
    box((0,-3.27,.86),(.6,.03,.14),'dark',.008);front(0,-3.288,.86,.56,.108,'plate')
    M.finish();Mesh('Cab')
    # one rounded shell over the single front wheel
    loft([(.74,.60,-3.10,-.76,.30),(.80,.655,-3.17,-.74,.33),(1.05,.70,-3.20,-.73,.35),(1.30,.725,-3.17,-.73,.36),(1.52,.74,-3.06,-.73,.36),(1.70,.75,-2.90,-.73,.34),(1.82,.755,-2.72,-.73,.28),(1.86,.75,-2.62,-.73,.22)],'cab',6,True,False,False)
    loft([(.725,.61,-3.115,-.75,.30),(.765,.66,-3.175,-.735,.33),(.79,.66,-3.18,-.735,.33)],'1',6,False,False,False)
    loft([(1.36,.738,-3.155,-.722,.36),(1.42,.744,-3.13,-.72,.36)],'3',6,False,False,False)
    cab_shell(yf,yb,w,zf,zb,zt,zr,rk,d0,d1,roof='body',split=False,rr=.16)
    box((0,-3.13,1.12),(.44,.12,.30),'dark',.03);[box((0,-3.2,1.02+i*.05),(.38,.025,.018),'chrome',.005) for i in range(5)]
    for s,_ in SIDES:
        lathe((s*.50,-2.95,1.2),-Y,[(0,.1),(.12,.155),(.2,.165),(.23,.155)],22,'cab');lamp(s*.50,-3.195,1.2,.13,depth=.05)
        lathe((s*.50,-3.12,.95),-Y,[(0,.03),(.06,.05),(.085,.045)],12,'chrome',caps=True);rod((s*.5,-3.2,.95),(s*.5,-3.212,.95),.04,'blink',12)
        side(s,.752,-1.6,1.03,1.3,.05,'1',True)
        # step and a grab rail
        box((s*.72,-1.6,.79),(.2,.62,.035),'dark',.01);rod((s*.80,-.93,1.5),(s*.80,-.93,2.35),.014,'chrome',8)
    box((0,-2.5,2.79),(1.3,.05,.2),'dark',.012,True);front(0,-2.527,2.79,1.24,.18,'visor',grid=True)
    for x in(-.5,.5):lathe((x,-2.4,2.74),Z,[(0,.05),(.07,.045),(.09,.02)],12,'blink',caps=True)
    M.finish();doors(w,zf,zb,zt,d0,d1);mirrors();glass(yf,rk,w,zb,zt,d0,d1);column(rad=.2);lamps_empty(.5,-3.2,1.2)

def rocket():
    yf,yb,w,zf,zb,zt,zr,rk,d0,d1=-2.78,-1.17,1.19,1.27,1.94,2.6,2.76,.06,-2.55,-1.45
    seat(-.5,-2.32,1.9,-1.6,2.36,w)
    bumper_bar(-3.75,.62,.24,'chrome',.16,1.23)
    for i in range(17): # bells along the bumper
        x=(i-8)*.145
        if abs(x)<.3:continue
        rod((x,-3.71,.5),(x,-3.71,.36),.007,'chrome',4,cap=False);lathe((x,-3.71,.37),-Z,[(0,.012),(.02,.03),(.06,.036),(.078,.046)],8,'1')
    for s,_ in SIDES:
        for x in(.42,1.12):bolt((s*x,-3.75,.62),-Y,.03,.02,'1')
        front(s*.76,-3.754,.62,.56,.1,'lace')
    M.finish();Mesh('Cab')
    ridge([(-3.50,.40,.95,1.62,.2),(-3.46,.50,.9,1.74,.24),(-3.36,.555,.9,1.81,.26),(-3.1,.575,.98,1.86,.27),(-2.9,.60,1.26,1.90,.27),(-2.74,.62,1.26,1.93,.26)],'cab')
    box((0,-3.2,.98),(1.05,.5,.44),'cab',.05,True)
    # grille with a carved surround
    box((0,-3.53,1.27),(.74,.06,.62),'1',.03);box((0,-3.55,1.27),(.66,.05,.54),'dark',.02)
    for i in range(11):box(((i-5)*.058,-3.578,1.27),(.02,.022,.5),'chrome',.005)
    flower3((0,-3.60,1.27),.1)
    rod((0,-3.42,1.79),(0,-2.76,1.945),.013,'chrome',8)
    for s,_ in SIDES:
        arch(s,-2.55,.60,1.235,'cab',R+.035,-.05,pi*.93,.04,14)
        loft([(.86,.17,-3.42,-3.16,.09,s*.93),(1.0,.215,-3.5,-3.14,.12,s*.93),(1.24,.205,-3.47,-3.12,.12,s*.92),(1.36,.15,-3.38,-3.12,.1,s*.9)],'cab',5)
        lamp(s*.93,-3.545,1.12,.135,depth=.08);rod((s*.93,-3.46,.875),(s*.93,-3.50,.875),.055,'chrome',12);rod((s*.93,-3.5,.875),(s*.93,-3.515,.875),.045,'blink',12)
        louvres(s,.585,-3.18,1.5,6,'1')
        box((s*1.06,-1.69,1.0),(.3,.48,.04),'dark',.01);box((s*1.06,-1.69,.68),(.3,.48,.04),'dark',.01);beam((s*.42,-3.62,.62),(s*.42,-3.3,.86),.07,.05,'dark')
        for t in(-.24,.24):box((s*1.06,-1.69+t,.95),(.3,.03,.6),'cab',.008)
        side(s,1.212,-1.69,.84,.44,.25,'lace')
    cab_shell(yf,yb,w,zf,zb,zt,zr,rk,d0,d1,split=True,roof='wood',rr=.06)
    for z in(1.99,2.62):box((0,yf-.0,z),(2.42,.05,.06),'wood',.012,True)
    front(0,yf-.012,1.93,2.1,.07,'lace')
    crown()
    M.finish();doors(w,zf,zb,zt,d0,d1);mirrors();glass(yf,rk,w,zb,zt,d0,d1);column();lamps_empty(.93,-3.55,1.12)
def flower3(p,q):
    p=V(p)
    for i in range(8):
        c=p+V((q*.62*cos(i*pi/4),0,q*.62*sin(i*pi/4)));rod(c,c-.014*Y,q*.36,['0','2'][i%2],8)
    rod(p,p-.03*Y,q*.36,'1',10)
def crown():
    """The great carved prow over the cab."""
    n=20;w=1.24;zb0=2.73;yb0=-2.88
    def h(u):return 3.62+.42*cos(u*pi*.5)**.8+.10*cos(u*pi*4)
    def pt(u,t,d=0):
        z=zb0+(h(u)-zb0)*t;return V((w*u,yb0-.34*t**1.3+d+.10*u*u,z))
    m=4;H0=4.14
    for i in range(n):
        u0,u1=[(j/n)*2-1 for j in(i,i+1)]
        for j in range(m):
            t0,t1=j/m,(j+1)/m;p=[pt(u0,t0),pt(u1,t0),pt(u1,t1),pt(u0,t1)]
            uv=[((q.x/w+1)/2,(q.z-zb0)/(H0-zb0)) for q in p];M.face(p,'taj',uv,True)
            q=[pt(u1,t0,.06),pt(u0,t0,.06),pt(u0,t1,.06),pt(u1,t1,.06)];M.face(q,'wood',None,True)
        beam(pt(u0,1,.03),pt(u1,1,.03),.05,.11,['1','0'][i%2],.008)
    for i in range(1,n,2):
        u=i/n*2-1;p=pt(u,1,.03);lathe(p,Z,[(.03,.02),(.05,.045),(.09,.05),(.13,.02),(.2,.008)],8,['1','2','0'][i//2%3],caps=True)
    for s in(1,-1): # little pennants
        p=pt(s*.93,1,.03);rod(p,p+.42*Z,.009,'chrome',6)
        for (a,b,c),k in(((.4,.22,.31),'0'),((.21,.05,.13),'1')):
            for f in(1,-1):M.face([p+a*Z,p+b*Z,p+c*Z+.26*Y][::f],k,[(0,0),(1,0),(1,1)])
        beam(pt(s*.985,0,.03),pt(s*.985,1,.03),.06,.08,'wood',.01)
        # wings running back to the load bed
        a=[V((s*1.2,-2.72,2.74)),V((s*1.2,-1.0,2.74)),V((s*1.2,-1.0,3.02)),V((s*1.2,-1.8,3.12)),V((s*1.2,-2.92,3.55))]
        for x,f in((0,1),(-.05*s,-1)):
            p=[q+V((x,0,0)) for q in a];p=p if s*f>0 else p[::-1]
            M.face([p[0],p[1],p[2],p[3]] if s*f>0 else [p[1],p[2],p[3],p[4]],'wood');M.face([p[0],p[3],p[4]] if s*f>0 else [p[0],p[1],p[4]],'wood')
        for p,q in zip(a[2:],a[3:]):beam(p-V((s*.025,0,0)),q-V((s*.025,0,0)),.05,.07,'1',.008)
        for i,(y,z,r_) in enumerate([(-2.55,3.0,.17),(-2.08,2.95,.13),(-1.68,2.9,.1),(-1.3,2.87,.075)]):
            c=V((s*1.2,y,z))
            for k,(rr_,kk) in enumerate([(1,'1'),(.8,['0','4'][i%2]),(.55,'3'),(.3,'0')]):rod(c+s*X*.004*k,c+s*X*(.004*k+.008),r_*rr_,kk,14)
    beam(V((0,-2.75,2.8)),pt(0,.8,.1),.06,.06,'wood');[beam(V((x,-1.6,2.78)),pt(x/w,.72,.08),.04,.04,'dark') for x in(-.6,.6)]
    box((0,-2.95,2.665),(2.4,.2,.045),'wood',.012,True);[front(x,-3.055,2.665,.23,.05,k) for x,k in[(i*.24,['0','1','2','3'][i%4]) for i in range(-4,5)]]

def army():
    yf,yb,w,zf,zb,zt,zr,rk,d0,d1=-2.36,-.98,1.18,1.42,2.0,2.62,2.78,.03,-2.28,-1.25
    seat(-.5,-1.95,1.98,-1.4,2.42,w)
    bumper_bar(-3.95,.86,.26,'cab',.14,1.23,pz=.86)
    box((0,-3.86,1.05),(.5,.16,.14),'dark',.03);rod((-.2,-3.95,1.05),(.2,-3.95,1.05),.05,'steel',12) # winch
    for s,_ in SIDES:
        lathe((s*.62,-3.98,.86),X,[(.018*sin(i*tau/6),.07+.018*cos(i*tau/6)) for i in range(6)],12,'0',True)
        front(s*1.0,-3.954,.86,.36,.1,'chev')
        for x in(.72,1.18):rod((s*x,-3.9,.98),(s*x,-3.9,1.62),.024,'dark',8)
        rod((s*.72,-3.9,1.62),(s*1.18,-3.9,1.62),.024,'dark',8);rod((s*.72,-3.9,1.3),(s*1.18,-3.9,1.3),.016,'dark',8)
    M.finish();Mesh('Cab')
    ridge([(-3.72,.60,1.0,1.76,.05),(-3.70,.625,1.0,1.79,.07),(-3.2,.66,1.38,1.86,.08),(-2.75,.69,1.4,1.92,.08),(-2.33,.72,1.4,1.98,.08)],'cab')
    box((0,-3.3,1.15),(1.0,.75,.5),'dark',.03)
    box((0,-3.735,1.38),(1.0,.04,.64),'dark',.02)
    for i in range(9):box(((i-4)*.112,-3.765,1.38),(.05,.04,.62),'cab',.012)
    rod((0,-3.6,1.81),(0,-2.36,1.995),.012,'dark',8)
    for s,_ in SIDES:
        louvres(s,.665,-3.1,1.64,8,'cab',.08,.16)
        for y in(-3.35,-2.55):box((s*(.66 if y<-3 else .70),y,1.55 if y<-3 else 1.6),(.03,.05,.12),'dark',.006)
        # flat steel wings with a folded front
        box((s*.95,-2.56,1.40),(.56,1.28,.04),'cab',.008,True)
        for p,q in(((-3.2,1.40),(-3.62,1.18)),((-1.93,1.40),(-1.72,1.16))):beam((s*.95,p[0],p[1]),(s*.95,q[0],q[1]),.56,.04,'cab',.008)
        box((s*1.225,-2.56,1.405),(.03,1.28,.07),'cab',.008,True)
        lamp(s*.95,-3.70,1.32,.12,'dark');box((s*.95,-3.62,1.27),(.34,.1,.36),'cab',.03)
        rod((s*1.16,-3.66,1.2),(s*1.16,-3.69,1.2),.04,'blink',10)
        for z in(.72,1.05):box((s*1.05,-1.42,z),(.3,.46,.035),'dark',.008)
        for t in(-.22,.22):box((s*1.05,-1.42+t,1.05),(.28,.025,.72),'cab',.006)
        rod((s*1.2,-3.55,1.42),(s*1.2,-3.55,1.86),.008,'3',6);rod((s*1.2,-3.55,1.86),(s*1.2,-3.55,1.9),.02,'0',8)
    cab_shell(yf,yb,w,zf,zb,zt,zr,rk,d0,d1,split=True,roof='canvas',rr=.08)
    for y in(-2.0,-1.6,-1.2):box((0,y,2.785),(2.2,.05,.03),'canvas',.01,True)
    box((0,-2.4,2.0),(2.3,.05,.06),'cab',.01,True)
    # roof hatch ring and lamp bar
    lathe((.45,-1.55,2.78),Z,[(0,.32),(.05,.32),(.06,.29),(.02,.28)],20,'dark');rod((.45,-1.55,2.78),(.45,-1.55,2.81),.28,'canvas',20)
    for x in(-.75,-.45,.0):lamp(x-.1,-2.32,2.87,.07,'dark',.07)
    box((-.4,-2.26,2.80),(.9,.05,.04),'dark',.006)
    # jerry cans on the back wall of the cab
    M.finish();doors(w,zf,zb,zt,d0,d1);mirrors();glass(yf,rk,w,zb,zt,d0,d1);column();lamps_empty(.95,-3.72,1.32)

def cabover(yw,w,yf,yb,zf,k='cab'):
    """Lower body of a cab that sits over its front wheels: skirts ahead of and behind the arch."""
    for s,_ in SIDES:
        box((s*(w-.16),(yf+yw-R-.13)/2+.03,zf-.17),(.32,-(yf-(yw-R-.13))-.04,.36),k,.03,True)
        ye=min(yb,-2.2) if W12 else yb;st,sl=(yw+R+.32,.17) if not W12 else (-2.41,.11)
        box((s*(w-.16),(ye+yw+R+.13)/2,zf-.17),(.32,ye-(yw+R+.13),.36),k,.03,True)
        arch(s,yw,.62,w+.02,k,R+.03,.12,pi-.12,.035,12)
        for z in(.46,.76):box((s*1.05,st,z),(.32,sl*2,.04),'dark',.01);[box((s*1.05,st+t*sl*.3,z+.022),(.28,.018,.012),'steel') for t in(-2,0,2)]
        for t in(-sl,sl):box((s*1.05,st+t,.72),(.3,.03,.62),'dark',.008)

def twelve():
    yf,yb,w,zf,zb,zt,zr,rk,d0,d1=-4.10,-2.05,1.215,1.27,1.94,2.72,3.02,.1,-3.75,-2.5
    seat(-.5,-3.55,1.88,-2.75,2.42,w)
    bumper_bar(-4.25,.64,.36,'dark',.24,1.235,pz=.58)
    for s,_ in SIDES:
        box((s*.98,-4.235,.68),(.42,.06,.24),'cab',.03);front(s*.0,-4.0,.6,.01,.01,'dark')
        lamp(s*.88,-4.275,.69,.085,depth=.05);lamp(s*1.08,-4.275,.69,.07,depth=.05);box((s*1.2,-4.2,.8),(.06,.14,.07),'blink',.012)
        box((s*.62,-4.255,.64),(.09,.05,.42),'steel',.015)
        front(s*.45,-4.257,.72,.2,.07,'chev')
    M.finish();Mesh('Cab');cabover(-3.1,w,yf-.0,yb,zf)
    # tall front panel with a broad ribbed grille
    loft([(.84,1.17,-4.14,-3.80,.12),(.90,1.205,-4.17,-3.8,.14),(1.3,1.215,-4.18,-3.8,.15),(1.7,1.21,-4.165,-3.8,.15),(1.95,1.2,-4.13,-3.8,.13)],'cab',5,True)
    grid_front(0,-4.192,1.24,1.5,.56,'grill')
    for i in range(5):vane(1.02+.115*i,.76,.04,'chrome' if i%2 else 'steel',.0,-4.225)
    for x in(-.79,.79):box((x,-4.2,1.24),(.05,.05,.64),'chrome',.012)
    box((0,-4.2,1.565),(1.62,.05,.05),'chrome',.012);box((0,-4.185,1.74),(1.1,.03,.13),'dark',.01);front(0,-4.202,1.74,1.04,.118,'visor')
    cab_shell(yf,yb,w,zf,zb,zt,zr,rk,d0,d1,rr=.16)
    loft([(2.62,1.12,-4.30,-3.95,.06),(2.70,1.17,-4.33,-3.92,.08),(2.74,1.16,-4.28,-3.9,.07)],'dark',4,True) # sun visor
    box((0,-4.0,2.92),(1.5,.1,.17),'dark',.02,True);front(0,-4.052,2.92,1.4,.155,'visor',grid=True)
    for x in(-1.05,-.86,.86,1.05):lamp(x,-4.03,2.90,.065,depth=.08)
    for s,_ in SIDES:
        side(s,w+.004,-2.27,1.62,.3,.05,'1');side(s,w+.004,-2.27,1.53,.3,.03,'3')
        for z in(.55,.85):box((s*1.12,-4.02,z),(.2,.12,.03),'dark',.006)
        rod((s*1.0,-3.6,3.0),(s*1.0,-3.6,3.12),.05,'dark',10);lathe((s*1.0,-3.6,3.1),Z,[(0,.06),(.09,.055),(.11,.03)],12,'blink',caps=True)
        rod((s*.3,-3.2,3.09),(s*.3,-3.95,3.09),.05,'chrome',12,.09) # air horns
        for y in(-3.25,-3.8):box((s*.3,y,3.04),(.04,.04,.06),'dark')
        rod((s*1.235,-2.36,1.5),(s*1.235,-2.36,2.5),.015,'chrome',8)
    M.finish();doors(w,zf,zb,zt,d0,d1);mirrors();glass(yf,rk,w,zb,zt,d0,d1);column();lamps_empty(.9,-4.28,.69)

def electric():
    yf,yb,w,zf,zb,zt,zr,rk,d0,d1=-3.80,-1.76,1.215,1.27,1.84,2.72,3.0,.24,-3.42,-2.2
    seat(.5,-3.2,1.8,-2.45,2.42,w)
    Mesh('Bumper',(0,-3.7,.62))
    loft([(.34,1.08,-3.80,-3.25,.2),(.40,1.18,-3.88,-3.22,.25),(.60,1.222,-3.93,-3.2,.27),(.86,1.222,-3.93,-3.2,.27),(.90,1.21,-3.90,-3.2,.26)],'3',7,True)
    front(0,-3.934,.52,.56,.108,'plate');front(0,-3.934,.75,1.5,.16,'mesh',grid=True)
    M.finish();Mesh('Cab');cabover(-2.6,w,-3.85,yb,zf)
    # smooth closed nose: nothing to cool, so no grille
    loft([(.90,1.21,-3.92,-3.2,.27),(1.05,1.222,-3.935,-3.25,.28),(1.4,1.222,-3.93,-3.3,.28),(1.66,1.215,-3.90,-3.3,.27),(1.85,1.205,-3.84,-3.3,.24)],'cab',7,True)
    for i in range(-10,10): # lamp bar from side to side
        a,b=[j*.112 for j in(i,i+1)];f=lambda x:-3.95+max(0,abs(x)-.93)**2*2.2
        k='head' if abs(i+.5)>7 else 'reverse'
        beam((a,f(a),1.02),(b,f(b),1.02),.05,.035,k if k=='reverse' else 'reverse')
    for s,_ in SIDES:
        for j in range(3):
            x=.78+j*.13;y=-3.95+max(0,x-.93)**2*2.2
            box((s*x,y+.02,1.14),(.115,.05,.075),'3',.012);rod((s*x,y-.0,1.14),(s*x,y-.008,1.14),.034,'chrome',12);lens(s*x,y-.010,1.14,.028)
        box((s*1.2,-3.62,1.02),(.05,.16,.04),'blink',.01)
    rod((0,-3.93,1.45),(0,-3.955,1.45),.2,'3',28);front(0,-3.957,1.45,.3,.312,'bolt')
    cab_shell(yf,yb,w,zf,zb,zt,zr,rk,d0,d1,rr=.24)
    loft([(2.98,1.02,-3.35,-1.80,.24),(3.10,1.06,-3.05,-1.78,.26),(3.24,1.0,-2.65,-1.78,.26),(3.30,.88,-2.35,-1.82,.24)],'cab',6,True,False)
    box((0,-3.60,2.80),(1.9,.05,.11),'3',.014,True);front(0,-3.627,2.80,.34,.1,'visor')
    for s,_ in SIDES:
        side(s,w+.004,-2.8,1.40,1.8,.018,'0',True)
        side(s,w+.004,-1.98,2.2,.34,.8,'3',True)
        beam((s*(w-.0),-3.3,2.99),(s*(w-.02),-1.95,2.99),.02,.02,'0')
    front(0,-3.94,1.2,1.3,.02,'0')
    M.finish();doors(w,zf,zb,zt,d0,d1,plain=True);mirrors();glass(yf,rk,w,zb,zt,d0,d1);column();lamps_empty(.9,-3.96,1.1)

def dumper():
    yf,yb,w,zf,zb,zt,zr,rk,d0,d1=-2.78,-1.2,.93,1.56,2.16,2.84,2.98,.05,-2.55,-1.52
    seat(.45,-2.3,2.12,-1.6,2.6,w)
    bumper_bar(-3.6,.66,.34,'dark',.22,1.235,pz=.66)
    for s,_ in SIDES:
        front(s*.84,-3.604,.66,.7,.26,'stripe');box((s*.42,-3.61,.66),(.08,.05,.36),'steel',.015)
        lathe((s*.42,-3.63,.56),X,[(.02*sin(i*tau/6),.05+.016*cos(i*tau/6)) for i in range(6)],12,'0',True)
    M.finish();Mesh('Cab')
    # a wall of radiator
    box((0,-3.22,1.18),(2.40,.50,.70),'cab',.04,True)
    box((0,-3.485,1.22),(1.3,.05,.62),'dark',.02);grid_front(0,-3.513,1.22,1.22,.55,'grill')
    for x in(-.62,-.31,0,.31,.62):box((x,-3.525,1.22),(.05,.05,.6),'steel',.01)
    box((0,-2.9,1.2),(.84,.9,.66),'dark',.03)
    box((0,-3.13,1.60),(1.2,.66,.12),'cab',.03,True)
    for s,_ in SIDES:
        for z in(1.34,1.06):lamp(s*.93,-3.52,z,.095,'dark',.06)
        box((s*.93,-3.47,1.2),(.34,.04,.62),'dark',.015);box((s*1.17,-3.4,1.36),(.05,.12,.08),'blink',.012)
        # ladders up to the deck
        for x in(.98,1.2):beam((s*x,-3.50,.80),(s*x,-3.50,.96),.03,.03,'1')
        box((s*1.09,-1.42,1.0),(.24,.03,.02),'1')
        for x in(-1.28,-1.02):pass
        for i in range(4):rod((s*1.2,-1.50,.62+i*.24),(s*1.2,-1.18,.62+i*.24),.018,'1',8)
        for y in(-1.50,-1.18):rod((s*1.2,y,.55),(s*1.2,y,1.54),.02,'1',8)
        arch(s,-2.3,.56,1.225,'cab',R+.03,.0,pi*.98,.03,14)
    cab_shell(yf,yb,w,zf,zb,zt,zr,rk,d0,d1,rr=.08)
    box((0,-2.81,2.16),(1.8,.05,.08),'cab',.012,True)
    front(0,-2.802,1.9,.55,.34,'number')
    for x in(-.55,.55):lamp(x,-2.86,2.93,.07,'dark',.08)
    for s,_ in SIDES:lathe((s*.93,-3.35,1.56),Z,[(0,.05),(.02,.05),(.05,.045),(.12,.04),(.14,.01)],12,'blink',caps=True)
    M.finish();doors(w,zf,zb,zt,d0,d1);mirrors();glass(yf,rk,w,zb,zt,d0,d1);column();lamps_empty(.93,-3.53,1.34)
