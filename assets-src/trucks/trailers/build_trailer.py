"""blender -b -t 4 --factory-startup --python-exit-code 1 -P build_trailer.py -- hauler|euro|longnose
Builds the side-tipping trailer that goes with a truck. It borrows that truck's own mesh, tyre and paint helpers and its
texture sheet, so the two always match. The GLB carries no pictures: the game dresses it in the truck's materials.
"""
import sys
from pathlib import Path
here=Path(__file__).resolve().parent
which=sys.argv[sys.argv.index('--')+1]
source=here.parent/which/'build_truck.py'
import re
code=source.read_text(encoding='utf-8-sig')
code=code[:re.search(r'^(setup|create|b,g,r=create)\(\)',code,re.M).start()]                 # the helpers only, not the truck itself
sys.argv=sys.argv[:sys.argv.index('--')]+['--','render'] # and leave its texture as it is
__file__=str(source)
exec(compile(code,str(source),'exec'),globals())
S=json.load(open(here.parent/'specs.json'))['trailers'][which]
H=which=='hauler';E=which=='euro';L=which=='longnose'
setup();truck.name='Trailer'

B=S['bed'];a0,a1=-B['z1'],-B['z0'];z0,z1=B['y0'],B['y1'];mid=(a0+a1)/2;span=a1-a0
pivot=S['hinge'][1];neck=S['neck'];deep=S['swing']+.06;tail=-S['back'];leg=deep+(.09 if E else .24);axles=[-w['z'] for w in S['wheels'] if w['x']>0]
trim='rubber' if E else 'hub' if L else 'body'
def ends(n,a=a0,b=a1):return [a+(b-a)*i/n for i in range(n+1)]

def running_gear():
    for s,T in((1,'L'),(-1,'R')):
        first=None
        for i,y in enumerate(axles):
            p=V((s*.92,y,.52));name=f'Wheel_T{i+1}{T}'
            if first:
                ob=first.copy();ob.name=name;ob.location=p;scene.collection.objects.link(ob);parts.append(ob);continue
            Mesh(name,p);a=s*X;c=p-.165*a
            tire(p+.165*a,s,True)
            lathe(c,a,[(-.135,.28),(-.135,.43),(-.084,.499),(.084,.499),(.135,.43),(.135,.28)],28,'rubber',True)
            for j in range(20):
                R=rot(tau*j/20+asin(.046/.52),'X')
                box(c+R@(Z*(sqrt(.52**2-.046**2)-.014)),(.191,.092,.028),'rubber',R=R)
            rod(c-.135*a,c+.135*a,.29,'dark',16)
            first=M.finish()

def body():
    Mesh('TrailerBody',(0,0,pivot))
    box((0,mid,z0-.04),(2.37,span+.14,.08),'body' if not E else 'steel',.008,True,finish={(2,1):'floor'})
    for y in ends(round(span/.62),a0+.12,a1-.12):box((0,y,z0-.105),(2.2,.07,.05),'dark')
    # headboard stands a little taller to guard the cab
    box((0,a0-.035,(z0-.08+z1+.2)/2),(2.38,.07,z1+.28-z0),'body',.006,True,finish={(1,1):'floor'})
    box((0,a0-.045,z1+.225),(2.44,.10,.06),trim,.01,True)
    box((0,a1+.035,(z0-.08+z1+.03)/2),(2.38,.07,z1+.11-z0),'body',.006,True,finish={(1,-1):'floor'})
    box((0,a1+.045,z1+.055),(2.44,.10,.06),trim,.01,True)
    rib='steel' if E else 'chrome' if L else 'body'
    for x in (-1.14,-.38,.38,1.14):
        box((x,a0-.088,(z0+z1)/2+.05),(.09,.036,z1-z0+.16),rib,.008,True)
        if abs(x)>1 or not H:box((x,a1+.09,(z0+z1)/2-.02),(.09,.04,z1-z0),rib,.008,True)
    for s in(1,-1):
        box((s*1.19,mid,z1+.045),(.11,span+.12,.05),trim,.009,True)               # fixed top rail
        box((s*1.19,mid,z0-.065),(.115,span+.14,.11),'hub' if not H else 'body',.01,True) # sill, sits in the cradles
        for y in ends(round(span/1.1),a0+.25,a1-.25):
            if H:side(s,1.2505,y,z0-.065,.42,.055,'1' if round(y*10)%2 else 'tape')
            else:box((s*1.249,y,z0-.065),(.016,.10,.045),'blink')
        if E:side(s,1.2502,mid,z0-.03,span,.022,'2',True)
        if L:
            for i in range(int(span/.45)):
                y=a0+.3+i*.45
                box((s*1.249,y,z0-.03),(.010,.26,.03),'reverse' if i%2 else 'brake')
    w=2.05
    if H:
        front(0,a1+.0715,(z0+z1)/2-.02,w,.70,'tail',1,True)
        for z in(z0+.03,z1-.06):front(0,a1+.0716,z,w,.07,'tape',1)
        front(0,a0-.0715,z1+.10,2.0,.17,'sign',-1,True)
    if E:
        box((0,a1+.082,2.02),(1.94,.024,.22),'steel',.006,True);front(0,a1+.095,2.02,1.91,.193,'chev',1,True)
        for z in(z0+.06,z1-.05):front(0,a1+.0716,z,2.1,.028,'1',1,True)
    if L:
        decal((0,a1+.074,2.03),-1.0*X,.56*Z,'door') if False else None
        for j in range(8):front((j-3.5)*.26,a1+.0717,z0+.05,.25,.05,'brake' if j%2 else 'reverse',1)
    return M.finish()

