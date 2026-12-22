"""Blue passenger airplane from the owner's outline/colour reference.

Teach recognisable parts: body, tail, wings, each engine, landing gear,
then cockpit/windows and repeated details. Draft for review, not publication.
"""
import json,math
from pathlib import Path
from geometry import Path as CurvedPath, reverse, section, at, oval
BASE=Path(__file__).resolve().parents[1]
P=json.loads((BASE/'pencils.json').read_text());steps=[]
def xy(p):return ' '.join(f'{v:.4f}' for v in p)
def chain(cs,closed=False):return 'M'+xy(cs[0][0])+' '+' '.join('C'+' '.join(xy(p) for p in c[1:]) for c in cs)+(' Z' if closed else '')
def tail(cs):return ' '+' '.join('C'+' '.join(xy(p) for p in c[1:]) for c in cs)
def line(a,b):return (a,tuple(a[i]+(b[i]-a[i])/3 for i in (0,1)),tuple(a[i]+2*(b[i]-a[i])/3 for i in (0,1)),b)
def stroke(title,paths,part):steps.append(dict(kind='stroke',title=title,paths=paths,tool='black',part=part))
def color(title,regions,tool,part):steps.append(dict(kind='color',title=title,d=regions[0]['d'],regions=regions,tool=tool,fill=P[tool]['color'],part=part,opacity=1))
def region(d,**kw):return dict(d=d,**kw)
def root_x(c,x):
 lo,hi=0.,1.;inc=c[-1][0]>c[0][0]
 for _ in range(45):
  t=(lo+hi)/2
  if (at(c,t)[0]<x)==inc:lo=t
  else:hi=t
 return (lo+hi)/2
body=[((370,305),(520,215),(809,15),(975,12)),((975,12),(1050,-2),(1112,27),(1135,125)),((1135,125),(1210,150),(1232,221),(1170,280)),((1170,280),(1072,382),(871,463),(672,467)),((672,467),(565,473),(466,461),(384,434)),((384,434),(349,400),(333,339),(370,305))]
b=CurvedPath(body);body_d=chain(body,True)
stroke('Корпус самолёта — большая вытянутая округлая форма',[body_d],'body')
# Tail and far wing join the already drawn body instead of crossing it.
fu=b.nearest((520,213));fin=[((370,305),(365,248),(343,102),(383,48)),((383,48),(397,32),(410,39),(418,61)),((418,61),(438,111),(460,171),(479,195)),((479,195),(493,208),(505,212),b.point(fu))]
fin_d=chain(fin)+tail(reverse(b.sub(0,fu)))+' Z'
stroke('Высокий хвост — от корпуса вверх и обратно к корпусу',[chain(fin)],'tail-fin')
su=b.nearest((354,330));stab=[((370,305),(291,305),(179,304),(116,305)),((116,305),(100,306),(104,312),(115,314)),((115,314),(173,326),(243,332),(290,335)),((290,335),(318,336),(337,334),b.point(su))]
stab_d=chain(stab)+tail(b.sub(su,len(body)))+' Z'
stroke('Маленькое хвостовое крылышко — от корпуса влево и обратно',[chain(stab)],'tail-wing')
wu=b.nearest((1068,345));wv=b.nearest((944,406))
far_wing=[(b.point(wu),(1116,351),(1204,366),(1248,370)),((1248,370),(1267,371),(1268,388),(1254,390)),((1254,390),(1157,393),(1050,399),b.point(wv))]
far_wing_d=chain(far_wing)+tail(reverse(b.sub(wu,wv)))+' Z'
stroke('Дальнее крыло справа — от края корпуса и обратно',[chain(far_wing)],'far-wing')
wing=[((20,360),(168,349),(552,318),(670,320)),((670,320),(703,321),(716,374),(676,392)),((676,392),(620,424),(520,398),(446,399)),((446,399),(299,393),(134,384),(28,377)),((28,377),(16,377),(11,366),(20,360))]
wing_d=chain(wing,True)
stroke('Большое ближнее крыло — длинное и узкое к левому кончику',[wing_d],'near-wing')
# One worked example, then a smaller repetition. Intake first, casing arc
# between its top and bottom, concentric rings, then eight simple spokes.
def engine(cx,cy,r,back,part,label):
 circle=oval(cx,cy,r,r);outer=chain(circle,True);inner=chain(oval(cx,cy,r-8,r-8),True);hub=chain(oval(cx,cy,r*.31,r*.31),True)
 casing=[((cx,cy-r),(cx-r*.9,cy-r*.94),(back+12,cy-r*.35),(back,cy+r*.2)),((back,cy+r*.2),(back-10,cy+r*.92),(cx-r*1.4,cy+r*1.16),(cx,cy+r))]
 casing_d=chain(casing)+tail([circle[3],circle[0]])+' Z'
 stroke(label+': большой круг входа',[outer],part+'-intake')
 stroke(label+': округлый корпус позади круга',[chain(casing)],part+'-casing')
 stroke(label+': круг внутри и маленькая серединка',[inner,hub],part+'-rings')
 spokes=[]
 for i in range(8):
  a=math.pi*2*i/8
  spokes.append('M'+xy((cx+r*.31*math.cos(a),cy+r*.31*math.sin(a)))+' L'+xy((cx+(r-8)*math.cos(a),cy+(r-8)*math.sin(a))))
 stroke(label+': восемь коротких лопастей',[dict(d=d,strokeWidth=2) for d in spokes],part+'-spokes')
 silhouette=chain(casing)+tail(reverse(circle[1:3]))+' Z'
 return dict(casing=casing_d,outer=outer,inner=inner,hub=hub,silhouette=silhouette,part=part,cx=cx,cy=cy,r=r)
