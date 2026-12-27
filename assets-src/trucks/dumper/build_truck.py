"""The Quarry Dumper.  blender -b -t 4 --factory-startup --python-exit-code 1 -P build_truck.py [-- draft [samples] | model | render [samples] | all [samples] [shot ...]]"""
from pathlib import Path
root=Path(__file__).resolve().parent
exec(compile((root.parent/'kit.py').read_text(encoding='utf8'),'kit.py','exec'))
A,B=-.90,3.50                          # front and back of the bed, inside
Z0,Z1=1.62,3.05                        # its floor and top edge
FY,RY,R=-2.30,1.75,.64                 # axles and tyre radius
eye=V((.45,-1.60,2.60));game=V((.5,-2.85,2.6));look=(.2,-3.1,2.08);ram=(-.48,.651,1.45)
DECK=1.59

def wheels():
    for s,L in SIDES:
        p=V((s*1.0,FY,R));Mesh('Wheel_F'+L,p);tire(p,s,False,R,.165,.042,19,(-.5,.5),'cab');M.finish()
        p=V((s*.92,RY,R));Mesh('Wheel_R1'+L,p);pair(p,s,R,.165,.135,.042,19,(-.5,.5),'cab');M.finish()

def body():
    Mesh('TipperBody',(0,3.10,1.42));m=(A+B)/2;n=B-A;zm=(Z0+Z1)/2;h=Z1-Z0
    box((0,m,Z0-.055),(2.38,n+.14,.11),'body',.005,True,finish={(2,1):'floor'})
    box((0,A-.045,zm),(2.31,.09,h),'body',.004,True,finish={(1,1):'floor'})
    for x in (-.95,-.48,0,.48,.95):box((x,A-.085,zm-.04),(.10,.05,h-.16),'body',.012)
    box((0,A-.056,Z1-.02),(2.46,.108,.09),'steel',.014)
    for y in (-.75,-.1,.55,1.2,1.85,2.5,2.95):box((0,y,Z0-.165),(1.17,.13,.125),'dark',.008)
    for s,L in SIDES:
        box((s*.445,m,Z0-.17),(.16,n-.1,.125),'dark',.009)
        rod((s*.30,3.10,1.42),(s*.60,3.10,1.42),.095,'steel',14);rod((s*.585,3.10,1.42),(s*.615,3.10,1.42),.06,'hub',8)
        box((s*1.159,m,zm),(.058,n+.09,h),'body',g=True,finish={(0,-s):'floor'},omit=((0,s),))
        skin([[(s*x,y,z) for y in seq(A-.09,B+.05,18)] for z,x in ((Z0-.05,1.19),(Z0+.33,1.19),(Z0+.72,1.19),(Z0+1.1,1.19),(Z1-.03,1.19))],'body',s)
        box((s*1.196,m,Z1-.03),(.126,n+.12,.115),'body',.016,True);box((s*1.196,m,Z1+.036),(.128,n+.13,.035),'steel',.006)
        box((s*1.196,m,Z0-.03),(.126,n+.12,.15),'body',.015,True)
        # V-shaped ribs folded from thick plate, cut short above and below the sign
        for j in range(10):
            y=A+.05+j*(n-.1)/9;Q=rot(pi/4,'Z');short=0<j<9
            for a,b in (((Z0+.045,Z0+.27),(Z1-.255,Z1-.088)) if short else ((Z0+.045,Z1-.088),)):
                box((s*1.1965,y,(a+b)/2),(.089,.089,b-a),'body',.008,R=Q)
        # rubbing strakes where trucks scrape past the rock face
        box((s*1.222,m,Z0+.285),(.066,n-.42,.05),'steel',.012);box((s*1.222,m,Z1-.27),(.066,n-.42,.05),'steel',.012)
        box((s*1.216,m,zm+.005),(.044,3.72,.80),'dark',.012,True);side(s,1.2395,m,zm+.005,3.68,.765,'sign',True)
        for y in (m-1.8,m,m+1.8):
            for z in (zm-.355,zm+.365):rod((s*1.236,y,z),(s*1.25,y,z),.022,'hub',6)
        # welded corner posts with stepped gussets
        for y,t in ((A-.02,1),(B-.03,-1)):
            box((s*1.205,y,zm),(.104,.15,h-.03),'body',.018,True)
            for z,q in ((Z0+.10,1),(Z1-.13,-1)):
                M.face([(s*1.252,y+t*.07,z),(s*1.252,y+t*.33,z),(s*1.252,y+t*.07,z+q*.27)][::(1 if s*t*q>0 else -1)],'body')
                M.face([(s*1.252,y+t*.33,z),(s*1.188,y+t*.33,z),(s*1.188,y+t*.07,z+q*.27),(s*1.252,y+t*.07,z+q*.27)][::(1 if s*t*q>0 else -1)],'body')
        side(s,1.2575,B-.03,zm,.10,.92,'chev')
        for j in range(5):box((s*1.262,A+.4+j*(n-.8)/4,Z0-.03),(.014,.13,.05),'blink')
    bed=M.finish()
    Mesh('Tailgate',(0,3.58,3.02))
    box((0,B+.029,zm),(2.258,.058,h),'body',.004,True,finish={(1,-1):'floor'})
    for z,q in ((Z0+.08,.15),(Z1-.055,.105),(Z0+.38,.06),(Z1-.36,.06)):box((0,B+.066,z),(2.248,.056,q),'body',.012,True)
    box((0,B+.069,zm+.01),(1.80,.042,.50),'dark',.011,True);front(0,B+.0915,zm+.01,1.765,.465,'tail',1,True)
    for s,L in SIDES:
        box((s*1.05,B+.063,zm),(.135,.06,h-.12),'body',.012,True)
        for x in (.36,.72):
            for z,q in ((Z0+.255,.2),(Z1-.215,.2)):box((s*x,B+.062,z),(.09,.05,q),'body',.012)
        front(s*.56,B+.0955,Z0+.08,1.02,.105,'chev',1,flip=s<0)
        rod((s*.76,3.574,3.02),(s*1.235,3.574,3.02),.03,'steel',12)
        for x in (.86,1.17):rod((s*(x-.07),3.566,3.02),(s*(x+.07),3.566,3.02),.042,'hub',12)
        for z in (Z0+.23,Z1-.19):
            box((s*1.05,B+.082,z),(.12,.034,.21),'steel',.008)
            for q in (-.055,.055):rod((s*1.05,B+.092,z+q),(s*1.05,B+.0995,z+q),.02,'hub',6)
    gate=M.finish(bed)
    Mesh('Ram',(0,ram[0],ram[1]));y,z=ram[0],ram[1]
    lathe((0,y,z),Z,[(0,.16),(.36,.16),(.38,.135)],16,'dark',caps=True)
    for i in range(3):
        q=z+.38+i*.115;rod((0,y,q),(0,y,q+.12),.135-i*.03,'chrome',16);rod((0,y,q-.03),(0,y,q+.012),.17-i*.034,'steel',16)
    return bed,gate,M.finish()