def flank(parent,s,T):
    """One long side. It hangs from its top edge and swings out when the box tips its way."""
    Mesh('Side_'+T,(s*1.19,mid,z1))
    zm=(z0+z1)/2;h=z1-z0
    box((s*1.16,mid,zm),(.06,span,h),'body',.004,True,finish={(0,-s):'floor'})
    side(-s,-1.13,mid,zm,span,h,'floor',True)
    if H:
        n=9;div=ends(n);art=['bird',None,'herd','HILL','STONE','CARRIER','herd',None,'bird'][::s]
        for i,(p,q) in enumerate(zip(div,div[1:])):
            y=(p+q)/2;d=q-p-.085
            if art[i]:side(s,1.1905,y,zm+.01,d,h-.17,art[i],True)
            else:
                for z in(zm-.2,zm+.22):side(s,1.1905,y,z,d*.8,.075,'lace')
        for i,y in enumerate(div):
            y=min(max(y,a0+.045),a1-.045)
            box((s*1.214,y,zm),(.05,.085,h),'body',.011,True,finish={(0,-s):None})
            for z in(z0+.12,z1-.12):rod((s*1.238,y,z),(s*1.247,y,z),.018,'hub',6)
        for z,k in((z1-.03,'tape'),(z0+.03,'lace')):
            for p,q in zip(div,div[1:]):side(s,1.1915,(p+q)/2,z,q-p-.085,.05,k)
    if E:
        n=round(span/.625)
        for i in range(1,n):side(s,1.1907,a0+span*i/n,zm+.02,.008,h-.06,'steel',True)
        side(s,1.1909,mid,z0+.29,span-.05,.034,'0',True)
        side(s,1.1908,a0+.95,z1-.17,1.35,.20,'name',True)
        for y in(a0+.03,a1-.03):box((s*1.2,y,zm),(.05,.055,h),'steel',.008,True,finish={(0,-s):None})
        for i in range(2*n):
            y=a0+span*(i+.5)/(2*n)
            box((s*1.198,y,z0+.13),(.016,.042,.22),'rubber',finish={(0,-s):None})
            box((s*1.212,y,z0+.085),(.03,.066,.085),'steel',.005,finish={(0,-s):None})
            box((s*1.229,y,z0+.095),(.014,.042,.036),'hub')
    if L:
        n=round(span/.78);div=ends(n)
        for i,y in enumerate(div):
            y=min(max(y,a0+.04),a1-.04)
            box((s*1.212,y,zm),(.046,.07,h),'chrome',.012,True,finish={(0,-s):None})
        for z in(z0+.045,z1-.05):box((s*1.206,mid,z),(.032,span,.07),'hub',.008,True,finish={(0,-s):None})
        bays=list(zip(div,div[1:]));pick=1
        for i,(p,q) in enumerate(bays):
            y=(p+q)/2
            if i==pick:decal((s*1.1925,y,zm),s*.66*Y,.42*Z,'door')
            else:decal((s*1.1925,y,z0+.16),s*(q-p-.09)*Y,.085*Z,'waist')
    # latches along the bottom edge
    for y in ends(4,a0+.4,a1-.4):
        box((s*1.222,y,z0+.03),(.05,.075,.13),'steel' if not L else 'chrome',.007)
    return M.finish(parent)

