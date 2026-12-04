"""Mountain cabin: teach construction and repeated movements, not a tracing order.

Every outline is visible when introduced. No masks anticipate future objects.
Shared edges are drawn once. Background ridges end on existing foreground edges.
"""
import json
from pathlib import Path
from geometry import at,section,reverse,Path as CurvePath
BASE=Path(__file__).resolve().parents[1]
P=json.loads((BASE/'pencils.json').read_text()); steps=[]
def xy(p):return ' '.join(f'{v:.4f}' for v in p)
def chain(cs):return 'M'+xy(cs[0][0])+' '+ ' '.join('C'+' '.join(xy(p) for p in c[1:]) for c in cs)
def line(a,b):return (a,tuple(a[i]+(b[i]-a[i])/3 for i in (0,1)),tuple(a[i]+2*(b[i]-a[i])/3 for i in (0,1)),b)
def stroke(title,paths,part):steps.append(dict(kind='stroke',title=title,paths=paths,tool='black',part=part))
def color(title,regions,tool,part,opacity=1,background=False):
    steps.append(dict(kind='color',title=title,regions=[dict(d=d,**kw) for d,kw in regions],d=regions[0][0],fill=P[tool]['color'],tool=tool,part=part,opacity=opacity,**({'background':True} if background else {})))
def item(d,**kw):return (d,kw)
def root_x(c,x):
    lo,hi=0.,1.
    for _ in range(45):
        t=(lo+hi)/2
        if at(c,t)[0]<x:lo=t
        else:hi=t
    return (lo+hi)/2
# One shared front gable, one U for the walls, and a three-sided side roof.
gable='M430 760 L507 648 L586 750'
roof='M507 648 L350 648 L270 760 L430 760 Z'
front='M430 760 L507 648 L586 750 L586 866 L430 891 Z'
side='M270 760 L430 760 L430 891 L270 866 Z'
door='M482 882.6667 L482 792 Q482 780 494 780 L517 780 Q528 780 528 792 L528 875.2949 Z'
front_window='M492 705 L518 705 L518 737 L492 737 Z'
side_window='M323 790 L360 790 L360 827 L323 827 Z'
chimney='M369 648 L369 535 L392 535 L392 648 Z'
# Rest shape is the same helix used by the existing house animation, turned
# towards the sky. Identical samples prevent a first-frame change of outline.
import math
smoke_origin=(379,505);helix=dict(pitch=11,radiusX=24,radiusY=18,turns=3,angle=75)
def smoke_sample(u):
    p=helix['pitch'];rx=helix['radiusX'];ry=helix['radiusY'];a=math.radians(helix['angle']);co,si=math.cos(a),math.sin(a)
    x=-p*u+rx*math.sin(u);y=-ry+ry*math.cos(u)
    tx=-p+rx*math.cos(u);ty=-ry*math.sin(u)
    return ((379+x*co-y*si,505+x*si+y*co),(tx*co-ty*si,tx*si+ty*co))
smoke_curves=[];count=36;du=6*math.pi/count
for i in range(count):
    a,ta=smoke_sample(i*du);b,tb=smoke_sample((i+1)*du)
    smoke_curves.append((a,tuple(a[j]+ta[j]*du/3 for j in (0,1)),tuple(b[j]-tb[j]*du/3 for j in (0,1)),b))