def fenders(s):
    # rear mudguard in thick rolled plate, flat on top under the bed
    y=RY;top=1.503
    skin([[(s*x,y+r*cos(t),min(top+r-.68,.82+r*sin(t))) for t in seq(0,pi,16)] for x,r in ((.60,.652),(1.255,.652),(1.255,.668),(.60,.668))],'rubber',s)
    skin([[(s*x,y+r*cos(t),min(top+min(r-.68,.003),.82+min(r,.688)*sin(t))) for t in seq(0,pi,16)] for x,r in ((1.225,.655),(1.258,.653),(1.268,.661),(1.268,.696),(1.255,.704),(1.18,.704),(1.18,.668))],'body',s)
    for t in (-1,1):
        box((s*.93,y+t*.682,.74),(.65,.028,.19),'body',.008);beam((s*.48,y+t*.62,1.22),(s*.72,y+t*.68,1.0),.055,.055,'dark')
        box((s*.93,y+t*.70,.42),(.62,.026,.52),'rubber',.007);front(s*.93,y+t*.7145,.215,.58,.07,'chev',t,flip=s<0)
        for x in (.70,.93,1.16):rod((s*x,y+t*.70,.63),(s*x,y+t*.722,.63),.018,'steel',6)
def oil_tank(s):
    # the fat hydraulic tank on two cradles, with a sight glass and filler
    y0,y1,x,z,r=-.90,.84,.86,.83,.345
    lathe((s*x,y0,z),Y,[(0,.02),(.015,.2),(.04,.30),(.08,r),(.45,r),(.87,r),(1.29,r),(y1-y0-.08,r),(y1-y0-.04,.30),(y1-y0-.015,.2),(y1-y0,.02)],26,'body')
    for y in (y0+.34,y1-.34):
        lathe((s*x,y-.05,z),Y,[(0,r+.002),(0,r+.016),(.10,r+.016),(.10,r+.002)],26,'dark');box((s*.60,y,.98),(.28,.12,.42),'dark',.014)
        box((s*(x+r+.012),y,z+.02),(.04,.07,.10),'steel',.008)
    c=V((s*(x+.10),y0+.17,z+r*.93));rod(c,c+Z*.08,.075,'steel',14);rod(c+Z*.07,c+Z*.105,.06,'2',14)
    side(s,x+r+.012,-.03,z,.50,.27,'data')
    rod((s*(x+.31),y1-.17,z+.02),(s*(x+.31),y1-.17,z+.26),.016,'0',8)
    for q in (.02,.26):box((s*(x+.30),y1-.17,z+q),(.05,.045,.04),'steel')
    for q,k in ((.55,'4'),(.68,'4')):tube([(s*(x-.12),y0+q,z+r*.9),(s*.62,y0+q,1.24),(s*.50,y0+q+.1,1.27),(s*.30,y0+q+.2,1.2)],.03,'rubber',8)
