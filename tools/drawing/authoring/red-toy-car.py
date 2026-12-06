"""Red toy car from the owner's Drive video uploaded 4 December 2026.

Shared boundaries, four basic pencils, white paper windows, and a light red
window trim made with the same red pencil. Draft: review before publication.
"""
import json
from pathlib import Path
from geometry import at,section,oval as oval_curves
BASE=Path(__file__).resolve().parents[1]
P=json.loads((BASE/'pencils.json').read_text());steps=[]
def xy(p):return ' '.join(f'{v:.5f}' for v in p)
def curve(c):return 'C'+' '.join(xy(p) for p in c[1:])
def path(cs,closed=False):return 'M'+xy(cs[0][0])+' '+' '.join(curve(c) for c in cs)+(' Z' if closed else '')
def rev(cs):return [tuple(reversed(c)) for c in reversed(cs)]
def line(a,b):return (a,tuple(a[i]+(b[i]-a[i])/3 for i in (0,1)),tuple(a[i]+2*(b[i]-a[i])/3 for i in (0,1)),b)
def stroke(title,paths,part,time,background=False):steps.append(dict(kind='stroke',title=title,paths=paths,tool='black',part=part,sourceTime=time,**({'background':True} if background else {})))
def colour(title,d,tool,part,time,regions=None,background=False,opacity=None,clip=None):
    s=dict(kind='color',title=title,d=d,tool=tool,fill=P[tool]['color'],part=part,sourceTime=time,**({'background':True} if background else {}))
    if regions:s['regions']=regions
    if opacity is not None:s['opacity']=opacity
    if clip:s['clip']=clip
    steps.append(s)
def root_y(c,y,increasing=True):
    lo,hi=0.,1.
    for _ in range(50):
        t=(lo+hi)/2
        if (at(c,t)[1]<y)==increasing:lo=t
        else:hi=t
    return (lo+hi)/2

# The first two strokes become the actual window bases and door divider.
rear_base=((145,710),(213,709),(280,707),(350,705))
front_base=((350,705),(410,705),(469,706),(530,708))
centre_top=((335,548),(340,597),(347,649),(350,705))
centre_bottom=((350,705),(354,761),(356,810),(358,854))
pillar=((127,562),(139,608),(141,659),(145,710))
rear_roof=((127,562),(201,560),(273,543),(335,548))
front_roof=((335,548),(411,548),(440,558),(459,598))
windshield=((459,598),(482,643),(487,687),(530,708))
rear1=((20,867),(18,810),(23,678),(70,610))
rear2=((70,610),(87.6,584.5),(101,560),(127,562))
rear_bottom=((20,867),(35,872),(74,859),(114,854))
hood=((530,708),(566,702),(590,708),(621,711))
front1=((621,711),(656,714),(659,754),(665,796))
front2=((665,796),(672,825),(672,846),(655,851))
front_bottom=((655,851),(620,860),(590,855),(568,854))
# Equal vertical centres make all three underbody lines meet the wheel edges.
rear_wheel=oval_curves(185,854,71,67);front_wheel=oval_curves(501,854,67,63)
wheel_paths=[path(rear_wheel,True),path(front_wheel,True)]
hubs=[path(oval_curves(185,854,24,24),True),path(oval_curves(501,854,23,23),True)]
body=path([rear1,rear2,rear_roof,front_roof,windshield,hood,front1,front2,front_bottom,*rev(front_wheel[:2]),line((434,854),(256,854)),*rev(rear_wheel[:2]),*rev([rear_bottom])],True)
rear_window=path([pillar,rear_base,*rev([centre_top]),*rev([rear_roof])],True)
front_window=path([centre_top,front_base,*rev([windshield]),*rev([front_roof])],True)
# Thin closed inner borders let the child see exactly which area stays white.
rear_glass='M137 572 C190 570 272 553 326 558 C331 603 335 650 339 695 C274 698 212 700 154 700 C150 657 147 611 137 572 Z'
front_glass='M345 559 C404 559 431 569 450 602 C471 645 477 674 496 696 L360 695 C356 649 350 603 345 559 Z'
rear_trim=rear_window+' '+rear_glass;front_trim=front_window+' '+front_glass
# Lamps share the actual curved body edge; only their inward edges are new.
re=section(rear1,root_y(rear1,839,False),root_y(rear1,794,False));a,b=re[0],re[-1]
rear_lamp_inner=f'M{xy(b)} Q{b[0]+14:.5f} {b[1]-2:.5f} {b[0]+14:.5f} {b[1]+7:.5f} L{a[0]+14:.5f} {a[1]-9:.5f} Q{a[0]+14:.5f} {a[1]+1:.5f} {xy(a)}'
rear_lamp=path([re])+rear_lamp_inner[rear_lamp_inner.index(' Q'):]+' Z'
fe=section(front1,root_y(front1,771),root_y(front1,793));a,b=fe[0],fe[-1]
front_lamp_inner=f'M{xy(b)} L{b[0]-18:.5f} {b[1]-1:.5f} Q{b[0]-21:.5f} {b[1]-8:.5f} {a[0]-18:.5f} {a[1]+5:.5f} Q{a[0]-17:.5f} {a[1]-2:.5f} {xy(a)}'
front_lamp=path([fe])+front_lamp_inner[front_lamp_inner.index(' L'):]+' Z'
lamps=[rear_lamp,front_lamp]
road=path(oval_curves(350,925,330,31),True)
steering='M464 687 Q462 684 472 675 Q482 666 484 670 Q486 673 476 682 Q466 691 464 687 Z'
reflections=['M201 636 L226 613','M208 643 L229 621','M259 661 L291 631','M268 663 L298 635','M391 652 L422 620','M397 656 L432 618']

