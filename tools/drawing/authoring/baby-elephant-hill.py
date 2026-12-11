"""Seated baby elephant from the owner's 18-second video (10 December 2026).

Build recognisable parts, using existing contours as their boundaries. New
lines start and finish on an existing form instead of crossing it to close.
Review draft: no publication until the owner has checked the steps.
"""
import json,math
from pathlib import Path
from geometry import Path as CurvedPath, reverse, section, at, oval
BASE=Path(__file__).resolve().parents[1]
P=json.loads((BASE/'pencils.json').read_text());steps=[]
def xy(p):return ' '.join(f'{v:.4f}' for v in p)
def chain(cs,closed=False):return 'M'+xy(cs[0][0])+' '+' '.join('C'+' '.join(xy(p) for p in c[1:]) for c in cs)+(' Z' if closed else '')
def cs_tail(cs):return ' '+' '.join('C'+' '.join(xy(p) for p in c[1:]) for c in cs)
def line(a,b):return (a,tuple(a[i]+(b[i]-a[i])/3 for i in (0,1)),tuple(a[i]+2*(b[i]-a[i])/3 for i in (0,1)),b)
def stroke(title,paths,part,time=None,background=False):
 s=dict(kind='stroke',title=title,paths=paths,tool='black',part=part)
 if time is not None:s['sourceTime']=time
 if background:s['background']=True
 steps.append(s)
def color(title,regions,tool,part,background=False):
 steps.append(dict(kind='color',title=title,d=regions[0]['d'],regions=regions,tool=tool,fill=P[tool]['color'],part=part,opacity=1,**({'background':True} if background else {})))
def region(d,**kw):return dict(d=d,**kw)

head=[((321,711),(273,711),(248,683),(248,638)),((248,638),(243,597),(249,553),(278,531)),((278,531),(317,497),(378,494),(425,529)),((425,529),(453,555),(460,590),(459,626)),((459,626),(458,672),(434,703),(386,711))]
h=CurvedPath(head);lu=h.nearest((278,700));ru=h.nearest((428,695));left_neck=h.point(lu);right_neck=h.point(ru)
left_ear=[(h.point(2),(221,489),(167,522),(148,566)),((148,566),(129,604),(149,640),(174,684)),((174,684),(191,714),(192,734),(220,734)),((220,734),(249,735),(268,721),left_neck)]
right_ear=[(h.point(3),(471,486),(509,500),(540,532)),((540,532),(578,566),(570,606),(546,647)),((546,647),(521,682),(511,723),(492,731)),((492,731),(468,747),(445,716),right_neck)]
left_ear_shape=chain(left_ear)+cs_tail(h.sub(lu,2))+' Z'
right_ear_shape=chain(right_ear)+cs_tail(reverse(h.sub(3,ru)))+' Z'
# One open inner-ear arc, anchored at two points of the existing head.
# The pink area is enclosed by that arc AND the already drawn head edge.
left_inner_start,left_inner_end=1.65,.6
right_inner_start,right_inner_end=3.3,4.65
left_inner_cs=[(h.point(left_inner_start),(210,531),(161,562),(178,615)),((178,615),(190,658),(211,718),h.point(left_inner_end))]
right_inner_cs=[(h.point(right_inner_start),(490,521),(539,551),(530,601)),((530,601),(519,652),(500,713),h.point(right_inner_end))]
left_inner_arc=chain(left_inner_cs);right_inner_arc=chain(right_inner_cs)
left_inner=left_inner_arc+cs_tail(h.sub(left_inner_end,left_inner_start))+' Z'
right_inner=right_inner_arc+cs_tail(reverse(h.sub(right_inner_start,right_inner_end)))+' Z'