def machinery(s):
    # battery locker, air cleaner drum and twin air bottles
    box((s*.86,-.52,.86),(.66,.70,.62),'body',.03,True);box((s*1.196,-.52,.86),(.03,.60,.50),'body',.012,True);side(s,1.2125,-.52,.95,.44,.25,'data')
    for y in (-.76,-.28):box((s*1.214,y,.70),(.022,.05,.10),'steel',.006)
    lathe((s*.90,-.10,.86),Y,[(0,.05),(.02,.26),(.06,.30),(.12,.30),(.13,.285),(.50,.285),(.51,.30),(.57,.30),(.61,.25),(.62,.05)],22,'dark')
    for y in (.09,.22):lathe((s*.90,y,.86),Y,[(0,.286),(0,.297),(.035,.297),(.035,.286)],22,'steel')
    for z in (.71,1.02):
        lathe((s*.98,.56,z),Y,[(0,.02),(.02,.10),(.05,.135),(.29,.135),(.32,.10),(.34,.02)],16,'0' if z>.8 else '5')
        lathe((s*.98,.71,z),Y,[(0,.137),(0,.145),(.03,.145),(.03,.137)],16,'dark')
    box((s*.64,.2,.86),(.12,1.35,.42),'dark',.012)
    tube([(s*.98,.90,1.02),(s*.9,.95,1.1),(s*.6,.95,1.2)],.016,'2',6);tube([(s*.98,.90,.71),(s*.86,.97,.8),(s*.55,.93,1.15)],.016,'6',6)
    box((s*1.14,-.03,.46),(.15,1.5,.05),'steel',.01)
    for y in (-.6,-.03,.52):beam((s*1.14,y,.46),(s*.86,y,.60),.055,.03,'dark')

def chassis():
    Mesh('Chassis');empty('Exhaust',(-1.08,-1.08,3.01))
    for y in (-3.0,-1.45,-.8,.35,1.05,2.45,3.05):box((0,y,1.22),(.84,.14,.22),'dark',.008)
    for s,L in SIDES:
        # deep box-section frame, narrow between the steered wheels
        box((s*.40,1.05,1.23),(.18,4.85,.285),'dark',.014);box((s*.36,-2.36,1.23),(.15,2.0,.285),'dark',.014)
        for y in (-.95,.2,1.0,2.5,2.9):
            for z in (1.16,1.30):rod((s*.485,y,z),(s*.502,y,z),.022,'steel',6)
        box((s*.42,ram[0],.86),(.11,.2,.52),'steel');box((s*.42,3.10,1.33),(.23,.27,.19),'dark',.019)
        # rear suspension struts
        for t in (-1,1):
            a=V((s*.52,RY+t*.24,.66));b=V((s*.50,RY+t*.52,1.22));rod(a,a.lerp(b,.55),.075,'steel',12);rod(a.lerp(b,.5),b,.05,'chrome',12);rod(a+s*.05*X,a-s*.05*X,.09,'dark',10)
        beam((s*.40,RY-.02,.64),(s*.40,.72,1.02),.12,.15,'dark',.012)
        fenders(s)
        for a in (FY-.18,FY+.18):rod((s*.36,a,.80),(s*.36,a,1.10),.06,'chrome',10)
    rod((-.80,FY,R+.03),(.80,FY,R+.03),.045,'dark',12);box((0,FY,R-.02),(.90,.2,.2),'dark',.03)
    rod((-.61,RY,R),(.61,RY,R),.12,'dark',14)
    lathe((0,RY,R),X,[(-.36,.15),(-.25,.26),(.25,.26),(.36,.15)],18,'dark',caps=True);rod((-.03,RY,R),(.03,RY,R),.285,'steel',18)
    rod((0,-1.5,.95),(0,RY-.26,.68),.065,'steel',12);rod((-.46,ram[0],ram[1]),(.46,ram[0],ram[1]),.095,'dark')
    box((0,-2.35,1.0),(.62,1.35,.60),'dark',.06);box((0,-1.45,1.0),(.5,.5,.5),'dark',.05)
    oil_tank(1);machinery(-1)
    # exhaust stack on the right behind the cab, wrapped in a slotted heat shield
    x,y=-1.08,-1.10
    tube([(-.50,-1.0,1.22),(-.74,-1.0,1.25),(-1.0,-1.06,1.28),(x,y,1.36),(x,y,1.55)],.068,'steel',12);rod((x,y,1.52),(x,y,2.86),.070,'steel',16)
    lathe((x,y,1.70),Z,[(0,.074),(0,.088),(.92,.088),(.92,.074)],18,'chrome')
    for i in range(10):
        for a in (2.2,2.75,3.3,3.85):
            q=V((cos(a),sin(a),0));t=V((-sin(a),cos(a),0));c=V((x,y,1.78+i*.085))+q*.0885;M.face([c-t*.017-Z*.028,c+t*.017-Z*.028,c+t*.017+Z*.028,c-t*.017+Z*.028],'4')
    tube([(x,y,2.84),(x-.006,y,2.91),(x-.05,y,2.965),(x-.14,y,2.985)],.068,'chrome',14)
    # tail beam: a yellow buffer thick enough to push with
    box((0,3.40,1.05),(1.0,.18,.24),'steel',.016)
    for s,L in SIDES:
        box((s*.44,3.40,1.06),(.14,.2,.52),'dark',.012);beam((s*.44,3.2,1.12),(s*.70,3.42,.90),.10,.08,'dark')
    box((0,3.47,.836),(2.46,.20,.27),'body',.03,True);front(0,3.5785,.836,.60,.145,'plate',1);box((0,3.569,.836),(.67,.014,.19),'dark',.004)
    for s,L in SIDES:
        front(s*.51,3.572,.836,.32,.19,'chev',1,flip=s<0);box((s*.95,3.553,.836),(.49,.05,.205),'dark',.018)
        for x,k in ((.80,'reverse'),(.94,'brake'),(1.06,'brake')):
            lathe((s*x,3.574,.836),Y,[(0,.066),(.012,.066),(.012,.055)],16,'steel');lathe((s*x,3.574,.836),Y,[(.0,.056),(.012,.048),(.018,.004)],16,k)
        box((s*1.155,3.58,.836),(.045,.02,.13),'blink');empty('Lamp_T'+L,(s*.92,3.61,.836))
    lathe((0,3.44,.98),Z,[(.022*sin(i*tau/6),.085+.022*cos(i*tau/6)) for i in range(6)],16,'steel',True)
    M.finish()