near_y=at(wing[3],root_x(wing[3],400))[1]
# Direct contact with the wing gives a visible anchor without tiny pylons.
near=engine(400,near_y+53,53,270,'near-engine','Ближний двигатель')
far_y=at(far_wing[-1],root_x(far_wing[-1],1120))[1]
far=engine(1120,far_y+44,44,1000,'far-engine','Дальний двигатель')
# Each complete gear support starts on the belly. Two clear wheels replace
# the reference's several almost coincident discs, retaining three supports.
gears=[]
for i,(x,r,gap,label) in enumerate([(470,17,46,'Левая стойка'),(614,17,46,'Средняя стойка'),(875,23,58,'Передняя стойка')]):
 u=b.nearest((x,470));anchor=b.point(u);c=body[int(u)];t=u-int(u)
 # Both upper corners sit exactly on the same body curve.
 upper_left=b.point(b.nearest((x-6,anchor[1])));upper_right=b.point(b.nearest((x+6,anchor[1])))
 cy=anchor[1]+r+38;bar_y=cy
 leg='M'+xy(upper_left)+' L'+xy((anchor[0]-6,bar_y))+' L'+xy((anchor[0]+6,bar_y))+' L'+xy(upper_right)
 leg_d=leg+' Z'
 centres=[(anchor[0]-gap/2,cy),(anchor[0]+gap/2,cy)]
 wheels=[chain(oval(px,py,r,r*1.25),True) for px,py in centres]
 hubs=[chain(oval(px,py,r*.43,r*.61),True) for px,py in centres]
 stroke(label+': две линии вниз от корпуса',[leg],'gear-'+str(i)+'-strut')
 stroke(label+': два колеса',[dict(d=d,part='gear-'+str(i)+'-wheel-'+str(j)) for j,d in enumerate(wheels)],'gear-'+str(i)+'-wheels')
 stroke(label+': серединки колёс',[dict(d=d,strokeWidth=2) for d in hubs],'gear-'+str(i)+'-hubs')
 # The shared support-to-wheel junction is sufficient; no extra treads.
 gears.append(dict(strut=leg_d,wheels=wheels,hubs=hubs,lift=2.25*r+56))
# Cockpit is bounded by the existing nose edge and one long curved stroke.
cu=b.nearest((1098,65));cockpit_line=[(b.point(cu),(1040,54),(955,51),(924,77)),((924,77),(905,92),(884,121),(901,132)),((901,132),(977,137),(1060,119),(1135,125))]
cockpit_d=chain(cockpit_line)+tail(reverse(b.sub(cu,2)))+' Z'
stroke('Окно кабины пилотов — дуга между двумя точками на носу',[chain(cockpit_line)],'cockpit')
nu=b.nearest((1134,309));nose_line=[((1135,125),(1063,129),(1037,165),(1047,218)),((1047,218),(1056,269),(1082,294),b.point(nu))]
nose_d=chain(nose_line)+tail(reverse(b.sub(2,nu)))+' Z'
stroke('Круглый нос — дуга от верхнего края к нижнему',[chain(nose_line)],'nose')
windows=[chain(oval(x,y,10.5,20),True) for x,y in [(475,297),(509,278),(543,261),(577,242),(611,223),(645,204),(679,185),(713,166),(747,147)]]
stroke('Девять окошек — повторяем одинаковые маленькие овалы',windows,'windows')
stripe=chain([((500,312),(590,298),(738,240),(799,178)),((799,178),(756,271),(631,318),(500,312))],True)
stroke('Белая полоса на борту — плавная замкнутая форма',[dict(d=stripe,strokeWidth=1.6)],'fuselage-stripe')
# Two simple silhouettes in the empty sky, each taught as one continuous
# outline. White paper stays white; no extra pencil or shading is needed.
def cloud(x,y,w,h):
 def p(a,b):return (x+a*w,y+b*h)
 return chain([(p(.12,1),p(-.05,1),p(-.04,.49),p(.18,.48)),
  (p(.18,.48),p(.16,.12),p(.45,-.03),p(.57,.4)),
  (p(.57,.4),p(.72,.12),p(.93,.26),p(.91,.6)),
  (p(.91,.6),p(1.05,.57),p(1.07,1),p(.9,1)),
  (p(.9,1),p(.64,1),p(.36,1),p(.12,1))],True)