trunk_left_root=((325,680),(321,690),(320,701),(321,711))
trunk_left=((321,711),(327,751),(369,790),(420,782))
trunk_tip=((420,782),(430,780),(434,762),(424,757))
trunk_right=((424,757),(389,757),(381,736),(386,711))
trunk_right_root=((386,711),(389,697),(391,684),(393,672))
face=chain(head)+cs_tail(reverse([trunk_left,trunk_tip,trunk_right]))+' Z'
eyes=[chain(oval(298,627,17,23),True),chain(oval(412,626,17,23),True)]
highlights=[chain(oval(303,617,5.5,6.5),True),chain(oval(417,616,5.5,6.5),True)]
nostril=chain(oval(420,769,3.8,7.2),True)
stroke('Голова — от одной стороны хобота вокруг к другой стороне',[chain(head)],'head',0)
stroke('Левое ухо — одна дуга от головы и обратно к голове',[chain(left_ear)],'left-ear',2)
stroke('Правое ухо — такая же дуга между точками на голове',[chain(right_ear)],'right-ear',1)
stroke('Внутри ушей — по одной плавной дуге с концами на голове',[dict(d=left_inner_arc,strokeWidth=2),dict(d=right_inner_arc,strokeWidth=2)],'inner-ears',16)
stroke('Хобот — плавно вниз, загибаем вправо и возвращаемся вверх',[chain([trunk_left_root,trunk_left,trunk_tip,trunk_right,trunk_right_root])],'trunk',4)
stroke('Маленькое отверстие на кончике хобота',[nostril],'nostril',5)
stroke('Складочки хобота — короткие округлые штрихи',[dict(d=d,strokeWidth=2) for d in ['M346 676 Q357 669 367 677','M346 692 Q358 686 367 693','M349 710 Q360 704 369 711','M355 728 Q366 722 373 728','M367 747 Q375 740 381 744','M386 762 L392 758','M403 774 L408 769']],'trunk-wrinkles',5.5)
stroke('Два овальных глаза',[dict(d=d,part=part) for d,part in zip(eyes,['left-eye','right-eye'])],'eyes',6)
color('Глаза — чёрным, по одному маленькому белому блику оставляем',[region(d+' '+shine,part=part,clip=d) for d,shine,part in zip(eyes,highlights,['left-eye','right-eye'])],'black','eyes')
stroke('Две короткие брови',['M294 570 Q306 562 317 570','M398 573 Q410 565 422 573'],'eyebrows',9)
# Shared edges for the V, separate front feet and later torso sides.
left_body=[(left_neck,(255,734),(228,773),(233,804)),((233,804),(232,824),(241,843),(256,851))]
right_body=[(right_neck,(451,729),(477,764),(480,797)),((480,797),(486,818),(472,841),(456,851))]
ll=((256,851),(259,883),(260,913),(262,934));rr=((456,851),(453,884),(452,914),(450,936))
left_sole=((262,934),(287,945),(336,945),(359,936));right_sole=((359,936),(388,944),(423,944),(450,936))
left_top=((251,800),(253,817),(255,834),(256,851));right_top=((461,805),(459,821),(458,836),(456,851))
middle_left=((335,813),(346,845),(353,888),(359,936));middle_right=((381,815),(369,855),(365,898),(359,936))
body_outline=left_body+[ll,left_sole,right_sole]+reverse([rr])+reverse(right_body)
body_shape=chain(body_outline)+cs_tail(h.sub(ru,5))+cs_tail(reverse([trunk_left,trunk_tip,trunk_right]))+cs_tail(h.sub(0,lu))+' Z'
# The V supplies the existing inner edges of both front feet. Each new
# foot stroke adds only its sole and outer side, starting on that V.
stroke('Буква V под хоботом — две внутренние стороны передних лап',[chain([middle_left]+reverse([middle_right]))],'front-leg-guide')
stroke('Левая передняя лапка — от низа V влево и вверх',[chain(reverse([left_top,ll,left_sole]))],'left-front-leg')
stroke('Правая передняя лапка — от низа V вправо и вверх',[chain([right_sole]+reverse([right_top,rr]))],'right-front-leg')
# The torso is built AFTER the feet: each side joins a real point on the
# outer foot edge to a real point on the already drawn head.
stroke('Левая сторона туловища — от наружного края лапки к голове',[chain(reverse(left_body))],'left-body')
stroke('Правая сторона туловища — от наружного края лапки к голове',[chain(reverse(right_body))],'right-body')

left_hind=[((233,804),(188,816),(172,834),(180,878)),((180,878),(182,902),(194,929),(215,938)),((215,938),(228,941),(250,937),(262,934))]
right_hind=[((480,797),(520,810),(542,828),(524,871)),((524,871),(518,895),(508,924),(496,931)),((496,931),(480,937),(463,937),(450,936))]
left_hind_shape=chain(left_hind)+cs_tail(reverse([left_body[1],ll]))+' Z'
right_hind_shape=chain(right_hind)+cs_tail(reverse([rr]))+cs_tail(reverse([right_body[1]]))+' Z'
stroke('Задняя левая лапка — дуга от туловища до передней лапки',[chain(left_hind)],'left-hind-leg',14)
stroke('Задняя правая лапка — дуга от туловища до передней лапки',[chain(right_hind)],'right-hind-leg',14.5)
# Nail arcs share the already drawn curved soles. Their white regions have
# exact lower boundaries rather than floating circles or unoutlined white spots.
def nails(c,count):
 arcs=[];shapes=[]
 for i in range(count):
  lo=(i+.05)/count;hi=(i+.95)/count;a,b=at(c,lo),at(c,hi);dx=b[0]-a[0]
  arc=(a,(a[0]+dx*.12,a[1]-14),(b[0]-dx*.12,b[1]-14),b)
  arcs.append(chain([arc]));shapes.append(chain([arc])+cs_tail(reverse([section(c,lo,hi)]))+' Z')
 return arcs,shapes