def wind(x,z):return V((x,-2.785+.09*(z-2.0)+.02*(x/.9)**2,z))
def rail(p,r=.021):tube([V(q) for q in p],r,'cab',8)
def nose_box():
    """The engine: a square radiator tower, lamp boxes either side, arches and the deck over the wheels."""
    box((0,-3.27,1.415),(1.30,.52,.96),'cab',.045,True)
    box((0,-3.528,1.30),(1.13,.03,.72),'grill',.0) ;front(0,-3.5445,1.30,1.10,.70,'grill')
    for x in (-.565,.565):box((x,-3.55,1.31),(.075,.085,.78),'dark',.016)
    for z in (.935,1.675):box((0,-3.55,z),(1.20,.085,.07),'dark',.016)
    for j in range(9):box((-.44+j*.11,-3.555,1.305),(.052,.075,.69),'steel' if j%2 else 'chrome',.013)
    box((0,-3.533,1.792),(.285,.014,.185),'dark',.004);front(0,-3.5415,1.792,.262,.165,'num')
    for s in (-1,1):front(s*.38,-3.5325,1.79,.40,.085,'chev',flip=s<0)
    # bonnet back to the windscreen with side louvres and lifting eyes
    box((0,-2.93,1.71),(1.18,.36,.27),'cab',.03,True)
    for s in (-1,1):
        for j in range(4):box((s*.597,-2.93,1.65+j*.05),(.016,.24,.022),'dark')
        lathe((s*.45,-3.26,1.885),X,[(.014*sin(i*tau/6),.035+.014*cos(i*tau/6)) for i in range(6)],10,'steel',True)
    rod((0,-3.20,1.86),(0,-3.20,1.90),.055,'steel',14);rod((0,-3.20,1.895),(0,-3.20,1.925),.07,'2',14)
    for s,L in SIDES:
        box((s*.925,-3.26,1.245),(.60,.46,.63),'cab',.03,True)
        box((s*.925,-3.485,1.34),(.40,.05,.42),'dark',.02)
        for z in (1.445,1.235):
            lathe((s*.925,-3.492,z),-Y,[(0,.098),(.030,.098),(.036,.088),(.020,.080)],20,'chrome');lathe((s*.925,-3.498,z),-Y,[(0,.084),(.012,.066),(.018,.036),(.020,.004)],20,'head')
        for x in (.80,.925,1.05):rod((s*x,-3.535,1.13),(s*x,-3.535,1.55),.0075,'steel',6)
        for z in (1.13,1.34,1.55):rod((s*.735,-3.535,z),(s*1.115,-3.535,z),.0075,'steel',6)
        box((s*1.185,-3.495,1.40),(.06,.04,.15),'blink',.012)
        front(s*.925,-3.4915,1.025,.52,.12,'chev',flip=s<0);empty('Lamp_H'+L,(s*.93,-3.53,1.34))
        # the wheel arch: clears the steered wheel at full bump
        r0=.70;rows=[[(s*x,FY-r*cos(a),.82+r*sin(a)) for a in seq(0,pi,20)] for x,r in ((.60,r0),(1.245,r0),(1.262,r0+.008),(1.262,r0+.03),(1.245,r0+.04),(1.19,r0+.045))]
        skin(rows[:2],'rubber',s);skin(rows[1:],'cab',s)
        for t in (-1,1):
            ys=[.04,.2,.36,.48,.58,.65,.69,.715,.732];low=lambda y:.82+sqrt(max(.001,.735**2-y*y))
            skin([[(s*1.222,FY+t*y,min(1.55,low(y))) for y in ys],[(s*1.222,FY+t*y,1.57) for y in ys]],'cab',s*t,False)
        # steps behind the wheel, up to the door
        for y in (-1.545,-1.105):box((s*1.10,y,1.06),(.27,.035,1.0),'cab',.01,True)
        box((s*.955,-1.325,1.10),(.03,.42,.90),'dark')
        for z in (.60,.90,1.20,1.47):
            box((s*1.10,-1.325,z),(.27,.41,.04),'steel',.008)
            for j in range(4):box((s*(1.0+j*.065),-1.325,z+.024),(.028,.36,.012),'rubber')
        # deck with a tread plate, kick strip and hazard edge
        box((s*.92,-2.28,DECK-.025),(.64,2.42,.05),'dark',.006);patch((s*.92,-2.28,DECK+.002),(.60,0,0),(0,2.36,0),'grill',True)
        box((s*1.235,-2.28,DECK-.005),(.03,2.44,.085),'cab',.008,True)
    # yellow railings: tall down the sides, a low bar at the front that the driver looks over
    for s in (-1,1):
        x=s*1.205;y0=-3.03 if s>0 else -3.40
        rail([(x,-2.62,DECK),(x,-2.62,2.21),(x,-2.67,2.26),(x,y0+.05,2.26),(x,y0,2.21),(x,y0,DECK)],.022);rail([(x,-2.62,1.95),(x,y0,1.95)],.017)
        if s<0:rod((x,-3.01,DECK),(x,-3.01,2.26),.018,'cab',8)
        rail([(s*1.18,-3.455,DECK),(s*1.18,-3.455,1.87),(s*1.13,-3.455,1.92),(s*.75,-3.455,1.92),(s*.70,-3.455,1.87),(s*.70,-3.455,DECK)],.021)
        rail([(x,-1.10,DECK),(x,-1.10,2.22),(x,-1.14,2.26),(x,-1.42,2.26),(x,-1.46,2.22),(x,-1.46,DECK)],.02);rail([(x,-1.10,1.95),(x,-1.46,1.95)],.016)
        for y in (-2.62,y0,-1.10,-1.46):lathe((x,y,DECK),Z,[(0,.045),(.018,.045)],8,'steel',caps=True)
        # work bag and extinguisher on the deck
    lathe((-1.02,-2.90,DECK+.01),Z,[(0,.03),(.01,.075),(.30,.075),(.35,.03),(.38,.03),(.40,.012)],14,'2');box((-1.02,-2.90,DECK+.18),(.17,.17,.03),'dark',.004);tube([(-1.02,-2.90,DECK+.39),(-1.10,-2.90,DECK+.37),(-1.11,-2.90,DECK+.12)],.012,'rubber',6)
    box((.98,-2.88,DECK+.10),(.26,.24,.18),'5',.02,True);box((.98,-2.88,DECK+.195),(.10,.03,.03),'dark')
    # chain across the ladder gap, and the ladder up the left front corner
    tube([(1.205,-3.05,2.02),(1.206,-3.14,1.92),(1.205,-3.24,1.87),(1.206,-3.34,1.86),(1.19,-3.44,1.88)],.010,'2',6)
    for y in (-3.40,-3.08):rail([(1.285,y,.50),(1.285,y,1.62),(1.27,y,1.68),(1.225,y,1.70)],.021)
    for j in range(6):box((1.285,-3.24,.55+j*.195),(.055,.32,.03),'steel',.006)
    for z in (.72,1.45):
        for y in (-3.40,-3.08):box((1.25,y,z),(.07,.035,.04),'cab')