clouds=[]
for i,(x,y,w,h,title) in enumerate([(65,10,235,112,'Облачко сверху слева — округлые бугорки и ровный низ'),(1060,535,175,85,'Маленькое облачко снизу справа — такая же цельная линия')]):
 actor=f'cloud-{i}'
 stroke(title,[cloud(x,y,w,h)],actor);steps[-1]['actor']=actor
 clouds.append(dict(actor=actor,drift=65 if i==0 else 45))
# The main pieces have explicit closed colour fields. White hubs stay paper;
# body hatching never visits the future wing, nose, cockpit or engine areas.
body_holes=' '.join([wing_d,nose_d,cockpit_d,stripe,*windows,near['silhouette']])
color('Корпус самолёта — синим, оставляем окна, нос и крыло',[region(body_d+' '+body_holes,clip=body_d)],'blue','body')
color('Корпуса обоих двигателей — тем же синим',[region(e['casing'],part=e['part']+'-casing') for e in [near,far]],'blue','engine-casings')
color('Хвост и два крыла — голубым',[region(d,part=part) for d,part in [(fin_d,'tail-fin'),(stab_d,'tail-wing'),(far_wing_d,'far-wing'),(wing_d,'near-wing')]],'light_blue','wings')
color('Кабина, нос и девять окошек — голубым',[region(cockpit_d,part='cockpit'),region(nose_d,part='nose'),*[region(d,part='window-'+str(i)) for i,d in enumerate(windows)]],'light_blue','glass-and-nose')
color('Круглые ободки двигателей — голубым',[region(e['outer']+' '+e['inner'],part=e['part']+'-rim',clip=e['outer']) for e in [near,far]],'light_blue','engine-rims')
color('Турбины — серым, серединки оставляем белыми',[region(e['inner']+' '+e['hub'],part=e['part']+'-fan',clip=e['inner'],actor=e['part']+'-fan') for e in [near,far]],'gray','engine-fans')
color('Три стойки шасси и серединки колёс — серым',[*[region(g['strut'],actor=f'gear-{i}') for i,g in enumerate(gears)],*[region(d,actor=f'gear-{i}') for i,g in enumerate(gears) for d in g['hubs']]],'gray','landing-gear')
color('Все шесть колёс — чёрным, серединки не закрашиваем',[region(w+' '+hub,clip=w,actor=f'gear-{i}') for i,g in enumerate(gears) for w,hub in zip(g['wheels'],g['hubs'])],'black','tires')
# Reorder black tyre filling into the outline phase so a child does not have
# to return to a pencil after finishing its colour group.
tires=steps.pop();at_index=next(i for i,s in enumerate(steps) if s['kind']=='color');steps.insert(at_index,tires)
paint_end=next(i+1 for i,s in enumerate(steps) if s['kind']=='color' and s['part']=='body')
# Complete body first; crossings are removed only during colouring, after
# the wing and engine outlines have provided their own visible boundaries.
steps[0]['paths']=[dict(d=body_d,occlusion=dict(afterStep=paint_end,d=wing_d+' '+near['silhouette']))]
# Outlines and their pencil regions share actors, so no colour is left behind.
for step in steps:
 if step['kind']=='stroke':
  if step['part'].startswith('gear-'):step['actor']='-'.join(step['part'].split('-')[:2])
  elif step['part'] in ['near-engine-spokes','far-engine-spokes']:step['actor']=step['part'].replace('-spokes','-fan')
finale=dict(type='plane-takeoff',duration=6.8,body=body_d,engineMasks=[near['silhouette'],far['silhouette']],centre=[660,270],
 clouds=clouds,
 rotors=[dict(actor=e['part']+'-fan',centre=[e['cx'],e['cy']]) for e in [near,far]],
 gears=[dict(actor=f'gear-{i}',lift=g['lift']) for i,g in enumerate(gears)])

lesson=dict(id='blue_passenger_plane',title='Голубой самолёт',viewBox='-20 -55 1320 705',paperOrientation='landscape',stepOrder='authored',progressRevision=1,finale=finale,palette=['black','blue','light_blue','gray'],steps=steps,source=dict(title='Самолёт — контурный и цветной образец владельца',note='Сохранены приподнятый округлый нос, высокий хвост, девять окошек, два двигателя с радиальными лопастями и три стойки шасси. Учебная последовательность: корпус, хвост, крылья, по очереди два двигателя, три стойки с колёсами, кабина, нос и окна. Каждая часть показана целиком; дуги начинаются и заканчиваются на готовых контурах. Мелкие перекрывающиеся диски шасси упрощены до двух отчётливых колёс на каждой стойке. Четыре обычных карандаша; все заливки насыщенные, светлые серединки турбин и полоса на борту остаются белой бумагой с понятными границами. Без градиентов и требования ослаблять нажим. Макет для проверки до публикации.'))
(BASE/'lessons/blue_passenger_plane.json').write_text(json.dumps(lesson,ensure_ascii=False,indent=2)+'\n')
print('Built blue passenger plane:',len(steps),'steps')