lf_arcs,lf_nails=nails(left_sole,4);rf_arcs,rf_nails=nails(right_sole,4)
lh_arcs,lh_nails=nails(left_hind[-1],3);rh_arcs,rh_nails=nails(right_hind[-1],3)
stroke('Пальчики на всех четырёх лапках — повторяем маленькие дуги',[dict(d=d,strokeWidth=2) for d in lf_arcs+rf_arcs+lh_arcs+rh_arcs],'toes',11.5)
# Tail is added only after the body and hind legs, as in the source.
tail_a=(right_body[0][-1],(504,782),(522,766),(534,749))
tail_attach=at(right_body[1],.13)
tail_b=(tail_attach,(507,788),(528,771),(540,753))
tail_shape=chain([tail_a])+ ' L540 753'+cs_tail(reverse([tail_b]))+' Z'
tuft='M534 749 C531 730 548 714 574 707 C574 727 561 749 540 753 Z'
stroke('Хвостик — отдельная тонкая замкнутая форма',[tail_shape],'tail',17)
stroke('Кисточка хвоста — маленький листик',[tuft],'tail-tuft',17.5)
color('Кисточка хвоста и ноздря — чёрным',[region(tuft,part='tail-tuft'),region(nostril,part='nostril')],'black','black-details')
# The foreground lawn ends exactly on the existing soles, so neither the
# drawing sequence nor the final image needs hidden strokes or erasing.
grass_outer=[((200,928),(130,940),(60,978),(50,1025)),((50,1025),(40,1095),(680,1095),(670,1025)),((670,1025),(660,978),(580,943),(496,931))]
# Connect at a point on the visible left hind foot instead of inventing an edge.
gu=CurvedPath(left_hind).nearest((200,928));grass_outer[0]=(CurvedPath(left_hind).point(gu),*grass_outer[0][1:])
grass=chain(grass_outer)+cs_tail([right_hind[-1]])+cs_tail(reverse([left_sole,right_sole]))+cs_tail(reverse(CurvedPath(left_hind).sub(gu,3)))+' Z'
stroke('Горка — от одной задней лапки к другой, слонёнка не пересекаем',[chain(grass_outer)],'lawn',background=True)
# A larger smiling sun at upper right. Its closed, rounded rays are simple
# repeated shapes, each large enough to colour with an ordinary pencil.
sx,sy=620,430
sun=chain(oval(sx,sy,50,50),True)
stroke('Большое солнышко справа — круг',[sun],'sun')
rays=[]
for i in range(8):
 a=i*math.pi/4;u=(math.cos(a),math.sin(a));v=(-u[1],u[0])
 def point(r,w):return (sx+r*u[0]+w*v[0],sy+r*u[1]+w*v[1])
 d='M'+xy(point(64,5))+' L'+xy(point(77,5))+' Q'+xy(point(82,5))+' '+xy(point(82,0))+' Q'+xy(point(82,-5))+' '+xy(point(77,-5))+' L'+xy(point(64,-5))+' Q'+xy(point(59,-5))+' '+xy(point(59,0))+' Q'+xy(point(59,5))+' '+xy(point(64,5))+' Z'
 rays.append(d)