def bumper():
    Mesh('Bumper',(0,-3.40,.75))
    loft([(.52,.96,-3.50,-3.16,.05),(.56,1.13,-3.545,-3.13,.06),(.66,1.22,-3.555,-3.12,.07),(.87,1.225,-3.555,-3.12,.07),(.90,1.20,-3.535,-3.13,.06)],'dark',4,True)
    for s,L in SIDES:
        box((s*.82,-3.558,.755),(.76,.03,.225),'dark',.008);front(s*.82,-3.5745,.755,.73,.20,'chev',flip=s<0)
        side(s,1.2275,-3.34,.765,.36,.17,'chev')
        box((s*.40,-3.555,.72),(.09,.07,.40),'steel',.02);lathe((s*.40,-3.565,.60),X,[(.018*sin(i*tau/6)-0,.052+.018*cos(i*tau/6)) for i in range(6)],14,'2',True)
        rod((s*1.17,-3.40,.89),(s*1.17,-3.40,1.0),.03,'dark',8)
    box((0,-3.562,.745),(.60,.022,.175),'steel',.008);front(0,-3.5745,.745,.565,.14,'plate')
    box((0,-3.545,.905),(1.9,.05,.03),'steel',.006)
    M.finish()

def door(s,L):
    Mesh('Door_'+L,(s*.93,-2.54,1.86));y0,y1=-2.535,-1.555;m=(y0+y1)/2
    box((s*.905,m,1.905),(.08,y1-y0,.56),'cab',.018,True)
    box((s*.950,m,2.155),(.014,y1-y0-.05,.035),'dark',.004)
    box((s*.947,-2.05,1.895),(.012,.45,.335),'dark',.005);side(s,.9545,-2.05,1.895,.42,.305,'num')
    box((s*.95,-1.66,2.05),(.022,.15,.075),'4',.01);box((s*.964,-1.66,2.052),(.016,.12,.03),'chrome',.006)
    for z in (1.70,2.08):box((s*.952,-2.49,z),(.026,.08,.06),'steel',.008)
    for y,w in ((-2.495,.08),(-1.60,.09)):box((s*.905,y,2.52),(.072,w,.72),'cab',.014,True)
    box((s*.905,m,2.845),(.072,y1-y0,.08),'cab',.014,True);box((s*.905,m,2.20),(.078,y1-y0-.1,.04),'4',.008)
    for z in (2.225,2.80):box((s*.918,m,z),(.03,y1-y0-.18,.018),'rubber')
    for y in (-2.45,-1.65):box((s*.918,y,2.51),(.03,.018,.57),'rubber')
    box((s*.855,m,1.93),(.03,y1-y0-.08,.46),'3',.012);box((s*.835,m+.05,2.02),(.03,.62,.12),'cloth',.012);box((s*.815,m,1.90),(.07,.5,.06),'rubber',.02)
    rod((s*.84,-1.75,2.08),(s*.80,-1.75,2.08),.018,'steel');beam((s*.80,-1.75,2.08),(s*.80,-1.84,2.05),.02,.02,'steel')
    M.finish()
    Mesh('Mirror_'+L,(s*.91,-2.65,2.65));x=s*1.50
    for z in (2.72,2.22):tube([(s*.90,-2.65,2.65 if z>2.5 else 2.35),(s*1.1,-2.69,z),(x,-2.74,z),(x,-2.74,z+(-.05 if z>2.5 else .05))],.02,'cab',8)
    box((s*.93,-2.65,2.50),(.07,.09,.42),'dark',.014)
    loft([(2.255,.10,-2.79,-2.68,.03,x),(2.28,.135,-2.81,-2.67,.045,x),(2.64,.135,-2.81,-2.67,.045,x),(2.67,.10,-2.79,-2.68,.03,x)],'4',4)
    box((x,-2.668,2.515),(.215,.02,.24),'chrome',.01);box((x,-2.668,2.33),(.215,.02,.09),'chrome',.01);front(x,-2.8125,2.46,.16,.05,'chev')
    M.finish()