smoke=chain(smoke_curves)
stroke('Передняя крыша — две наклонные стороны, как крыша у домика',[gable],'front-gable')
stroke('От концов крыши опускаем стены и соединяем их снизу',['M430 760 L430 891 L586 866 L586 750'],'front-wall')
stroke('Боковой скат — три стороны до готового угла крыши',['M507 648 L350 648 L270 760 L430 760'],'side-roof')
stroke('Боковая стенка — вниз и к нижнему углу домика',['M270 760 L270 866 L430 891'],'side-wall')
stroke('Дверь — от пола вверх, через верх и обратно к полу',[door[:-2],dict(d='M516 828 L520 828',strokeWidth=3)],'door')
stroke('Квадратное окошко под крышей',[front_window],'front-window')
stroke('Прямоугольное окно на боковой стене',[side_window],'side-window')
stroke('Делим боковое окно пополам',['M341 790 L341 827'],'window-divider')
stroke('Труба — от крыши вверх, поперёк и вниз к крыше',['M369 648 L369 535 L392 535 L392 648'],'chimney')
stroke('Дым — одна плавная линия с завитками',[smoke],'smoke')
# The ground is drawn before the trees. Their trunks later end ON this curve.
hill_c=((586,866),(748,863),(951,917),(1150,960))
hill=chain([hill_c]);left_hill='M270 866 Q190 890 116 918'
stroke('Земля слева — плавно от нижнего угла домика',[left_hill],'left-hill')
stroke('Земля справа — одна спокойная дуга от домика',[hill],'right-hill')
right_bank='M528 875.2949 C642 872 711 896 636 925 C548 958 552 980 649 1008 Q696 1021 709 1031'
left_bank='M482 882.6667 C554 883 604 890 565 905 C500 930 454 962 497 994 C529 1017 633 1051 709 1031'
road=right_bank+' C633 1051 529 1017 497 994 C454 962 500 930 565 905 C604 890 554 883 482 882.6667 Z'
stroke('Правая сторона дорожки — плавно от правого края двери',[right_bank],'road-right')
stroke('Левая сторона — от левого края двери к концу первой линии',[left_bank],'road-left')
# Crown sides descend from the SAME tip. Each is a single repeated movement;
# no internal contours or tiny islands. The first fir teaches the movement.
def tree(x,top,bottom,width,tiers,on_hill=False):
    end=top+(bottom-top)*.80;dy=(end-top)/tiers
    def half(sign):
        cs=[];p=(x,top)
        for i in range(tiers):
            y=top+(i+1)*dy;w=width/2*(.50+.50*(i+1)/tiers)
            tip=(x+sign*w,y-7)
            cs.append((p,(x+sign*width*.09,y-dy*.48),(x+sign*w*.78,y-11),tip))
            inner=(x+sign*(6 if i==tiers-1 else width*.09),y if i==tiers-1 else y-9)
            cs.append((tip,(x+sign*w*.80,y+7),(x+sign*w*.25,y+3),inner));p=inner
        return cs
    left,right=half(-1),half(1)
    crown=chain(left)+' L'+xy(right[-1][-1])+' '+ ' '.join('C'+' '.join(xy(p) for p in c[1:]) for c in reverse(right))+' Z'
    left_d=chain(left);right_d=chain(right)+' L'+xy(left[-1][-1])
    if on_hill:
        tl,tr=root_x(hill_c,x-6),root_x(hill_c,x+6);bl,br=at(hill_c,tl),at(hill_c,tr)
        stem='M'+xy((x-6,end))+' L'+xy(bl)+' '+ ' '.join('C'+' '.join(xy(p) for p in c[1:]) for c in [section(hill_c,tl,tr)])+' L'+xy((x+6,end))+' Z'
        trunk_strokes=['M'+xy((x-6,end))+' L'+xy(bl),'M'+xy((x+6,end))+' L'+xy(br)]
    else:
        stem=f'M{x-6} {end} L{x-6} {bottom} L{x+6} {bottom} L{x+6} {end} Z'
        trunk_strokes=[f'M{x-6} {end} L{x-6} {bottom} L{x+6} {bottom} L{x+6} {end}']
    return dict(crown=crown,stem=stem,left=left,right=right,left_d=left_d,right_d=right_d,trunk_strokes=trunk_strokes,end=end)
trees=[tree(110,575,918,145,4)]+[tree(x,top,at(hill_c,root_x(hill_c,x))[1],w,n,True) for x,top,w,n in [(779,775,65,3),(891,727,80,3),(989,850,50,3),(1100,675,96,4)]]
stroke('Большая ёлка: левая сторона — ветки сверху вниз',[trees[0]['left_d']],'pine-0')
stroke('Большая ёлка: правая сторона тем же движением от верхушки',[trees[0]['right_d']],'pine-0')
stroke('Большая ёлка: короткий ствол под кроной',trees[0]['trunk_strokes'],'pine-0')
for i,t in enumerate(trees[1:],1):
    stroke(f'Ёлочка {i} справа: две стороны кроны от одной верхушки',[t['left_d'],t['right_d']],f'pine-{i}')
    stroke(f'Ёлочка {i}: ствол опускается до готовой линии земли',t['trunk_strokes'],f'pine-{i}')