def frame():
    Mesh('TrailerFrame')
    end=a1-.02
    # kingpin and its rubbing plate
    rod((0,0,1.225),(0,0,neck),.045,'steel',12);rod((0,0,1.225),(0,0,1.243),.062,'steel',12)
    box((0,.12,neck+.012),(1.1,1.7,.024),'steel',.004)
    for s in(1,-1):
        box((s*.42,(a0+.12+deep+.2)/2,neck+.055),(.13,deep+.2-a0-.12,.07),'dark',.006)
        box((s*.42,(deep+end)/2,1.17),(.14,end-deep,.43),'dark',.01)
        beam((s*.42,deep-.0,1.33),(s*.42,deep+.42,1.02),.12,.10,'steel')
        # cradles the box rocks on
        for y in ends(5,a0+.3,a1-.3):
            box((s*.85,y,neck+.045),(.78,.10,.05),'dark',.006)
            box((s*1.185,y,neck+.055),(.12,.17,.07),'steel',.01)
    for y in ends(3,a0+.2,deep-.2):box((0,y,neck+.05),(.8,.1,.05),'dark')
    for y in ends(4,deep+.08,end-.1):box((0,y,1.12),(.8,.09,.17),'dark')
    # axles, springs or air bags, brake chambers
    for y in axles:
        rod((-.64,y,.52),(.64,y,.52),.078,'dark',12)
        for s in(1,-1):
            if E:
                beam((s*.42,y-.42,.93),(s*.42,y+.05,.62),.09,.09,'dark')
                rod((s*.42,y+.26,.62),(s*.42,y+.26,.95),.105,'rubber',14)
                box((s*.42,y+.14,.60),(.11,.44,.05),'steel')
            else:
                for j in range(3):box((s*.42,y,.64+j*.036),(.10,.72+j*.12,.031),'dark' if j!=1 else 'steel')
                for t in(-1,1):beam((s*.42,y+t*.42,.71),(s*.42,y+t*.47,.98),.07,.07,'dark')
            rod((s*.2,y+.1,.55),(s*.2,y+.29,.55),.08,'steel',12)
    # mudguards sit above the full bump of the wheels
    for y in axles:
        for s in(1,-1):
            lo,hi=(2,10) if L else (0,12)
            for i in range(lo,hi):
                t=(i+.5)*pi/12;q=V((s*.922,y+.552*cos(t),.70+.552*sin(t)))
                box(q,(.64,.147,.014),'rubber' if E else 'chrome' if L else 'dark',R=rot(t-pi/2,'X'))
            box((s*.70,y,1.262),(.46,.08,.012),'dark')
            beam((s*.48,y,1.18),(s*.62,y,1.255),.06,.03,'dark')
    y=axles[-1]+.575
    for s in(1,-1):
        flap='mud' if H else 'rubber'
        box((s*.92,min(y,tail-.12),.50),(.60,.022,.60),flap,.006)
        if L:box((s*.92,min(y,tail-.12)+.014,.235),(.58,.010,.055),'chrome',.003)
        if H:front(s*.92,min(y,tail-.12)+.0125,.36,.5,.075,'tape',1)
        # landing legs, wound up
        ly=leg
        box((s*.60,ly,.95),(.11,.11,.72),'steel',.01);box((s*.60,ly,.60),(.075,.075,.16),'dark')
        box((s*.60,ly,.515),(.22,.17,.022),'steel',.004)
    rod((-.6,leg,1.02),(.6,leg,1.02),.025,'steel',8)
    rod((.66,leg,1.0),(.80,leg,1.0),.018,'hub',8);rod((.80,leg,1.0),(.80,leg,.78),.018,'hub',8)
    room=axles[0]-.60-(deep+.42)
    if room>.35:
        c=deep+.42+room/2
        for s in(1,-1):
            if H and s<0:
                for d in(-.22,.22):rod((s*.72,c+d-.018,.80),(s*.72,c+d+.018,.80),.232,'steel',18,cap=False)
                rod((s*.72,c-room*.46,.80),(s*.72,c+room*.46,.80),.225,'dark',18)
            else:
                box((s*.90,c,.83),(.60,room*.92,.56),'steel' if not H else 'dark',.03,finish={(0,s):'tread'} if L else None)
                box((s*1.205,c,.90),(.014,.16,.05),'hub',.004)
            box((s*.62,c,1.12),(.40,.08,.07),'dark')
    # rear: under-run bar, plate, lamps
    bar=tail-.07
    for s in(1,-1):
        box((s*.42,bar-.06,.86),(.10,.10,.60),'dark',.008)
        box((s*.42,end-.0,1.17),(.17,.03,.46),'steel',.006)
    box((0,bar,.60),(2.40,.13,.20),'dark' if not L else 'chrome',.02)
    face=bar+.0655
    front(0,face,.60,.56 if not L else .40,.12 if not L else .155,'plate',1)
    for s,T in SIDE:
        if H:
            front(s*.55,face,.60,.42,.13,'stop',1)
            for x,k in((.86,'reverse'),(.98,'brake'),(1.10,'blink')):box((s*x,bar+.075,.60),(.10,.03,.11),k,.008)
        elif E:
            box((s*.90,bar+.07,.60),(.50,.03,.14),'rubber',.012)
            for x,w,k in((.74,.10,'reverse'),(.90,.18,'brake'),(1.07,.10,'blink')):box((s*x,bar+.088,.60),(w,.026,.10),k,.01)
            front(s*.50,face,.60,.20,.05,'1',1)
        else:
            for j,k in enumerate(('reverse','brake','brake','blink')):
                c=V((s*(.42+j*.2),bar+.06,.60));rod(c,c+.03*Y,.085,'steel',14);rod(c+.028*Y,c+.05*Y,.07,k,14,.06)
        empty('Lamp_R'+T,(s*.9,bar+.1,.6))
    # side marker lamps under the cradles
    for s in(1,-1):
        for y in ends(4,deep+.5,end-.3):box((s*1.236,y,neck+.045),(.02,.08,.035),'blink')
    return M.finish()