def flood(x,y,z,t=-1):
    box((x,y-t*.03,z),(.20,.09,.13),'dark',.018);front(x,y+t*.0165,z,.165,.095,'head',t);box((x,y-t*.03,z+.085),(.05,.05,.05),'steel')
def cabin():
    Mesh('Cab');nose_box()
    box((0,-1.90,DECK+.02),(1.80,1.68,.07),'dark',.008)
    # cowl under the windscreen, back wall and corner posts of folded plate
    box((0,-2.755,1.80),(1.86,.10,.42),'cab',.022,True);box((0,-1.095,2.28),(1.86,.075,1.36),'cab',.02,True);box((0,-1.054,2.42),(1.05,.02,.62),'dark',.008);front(0,-1.0425,2.42,1.0,.57,'grill',1);[box((x,-1.055,1.98),(.07,.03,.20),'cab',.008) for x in (-.4,0,.4)];[box((x,-1.055,2.30),(.07,.03,1.2),'cab',.008) for x in (-.72,.72)]
    for s,L in SIDES:
        box((s*.905,-1.32,2.28),(.09,.45,1.36),'cab',.02,True)
        box((s*.953,-1.33,2.50),(.014,.27,.42),'dark',.004);[box((s*.963,-1.33,2.345+j*.052),(.014,.25,.02),'steel') for j in range(7)]
        side(s,.9515,-1.33,1.90,.26,.18,'chev') ;box((s*.905,-2.655,1.84),(.09,.17,.45),'cab',.018,True)
        beam((s*.892,wind(.9,2.0).y+.075,2.0),(s*.892,wind(.9,2.93).y+.075,2.93),.13,.10,'cab',.018)
        beam((s*.835,wind(.9,2.0).y+.085,2.0),(s*.835,wind(.9,2.93).y+.085,2.93),.03,.08,'3',.008)
        rod((s*.81,-2.60,2.12),(s*.81,-2.565,2.62),.016,'steel',10);[rod((s*.84,-2.62,z),(s*.81,-2.60+(z-2.12)*.07,z),.015,'in') for z in (2.12,2.62)]
    for z,h in ((2.005,.05),(2.92,.07)):box((0,wind(0,z).y+.012,z),(1.70,.05,h),'cab',.012,True);skin([[wind(x,q)-.004*Y for x in seq(-.84,.84,8)] for q in ((2.03,2.05) if z<2.5 else (2.87,2.89))],'rubber')
    loft([(2.90,.945,-2.80,-1.055,.04),(2.93,.965,-2.825,-1.05,.05),(3.02,.965,-2.825,-1.05,.05),(3.05,.93,-2.78,-1.06,.05)],'cab',4,True)
    # the rock body's canopy, carried on the cab so it stays put when the bed tips
    zc=3.17
    box((0,-2.085,zc),(2.48,2.05,.05),'cab',.01,True,finish={(2,1):'floor'})
    box((0,-3.10,zc+.065),(2.50,.07,.19),'cab',.018,True)
    for s,L in SIDES:
        box((s*1.225,-2.085,zc+.065),(.06,2.06,.19),'cab',.018,True)
        for q in (0,1):front(s*(.32+q*.62),-3.1365,zc+.065,.60,.125,'chev',flip=s<0)
        side(s,1.2565,-2.80,zc+.065,.50,.125,'chev')
        beam((s*.84,-2.70,3.02),(s*1.08,-2.95,zc-.02),.10,.08,'cab',.012);beam((s*.90,-1.22,2.86),(s*1.17,-1.22,zc-.02),.10,.08,'cab',.012)
        M.face([(s*.95,-1.22,3.0),(s*1.17,-1.22,zc-.03),(s*.95,-1.22,zc-.03)][::s],'cab')
        flood(s*.62,-3.02,3.075)
        c=V((s*1.04,-2.92,zc+.105));rod(c-Z*.09,c,.035,'dark',10);lathe(c,Z,[(0,.08),(.035,.08),(.04,.066)],14,'rubber',caps=True);lathe(c+Z*.04,Z,[(0,.062),(.08,.058),(.11,.04),(.12,.012)],16,'blink')
    for y in (-2.75,-2.3,-1.85,-1.4):box((0,y,zc-.048),(2.36,.07,.05),'cab',.01,True)
    box((0,-1.09,zc+.03),(2.48,.06,.10),'steel',.012)
    for s in (-1,1):
        rail([(s*.955,-1.50,1.72),(s*1.0,-1.50,1.75),(s*1.0,-1.50,2.55),(s*.955,-1.50,2.58)],.014)
        for y in (-3.2,-2.9,-2.6,-2.3,-2.0,-1.7,-1.4,-1.2):rod((s*1.248,y,DECK-.005),(s*1.259,y,DECK-.005),.014,'steel',6)
    # wipers
    for s in (-1,1):
        p=wind(s*.62,2.03)-.02*Y;rod(p,p+.05*Y,.024,'dark');rod(p,wind(s*.30,2.16)-.03*Y,.011,'dark');tube([wind(s*(.02+.155*j),2.17-.02*j)-.018*Y for j in range(4)],.012,'rubber',6)
    inside();M.finish()
    for s,L in SIDES:door(s,L)
    Mesh('Glass');skin([[wind(x,z)+.006*Y for x in seq(-.835,.835,8)] for z in seq(2.03,2.89,4)],'glass')
    for s,L in SIDES:skin([[(s*.913,y,z) for y in seq(-2.455,-1.645,4)] for z in seq(2.22,2.81,3)],'glass',s)
    M.finish()