bush='M165 954 Q152 931 178 920 C171 894 199 881 218 898 Q244 880 251 911 C277 913 280 946 261 957 Q215 969 165 954 Z'
stroke('Куст — цепочка округлых дуг и плавный низ',[bush],'bush')
stroke('Два маленьких пучка травы',[dict(d=d,strokeWidth=2) for d in ['M201 945 Q192 929 192 923','M201 945 L204 921','M201 945 Q209 934 215 932','M683 872 Q673 851 671 845','M683 872 L686 839','M683 872 Q690 853 698 850']],'grass')
# Each mountain ridge is an UNMASKED whole stroke from one existing object to
# another. No line stops early for an object that has not been introduced.
right_up=((586,804),(680,760),(835,570),(873,573))
right_down=((873,573),(930,552),(1000,639),trees[4]['left'][0][-1])
right_ridge=[right_up,right_down];join_t=.75;join=at(right_up,join_t)
central=[((420,648),(479,537),(557,442),(607,398)),((607,398),(636,370),(654,395),(681,426)),((681,426),(728,481),(771,553),join)]
left_start=trees[0]['right'][0][-1]
left_ridge=[(left_start,(211,617),(258,553),(285,546)),((285,546),(310,537),(334,590),(365,648))]
stroke('Правая гора — от стены домика через вершину к готовой ёлке',[chain(right_ridge)],'right-mountain')
stroke('Высокая гора — от крыши через вершину к склону правой горы',[chain(central)],'central-mountain')
stroke('Левая гора — от готовой ёлки через вершину к крыше',[chain(left_ridge)],'left-mountain')
cp=CurvePath(central);sa,sb=cp.nearest((512,498)),cp.nearest((750,531));a,b=cp.point(sa),cp.point(sb)
snowline='M'+xy(a)+' Q530 520 552 502 Q556 525 566 525 C586 526 601 497 617 488 C636 513 638 539 655 545 C670 550 680 525 689 530 Q718 562 730 546 Q741 531 '+xy(b)
stroke('Снежная шапка — одна волнистая линия от склона до склона',[snowline],'snow-cap')
cloud_top='M923 453 C898 454 907 423 928 413 Q946 404 965 417 C959 384 983 353 1011 355 C1039 352 1058 378 1058 409 C1081 386 1111 392 1112 431 C1131 419 1152 436 1144 449 Q1140 459 1122 456'
cloud=cloud_top+' L923 453 Z'
stroke('Облако — округлые бугорки одним движением',[cloud_top],'cloud')
stroke('Замыкаем облако снизу',['M1122 456 L923 453'],'cloud')
# Grey regions are bounded entirely by lines the child has already drawn.
# No imaginary low edge of a mountain and no paint on unoutlined background.
central_gray=snowline+' '+ ' '.join('C'+' '.join(xy(p) for p in c[1:]) for c in cp.sub(sb,len(central)))+' '+ ' '.join('C'+' '.join(xy(p) for p in c[1:]) for c in reverse([section(right_up,0,join_t)]))+' L586 750 L507 648 L420 648 '+ ' '.join('C'+' '.join(xy(p) for p in c[1:]) for c in cp.sub(0,sa))+' Z'
# Left mountain follows the existing house, ground, trunk and crown edges.
left_gray=chain(left_ridge)+' L350 648 L270 760 L270 866 Q190 890 116 918 L116 '+str(trees[0]['end'])+' '+ ' '.join('C'+' '.join(xy(p) for p in c[1:]) for c in reverse(trees[0]['right'][1:]))+' Z'
# Right mountain follows the existing right fir and ground to the house.
t=trees[4];base=at(hill_c,root_x(hill_c,1094));right_gray=chain(right_ridge)+' '+ ' '.join('C'+' '.join(xy(p) for p in c[1:]) for c in t['left'][1:])+' L'+xy(base)+' '+ ' '.join('C'+' '.join(xy(p) for p in c[1:]) for c in reverse([section(hill_c,0,root_x(hill_c,1094))]))+' L586 804 Z'
small_holes=' '.join(t['crown']+' '+t['stem'] for t in trees[1:4])
color('Облако — голубым',[item(cloud)],'light_blue','cloud')
color('Два окна — голубым',[item(front_window),item(side_window)],'light_blue','windows')
color('Передняя стенка — оранжевым, обходим дверь и окно',[item(front+' '+door+' '+front_window,clip=front)],'orange','front-wall')
color('Дорожка — тем же оранжевым',[item(road)],'orange','road')
color('Боковая стенка — жёлтым, окно не закрашиваем',[item(side+' '+side_window,clip=side)],'yellow','side-wall')
color('Крыша — красным',[item(roof)],'bright_red','roof-color')
color('Горы — серым, как графитовым карандашом; снежную шапку оставляем белой',[item(left_gray),item(central_gray),item(right_gray+' '+small_holes,clip=right_gray)],'gray','mountains',1,True)
color('Труба и дверь — коричневым',[item(chimney),item(door)],'brown','wood')
color('Пять коротких стволов — коричневым',[item(t['stem'],part=f'pine-{i}') for i,t in enumerate(trees)],'brown','trunks')
color('Кроны всех пяти ёлок — зелёным',[item(t['crown'],part=f'pine-{i}') for i,t in enumerate(trees)],'green','trees')
color('Куст — зелёным',[item(bush)],'green','bush')
# Repair the fixed mountain behind the moving silhouettes. White moving paper
# beneath transparent pencil hatching keeps each fir's original colour intact.
backdrop=[dict(d=t['crown']+' '+t['stem'],fill=P['gray']['color']) for t in trees[1:4]]
for i,ridge,which in [(0,left_ridge,0),(4,right_ridge,-1)]:
    c=ridge[which];p=c[0] if i==0 else c[-1];control=c[1] if i==0 else c[-2]
    slope=(p[1]-control[1])/(p[0]-control[0]);x0,x1=p[0]-180,p[0]+180
    clip=f'M{x0} {p[1]+slope*(x0-p[0])} L{x1} {p[1]+slope*(x1-p[0])} L{x1} 1100 L{x0} 1100 Z'
    backdrop.append(dict(d=trees[i]['crown']+' '+trees[i]['stem'],clip=clip,fill=P['gray']['color']))
    dx=-22 if i==0 else 22
    backdrop.append(dict(d='M'+xy(p)+' L'+xy((p[0]+dx,p[1]+slope*dx)),fill='none',stroke='#26352d'))