stroke('Горизонтальная линия — низ двух окон',[path([rear_base,front_base])],'window-base',1)
stroke('Вертикальная линия — стойка и граница дверей',[path([centre_top,centre_bottom])],'door-divider',3)
stroke('Первое большое колесо',[wheel_paths[0]],'rear-wheel',5)
stroke('Второе большое колесо',[wheel_paths[1]],'front-wheel',6.5)
stroke('Левая сторона заднего окна',[path([pillar])],'rear-window-pillar',8)
stroke('Линия кузова между колёсами',['M256 854 L434 854'],'underbody',9.5)
stroke('Низ кузова — от заднего колеса до заднего угла',[path(rev([rear_bottom]))],'rear-bottom',10.5)
# One visible contour: never stop at the smooth rear/roof/windscreen joins.
stroke('Спинка, крыша и лобовое стекло — одна сплошная линия',[path([rear1,rear2,rear_roof,front_roof,windshield])],'upper-outline',16)
stroke('Капот, круглый нос и низ передней части',[path([hood,front1,front2,front_bottom])],'hood',18)
stroke('Руль и его короткая стойка',[dict(d=steering,fill=P['black']['color']),'M475 680 L502 707'],'steering',20)
stroke('Три пары коротких бликов на стекле',[dict(d=d,strokeWidth=2) for d in reflections],'reflections',23)
stroke('Две простые ручки дверей',['M312 728 L336 728','M366 728 L390 728'],'door-handles',25)
stroke('Две фары по краям кузова',[rear_lamp_inner,front_lamp_inner],'lights',27)
stroke('Два маленьких кружка внутри колёс',[dict(d=d,part=part) for d,part in zip(hubs,['rear-hub','front-hub'])],'wheel-hubs',28.5)
stroke('Тонкие границы белой части окон',[dict(d=rear_glass,strokeWidth=1.5),dict(d=front_glass,strokeWidth=1.5)],'glass-borders',29)
stroke('Простая полоска земли под колёсами',[dict(d=road,strokeWidth=1.6,occlusion=dict(afterStep=0,d=' '.join(wheel_paths)))],'ground',29.5,True)
colour('Кузов — красным, окна и фары не закрашиваем',body+' '+rear_window+' '+front_window+' '+' '.join(lamps),'bright_red','body',30,clip=body)
colour('Рамки окон — тем же красным без нажима',rear_trim+' '+front_trim,'bright_red','window-trim',30.5,[dict(d=rear_trim,part='rear-trim'),dict(d=front_trim,part='front-trim')],opacity=.35)
colour('Оба колеса — серым, серединки оставляем белыми',' '.join(wheel_paths+hubs),'gray','tires',31,[dict(d=wheel_paths[0]+' '+hubs[0],part='rear-tire'),dict(d=wheel_paths[1]+' '+hubs[1],part='front-tire')])
colour('Обе серединки колёс — чёрным',' '.join(hubs),'black','wheel-hubs',32,[dict(d=d,part=part) for d,part in zip(hubs,['rear-hub','front-hub'])])
colour('Обе фары — жёлтым',' '.join(lamps),'yellow','lights',33,[dict(d=d,part=part,clip=body) for d,part in zip(lamps,['rear-light','front-light'])])
colour('Земля — жёлтым без нажима',road+' '+' '.join(wheel_paths),'yellow','ground',34,background=True,opacity=.22,clip=road)
# All car parts travel together; the ground remains stationary.
for step in steps:
    if not step.get('background'):step['actor']='car'
lesson=dict(id='red_toy_car',title='Красная машинка',viewBox='0 520 705 455',paperOrientation='landscape',stepOrder='authored',progressRevision=2,palette=['black','bright_red','gray','yellow'],steps=steps,
finale=dict(type='car-drive',silhouette=[body]+wheel_paths,track=[[0,854],[2000,854]],fitExit=True,hornDelay=.85,driveStart=1.5,driveDuration=3.25,returnAt=5.1,duration=5.9,honkOrigin=[672,782],lights=[dict(d=d) for d in lamps],ground=dict(d=road,cutouts=wheel_paths,fill='#fdf9d5'),wheels=[dict(rim='rear-wheel',tire='rear-tire',hub='rear-hub',centre=[185,854],radius=67,spinHubOnly=True),dict(rim='front-wheel',tire='front-tire',hub='front-hub',centre=[501,854],radius=63,spinHubOnly=True)]),
source=dict(title='Красная машинка — сегодняшнее видео владельца на Google Drive',url='https://drive.google.com/file/d/1_LLjdwV3MISLD2n94MyBh9flXcxbGhrb/view?usp=drivesdk',duration=43.924646,uploadedAt='2026-12-04T07:10:18.506Z',frameSize=[720,1280],note='Сохранено построение: горизонтальная и вертикальная линии становятся границами окон и дверей, затем два колеса, боковая стойка окна, низ кузова, задняя стенка, крыша и лобовое стекло одним непрерывным штрихом от заднего нижнего угла до начала капота; затем капот и детали. Белые стёкла остаются бумагой; светлые красные рамки тем же красным без нажима, добавлены тонкие понятные внутренние контуры. Колёса серые, серединки чёрные, фары и простая полоска земли жёлтые. Блоки раскраски сгруппированы по четырём обычным карандашам. Для кузова выбран насыщенный красный #ed1c24. Проверены все контуры: один путь на каждую физически непрерывную линию; отдельные шаги только в настоящих стыках и углах. Блики, ручки, фары, центры колёс и рамки сгруппированы по деталям без искусственных разрывов внутри линий.'))
(BASE/'lessons/red_toy_car.json').write_text(json.dumps(lesson,ensure_ascii=False,indent=2)+'\n')
print('Built red toy car:',len(steps),'steps')