hub=V((.45,-2.30,2.12));angle=.75
def seat(x,w,top):
    box((x,-1.62,1.67),(.40,.46,.12),'dark',.02);lathe((x,-1.62,1.63),Z,[(0,.15),(.03,.17),(.06,.15),(.09,.17),(.12,.15)],14,'rubber')
    box((x,-1.60,1.81),(w,.54,.16),'cloth',.045);box((x,-1.31,2.16),(w-.02,.16,.66),'cloth',.05,R=rot(-.10,'X'))
    if top:box((x,-1.25,2.58),(.34,.13,.20),'cloth',.045)
    for t in (-1,1):box((x+t*w*.5,-1.36,2.14),(.07,.16,.56),'3',.03,R=rot(-.10,'X'));box((x+t*w*.5,-1.62,1.83),(.06,.48,.11),'3',.025)
def inside():
    box((0,-1.94,2.885),(1.74,1.62,.04),'5',.012);box((0,-1.15,2.28),(1.72,.035,1.25),'3',.012);box((0,-1.90,DECK+.062),(1.70,1.5,.02),'rubber')
    # square steel dashboard
    box((0,-2.60,1.83),(1.72,.22,.44),'3',.025);box((0,-2.60,2.035),(1.74,.25,.045),'rubber',.018);box((0,-2.485,1.99),(1.70,.03,.035),'0',.006)
    seat(.45,.58,True);seat(-.48,.40,False)
    T=rot(.30,'X');c=V((.45,-2.53,2.17));box(c,(.80,.10,.27),'4',.025,R=T);patch(c+T@Y*.0515,-.76*X,T@Z*.215,'dash');box(c+T@V((0,.055,.15)),(.84,.17,.028),'rubber',.01,R=T)
    for x in (-.41,.41):box(c+T@V((x,.03,0)),(.03,.13,.29),'0',.008,R=T)
    # switch box, handles, vents and radio
    T=rot(.30,'X');c=V((-.22,-2.54,2.12));box(c,(.36,.08,.19),'dark',.018,R=T)
    for i in range(2):
        for j in range(4):q=c+T@V((-.126+j*.084,.042,-.038+i*.078));box(q,(.052,.016,.052),('2','6','5','0')[j] if i else '5',.0,R=T);rod(q,q+T@Y*.028,.010,'steel',6)
    for s in (-1,1):box((s*.76,-2.482,1.90),(.14,.02,.11),'dark',.008);[box((s*.76,-2.468,1.865+j*.024),(.12,.012,.009),'steel') for j in range(4)]
    rod((-.70,-2.44,2.10),(-.32,-2.44,2.10),.018,'steel',8);[rod((x,-2.44,2.10),(x,-2.50,2.03),.014,'steel') for x in (-.70,-.32)]
    box((-.40,-2.482,1.83),(.34,.02,.14),'dark',.008);box((-.40,-2.468,1.84),(.24,.012,.05),'5')
    # tipping lever with its gate, gear selector, pedals and column
    box((0,-1.95,1.76),(.24,.62,.26),'dark',.03);box((0,-1.95,1.895),(.18,.50,.02),'steel',.006)
    for x,y,k,l in ((-.04,-2.08,'2',.24),(.04,-1.86,'0',.20)):rod((x,y,1.89),(x+.01,y-.03,1.89+l),.014,'steel',8);lathe((x+.01,y-.03,1.88+l),Z,[(0,.014),(.02,.038),(.055,.04),(.078,.016)],12,k,caps=True)
    lathe((-.04,-2.08,1.89),Z,[(0,.06),(.02,.05),(.05,.02)],12,'rubber')
    for x in (.29,.62):beam((x,-2.50,1.86),(x,-2.36,1.69),.034,.028,'steel');box((x,-2.35,1.69),(.12,.035,.13),'rubber',.008,R=rot(-.45,'X'))
    ax=rot(-angle,'X')@Z;rod(hub-ax*.42,hub,.05,'dark',14)
    for s in (-1,1):q=hub-ax*.09;rod(q,q+s*.22*X,.011,'in');rod(q+s*.17*X,q+s*.23*X,.018,'rubber')
    # roof console with a fan, sun flap and grab rail
    box((.45,-2.62,2.835),(.62,.05,.09),'3',.014);box((-.45,-2.62,2.835),(.62,.05,.09),'3',.014)
    lathe((-.05,-2.55,2.80),Y,[(.012*sin(i*tau/6),.075+.012*cos(i*tau/6)) for i in range(6)],16,'steel',True);rod((-.05,-2.56,2.80),(-.05,-2.53,2.80),.022,'dark',10)
    for a in (0,tau/3,2*tau/3):beam((-.05,-2.545,2.80),(-.05+.062*cos(a),-2.545,2.80+.062*sin(a)),.03,.006,'5')
def steering():
    empty('Cam_Driver',eye);T=rot(-angle,'X');Mesh('SteeringWheel',hub,T);pt=lambda x,y,z=0:hub+T@V((x,y,z))
    lathe(hub,T@Z,[(.021*sin(i*tau/8),.212+.021*cos(i*tau/8)) for i in range(8)],32,'rubber',True)
    for a in (-pi/2,.5,pi-.5):beam(pt(.05*cos(a),.05*sin(a)),pt(.206*cos(a),.206*sin(a)),.05,.022,'steel',.006)
    lathe(hub,T@Z,[(-.02,.08),(.02,.08),(.035,.066),(.04,.02)],18,'rubber',caps=True);patch(pt(0,0,.050),T@X*-.10,T@Y*-.07,'num')
    lathe(pt(-.15,.15,.02),T@Z,[(0,.02),(.03,.026),(.06,.022),(.07,.008)],10,'4')
    M.finish()
setup();wheels();b,g,r=body();chassis();bumper();cabin();steering()
finish_truck(b,g,r)