finale=dict(type='house-evening',smoke=dict(part='smoke',origin=list(smoke_origin),helix=helix),windows=[],duration=6.8,
    trees=[dict(part=f'pine-{i}',root=(918 if i==0 else at(hill_c,root_x(hill_c,[110,779,891,989,1100][i]))[1]),amplitude=.038,phase=i*.65,silhouette=t['crown']+' '+t['stem']) for i,t in enumerate(trees)],cloud=dict(part='cloud',distance=-65),backdrop=backdrop)

for step in steps:
    if step['part'] in ['left-mountain','right-mountain','central-mountain','snow-cap'] and step['kind']=='stroke':step['background']=True

lesson=dict(id='mountain_cabin',title='Домик в горах',viewBox='-15 260 1190 825',paperOrientation='landscape',stepOrder='authored',progressRevision=3,finale=finale,palette=['black','light_blue','orange','yellow','bright_red','gray','brown','green'],steps=steps,source=dict(title='Домик в горах — статичный рисунок владельца',note='Учебная переработка: дом строится от переднего фронтона и стен, боковой скат присоединяется тремя новыми сторонами; общие грани не обводятся повторно. Дверь и труба опираются на готовые линии. Дорожка — два отдельных S-образных края. Первая ёлка разбирается на левую сторону, правую сторону и ствол; четыре следующие повторяют тот же приём. Горы рисуются после объектов, к которым примыкают, целыми видимыми линиями без скрывающих масок. Упрощены кроны, убраны декоративные доски; куст перенесён ниже, чтобы не обрывать стены и не требовать стирать линии. Сохранены три горы и пять ёлок. Голубой, оранжевый, жёлтый, красный, серый, коричневый, зелёный и чёрный. Горы насыщенно-серые, как графитовый карандаш, со снежной шапкой; дверь, труба и стволы коричневые. Все заливки непрозрачные, ослаблять нажим не требуется; снег остаётся белой бумагой.'))
(BASE/'lessons/mountain_cabin.json').write_text(json.dumps(lesson,ensure_ascii=False,indent=2)+'\n')
print('Built teaching revision:',len(steps),'steps; no masked outlines')