def ram(name,y):
    foot=V((0,y,.74));Mesh(name,foot)
    rod(foot,foot+.34*Z,.115,'body' if L else 'dark',16);rod(foot+.34*Z,foot+.54*Z,.092,'steel',16);rod(foot+.54*Z,foot+.70*Z,.068,'chrome',16)
    for z in(.02,.31,.51):rod(foot+z*Z,foot+(z+.035)*Z,.13 if z<.4 else .104,'steel',16)
    rod(foot-.30*X,foot+.30*X,.05,'dark',10)
    return M.finish()

def fifth_wheel():
    top=neck-.012;rail=S['rail']
    Mesh('FifthWheel',(0,0,S['coupling']))
    arc=[V((.46*cos(t),-.02+.46*sin(t),0)) for t in [pi*i/14 for i in range(15)]]
    ring=[V((p.x,-p.y,0)) for p in arc]                                    # front half, from +x round to -x
    out=ring+[V((-.40,.44,0)),V((-.16,.52,0)),V((-.055,.06,0)),V((0,.035,0)),V((.055,.06,0)),V((.16,.52,0)),V((.40,.44,0))]
    def at(p,z):
        drop=.05*max(0,(p.y-.18)/.34)                                      # tail ramps slope down
        return V((p.x,p.y,z-drop))
    n=len(out);flat=lambda p:((p.x+.6)/1.2,(p.y+.6)/1.2)
    # two halves, so every face stays simple
    c=out.index(out[18]);halfR=[out[i] for i in range(7,19)]+[V((0,-.30,0))];halfL=[V((0,-.30,0)),out[18]]+out[19:]+out[:8]
    def cap(poly,z,flip):
        seen=[];[seen.append(p) for p in poly if not seen or (p-seen[-1]).length>1e-5]
        if (seen[0]-seen[-1]).length<1e-5:seen.pop()
        pts=[at(p,z) for p in seen];area=sum(p.x*q.y-q.x*p.y for p,q in zip(seen,seen[1:]+seen[:1]))
        if (area>0)==flip:pts.reverse();seen.reverse()
        M.face(pts,'steel',[flat(p) for p in seen])
    left=[p for p in out if p.x>=-1e-6];right=[p for p in out if p.x<=1e-6]
    for half in(left,right):
        # order round the half: front centre, outer rim, tail, slot, centre
        sgn=1 if half is left else -1
        rim=sorted([p for p in half if p in ring],key=lambda p:abs(p.x))
        rest=[V((sgn*.40,.44,0)),V((sgn*.16,.52,0)),V((sgn*.055,.06,0)),V((0,.035,0))]
        poly=rim+rest
        cap(poly,top,False);cap(poly,top-.05,True)
        for p,q in zip(poly,poly[1:]):
            f=[at(p,top-.05),at(q,top-.05),at(q,top),at(p,top)]
            if sgn<0:f.reverse()
            M.face(f,'dark',smooth=False)
    for s in(1,-1):
        box((s*.36,0,(rail+top-.05)/2),(.10,.26,top-.05-rail),'dark',.01)
        rod((s*.29,0,rail+.11),(s*.45,0,rail+.11),.045,'steel',12)
    box((0,0,rail+.012),(1.16,.72,.03),'steel' if not H else 'dark',.005)
    box((0,-.86,rail+.014),(1.1,.72,.026),'tread' if L else 'steel',.004)     # step plate behind the cab
    for s in(1,-1):
        for y in(-.28,.28):rod((s*.52,y,rail+.027),(s*.52,y,rail+.045),.02,'hub',6)
    return M.finish()

SIDE=((1,'L'),(-1,'R'))
running_gear();b=body()
for s,T in SIDE:flank(b,s,T)
frame()
gaps=[(p+q)/2 for p,q in zip(axles,axles[1:])]
ram('Ram_A',max(deep+.45,axles[0]-.75));ram('Ram_B',gaps[-1]);fifth_wheel()
bpy.context.view_layer.update()
print('Total',sum(len(o.data.loop_triangles) for o in parts),flush=True)
out=here/(which+'.glb')
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(here/(which+'.blend')))
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_image_format='NONE',export_apply=False,export_yup=True)
print(out,out.stat().st_size,flush=True)