stroke('Восемь округлых лучиков вокруг солнца',[dict(d=d,strokeWidth=2.5) for d in rays],'sun-rays')
sun_eyes=[chain(oval(602,419,3.2,5),True),chain(oval(638,419,3.2,5),True)]
stroke('Солнышко улыбается — глазки и плавная улыбка',[*[dict(d=d,fill=P['black']['color'],strokeWidth=1.5) for d in sun_eyes],'M601 443 Q620 463 639 443'],'sun-face')
# All colours use their real pencil shade at full opacity.
color('Голова и хобот — серым, глаза не закрашиваем',[region(face+' '+' '.join(eyes),clip=face,part='head')],'gray','head')
color('Оба уха снаружи — серым, внутренние части оставляем',[region(left_ear_shape+' '+left_inner,clip=left_ear_shape,part='left-ear'),region(right_ear_shape+' '+right_inner,clip=right_ear_shape,part='right-ear')],'gray','ears')
color('Туловище и лапки — серым, пальчики оставляем белыми',[region(body_shape+' '+' '.join(lf_nails+rf_nails),clip=body_shape,part='body'),region(left_hind_shape+' '+' '.join(lh_nails),clip=left_hind_shape,part='left-hind-leg'),region(right_hind_shape+' '+' '.join(rh_nails),clip=right_hind_shape,part='right-hind-leg')],'gray','body')
color('Тонкий хвостик — тем же серым',[region(tail_shape,part='tail')],'gray','tail')
color('Внутри ушек — розовым',[region(left_inner,part='left-ear-inner',clip=left_ear_shape),region(right_inner,part='right-ear-inner',clip=right_ear_shape)],'pink','inner-ears')
color('Солнышко — жёлтым',[region(sun+' '+' '.join(sun_eyes),part='sun',clip=sun)],'yellow','sun')
color('Все восемь лучиков — оранжевым',[region(d,part='sun-rays') for d in rays],'orange','sun-rays')
color('Вся горка — зелёным',[region(grass)],'green','lawn',True)
# Teaching order approved by the owner: first the trunk sets the size,
# then the head, V, separate feet, torso sides and hind legs. Small details
# follow the major forms; toenails are the very last outline step.
order=[('stroke',p) for p in ['trunk','head','front-leg-guide','left-front-leg','right-front-leg','left-body','right-body','left-hind-leg','right-hind-leg','tail','tail-tuft','left-ear','right-ear','inner-ears','nostril','trunk-wrinkles','eyes']]
order += [('color','eyes'),('stroke','eyebrows'),('color','black-details')]
order += [('stroke',p) for p in ['lawn','sun','sun-rays','sun-face','toes']]
order += [('color',p) for p in ['head','ears','body','tail','inner-ears','sun','sun-rays','lawn']]
lookup={(step['kind'],step['part']):step for step in steps}
assert len(order)==len(steps)==len(lookup)
steps=[lookup[key] for key in order]

# The bend begins just below both head attachments. The full horizontal seam
# stays still, while the lower trunk swings together with folds and nostril.
def root_y(c,y):
 lo,hi=0.,1.;inc=c[-1][1]>c[0][1]
 for _ in range(45):
  t=(lo+hi)/2
  if (at(c,t)[1]<y)==inc:lo=t
  else:hi=t
 return (lo+hi)/2
trunk_hinge=714
lower_trunk=chain([section(trunk_left,root_y(trunk_left,trunk_hinge),1),trunk_tip,section(trunk_right,0,root_y(trunk_right,trunk_hinge))],True)
finale=dict(type='elephant-play',duration=6.4,
 trunk=dict(headPart='head',bodyPart='body',parts=['trunk','trunk-wrinkles','nostril'],root=trunk_hinge,lowerShape=lower_trunk,textureOffset=95,amplitude=.3),
 tail=dict(parts=['tail','tail-tuft'],root=488,amplitude=.25),sun=dict(part='sun-rays',centre=[sx,sy]))

lesson=dict(id='baby_elephant_hill',title='Слонёнок на горке',viewBox='0 320 720 800',paperOrientation='portrait',stepOrder='authored',progressRevision=5,finale=finale,palette=['black','gray','pink','yellow','orange','green'],steps=steps,source=dict(title='Сидящий слонёнок — видео владельца от 10 декабря 2026',duration=18.319138,frameSize=[720,1280],note='Сохранены посадка, большие уши, загнутый вправо хобот, четыре лапки с белыми пальчиками и хвост с кисточкой. Учебная последовательность согласована владельцем: хобот; разомкнутая круговая линия головы от одной стороны хобота к другой; V под хоботом; левая и правая передние лапки от низа V; левая и правая боковые линии туловища от наружной линии лапки к голове; задние лапки от боков туловища до готовых передних лап; хвост; уши и детали лица. Коготки — последний шаг контура перед раскрашиванием. Новые штрихи опираются на уже готовые линии. Ни вспомогательных замыканий, ни пересечений, которые нужно скрывать при раскрашивании, нет. По одному понятному блику в глазу. Внутри каждого уха одна простая открытая дуга с двумя концами на голове; розовая область ограничена этой дугой и готовым контуром головы. Слонёнок и широкая плавная зелёная горка расположены по центру; справа сверху крупное улыбающееся солнце с округлыми оранжевыми лучиками. Вода и цветок убраны по просьбе владельца. Все цвета насыщенные, ослаблять нажим не требуется. Макет для проверки до публикации.'))
(BASE/'lessons/baby_elephant_hill.json').write_text(json.dumps(lesson,ensure_ascii=False,indent=2)+'\n')
print('Built baby elephant:',len(steps),'steps')
