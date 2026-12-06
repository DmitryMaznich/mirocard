"""Left-facing cartoon shark, faithfully following the owner's six-panel sheet.

Shared cubic boundaries keep teeth, fins and colour regions on their outlines.
Seven ordinary pencils; the muzzle, belly, teeth and stones remain white paper.
Published paper lesson with stationary seabed scenery and a finite swim finale.
"""
import json, math
from pathlib import Path
from geometry import at, section
BASE=Path(__file__).resolve().parents[1]
P=json.loads((BASE/'pencils.json').read_text()); steps=[]
def xy(p):return ' '.join(f'{v:.5f}' for v in p)
def curve(c):return 'C'+' '.join(xy(p) for p in c[1:])
def path(cs,closed=False):return 'M'+xy(cs[0][0])+' '+' '.join(curve(c) for c in cs)+(' Z' if closed else '')
def rev(cs):return [tuple(reversed(c)) for c in reversed(cs)]
def stroke(title,paths,part,background=False):steps.append(dict(kind='stroke',title=title,paths=paths,tool='black',part=part,**({'background':True} if background else {})))
def colour(title,d,tool,part,regions=None,background=False):
    s=dict(kind='color',title=title,d=d,tool=tool,fill=P[tool]['color'],part=part,**({'background':True} if background else {}))
    if regions:s['regions']=regions
    steps.append(s)
def oval(x,y,rx,ry):
    k=.55228475
    return path([((x+rx,y),(x+rx,y+k*ry),(x+k*rx,y+ry),(x,y+ry)),((x,y+ry),(x-k*rx,y+ry),(x-rx,y+k*ry),(x-rx,y)),((x-rx,y),(x-rx,y-k*ry),(x-k*rx,y-ry),(x,y-ry)),((x,y-ry),(x+k*rx,y-ry),(x+rx,y-k*ry),(x+rx,y))],True)

# First panel: a rounded upper lip and the separate curved lower jaw.
# The final upper contour extends this same short first line without a seam.
snout=[((112,155),(95,161),(96,245),(112,275)),((112,275),(154,296),(248,301),(314,280))]
lower=[((314,280),(319,331),(289,374),(239,378)),((239,378),(210,380),(189,374),(170,360))]
back=((112,155),(175,146),(437,222),(625,265))
first_back=section(back,0,.24)
# One uninterrupted lower outline, from the mouth to the tail.
belly=((170,360),(222,432),(406,444),(511,393))
rear_belly=[((650,308),(620,330),(592,349),(570,361)),((570,361),(548,373),(536,381),(511,393))]
tail=[((625,265),(640,206),(676,173),(724,161)),((724,161),(675,214),(669,295),(727,350)),((727,350),(690,351),(663,331),(650,308))]
# White muzzle/belly boundary, as in the final reference panel.
face=[((103,180),(165,161),(195,240),(255,250)),((255,250),(299,258),(310,266),(314,280)),((314,280),(332,322),(335,341),(367,350))]
side=((367,350),(434,362),(530,343),(650,308))

# Each fin's base is an exact section of the body boundary.
da,db=at(back,.50),at(back,.72)
dorsal_outer=[(da,(421,133),(454,121),(488,122)),((488,122),(455,157),(450,194),db)]
dorsal=path(dorsal_outer)+' '+curve(tuple(reversed(section(back,.50,.72))))+' Z'
fa,fb=at(side,.28),at(side,.61)
fin_outer=[(fa,(472,385),(527,404),(558,389)),((558,389),(570,383),(548,361),fb)]
fin=path(fin_outer)+' '+curve(tuple(reversed(section(side,.28,.61))))+' Z'
ra,rb=at(rear_belly[0],.35),at(rear_belly[0],.86)
rear_fin_outer=f'M{xy(ra)} Q630 347 617 353 L{xy(rb)}'
rear_fin=rear_fin_outer+' '+curve(tuple(reversed(section(rear_belly[0],.35,.86))))+' Z'
body=path([back,*tail,*rear_belly,*rev([belly]),*rev(lower),*rev(snout)],True)
# The boundary actually starts on the snout, not merely near it.
# Reuse the exact point and exterior curve down to that boundary.
face_start=at(snout[0],.36)
face[0]=(face_start,*face[0][1:])
blue_body=path([back,*tail,*rev([side]),*rev(face)])+' '+curve(tuple(reversed(section(snout[0],0,.36))))+' Z'

# Upper row: eight teeth, lower row: seven, all attached to the lip curve.
def teeth_on(c,spans,height,upper):
    lines=[];shapes=[]
    for a,b in spans:
        left,right,mid=at(c,a),at(c,b),at(c,(a+b)/2)
        dx,dy=right[0]-left[0],right[1]-left[1];length=math.hypot(dx,dy)
        nx,ny=(-dy/length,dx/length) if upper else (dy/length,-dx/length)
        tip=(mid[0]+nx*height,mid[1]+ny*height)
        lines.append('M'+xy(left)+' L'+xy(tip)+' L'+xy(right))
        shapes.append(path([section(c,a,b)])+' L'+xy(tip)+' Z')
    return lines,shapes
upper_lines,upper_teeth=teeth_on(snout[1],[(.07+i*.112,.07+(i+1)*.112) for i in range(8)],23,True)
low_l,low_s=teeth_on(tuple(reversed(lower[1])),[(i/3,(i+1)/3) for i in range(3)],18,False)
low_r,low_rs=teeth_on(tuple(reversed(lower[0])),[(i*.175,(i+1)*.175) for i in range(4)],20,False)
lower_lines=low_l+low_r;lower_teeth=low_s+low_rs
mouth=path([snout[1],*lower],True)
# Tongue is bounded by the actual lower lip, with a large easy-to-colour shape.
# Use exact intersections/endpoints instead of nearly matching joins.
tl=at(lower[1],.58);tr=at(lower[0],.51)
tongue_edge=(tl,(231,330),(278,320),tr)
tongue=path([tongue_edge])+' '+curve(section(lower[0],.51,1))+' '+curve(section(lower[1],0,.58))+' Z'
# Remove every white tooth from both pencil regions (evenodd); clip to mouth.
cutouts=' '.join(upper_teeth+lower_teeth)
# The pink throat is recessed: the front of the open mouth is white space,
# not a pink triangle connecting the two lips. Follow the curved inner edge
# in the reference, starting midway along the upper lip.
cavity_start=at(snout[1],.50);cavity_end=at(lower[1],.82)
cavity_edge=(cavity_start,(215,319),(208,344),cavity_end)
cavity=path([section(snout[1],.50,1),lower[0],section(lower[1],0,.82),tuple(reversed(cavity_edge))],True)
eye=oval(279,222,27,28);pupil=oval(281,226,16,18);glint=oval(276,219,5,5)

# Simple child-drawn scenery below the shark. No tiny grains or decorations.
sand='M86 526 C225 473 587 473 732 526 Q745 540 730 548 C546 561 270 561 94 548 Q78 543 86 526 Z'
stones=[
 'M176 509 C190 500 212 507 217 521 Q221 535 204 537 L178 536 C159 534 161 518 176 509 Z',
 'M553 516 C562 504 584 508 592 521 Q603 536 584 540 L556 538 C541 536 543 522 553 516 Z']
leaves=[
 'M126 535 C98 518 97 474 107 449 C127 466 137 507 126 535 Z',
 'M126 535 C132 500 152 485 172 482 C175 506 155 528 126 535 Z',
 'M680 536 C659 512 661 477 675 449 C691 477 696 511 680 536 Z',
 'M680 536 C688 501 711 483 731 482 C730 509 710 531 680 536 Z']
# A single rounded five-armed silhouette: no face, dots or internal details.
vertices=[]
for i in range(10):
    angle=-math.pi/2+i*math.pi/5;r=32 if i%2==0 else 15
    vertices.append((395+r*math.cos(angle),522+r*math.sin(angle)))
star=''
for i,pnt in enumerate(vertices):
    before,after=vertices[(i-1)%10],vertices[(i+1)%10]
    enter=tuple(pnt[j]+(before[j]-pnt[j])*.19 for j in (0,1))
    leave=tuple(pnt[j]+(after[j]-pnt[j])*.19 for j in (0,1))
    star+=('M' if i==0 else ' L')+xy(enter)+' Q'+xy(pnt)+' '+xy(leave)
star+=' Z'

stroke('Закруглённый нос и верхняя губа',[path([*rev([first_back]),*snout])],'snout')
stroke('Нижняя дуга открытой пасти',[path(lower)],'jaw')
stroke('Продолжаем длинную линию спины',[path([section(back,.24,1)])],'back')
stroke('Сплошная нижняя линия — от пасти до хвоста',[dict(d=path([belly,*rev(rear_belly)]))],'belly')
stroke('Хвост-полумесяц',[path(tail)],'tail')
stroke('Большой плавник на спине',[path(dorsal_outer)],'dorsal-fin')
stroke('Граница белой мордочки и брюшка',[dict(d=path([*face,side]),strokeWidth=2)],'white-border')
stroke('Большой боковой плавник',[path(fin_outer)],'side-fin')
# The fin covers the earlier belly line only after its outline is drawn.
stroke('Маленький дальний плавник',[rear_fin_outer],'rear-fin')
stroke('Один большой круглый глаз',[dict(d=eye,part='eye')],'eye')
stroke('Зрачок и один круглый блик',[dict(d=pupil,part='eye'),dict(d=glint,strokeWidth=1.6,part='eye')],'pupil')
stroke('Маленькая ноздря',['M152 221 Q149 209 158 211 M157 218 L157 221'],'nostril')
stroke('Все верхние зубы одним шагом',upper_lines,'upper-teeth')
stroke('Все нижние зубы одним шагом',lower_lines,'lower-teeth')
stroke('Тонкая дуга в глубине пасти',[dict(d=path([cavity_edge]),strokeWidth=1.6,occlusion=dict(afterStep=0,d=cutouts))],'mouth-inner-edge')
stroke('Дуга языка внутри пасти',[dict(d=path([tongue_edge]),strokeWidth=2)],'tongue')
stroke('Короткая складочка на языке',['M251 342 Q242 350 241 357'],'tongue-fold')
stroke('Простой песочный холмик под акулой',[dict(d=sand)],'seabed-sand',True)
stroke('Два округлых камешка',[dict(d=d,strokeWidth=2.5) for d in stones],'seabed-stones',True)
stroke('Две водоросли — по два широких листа',[dict(d=d,strokeWidth=2.5) for d in leaves],'seabed-leaves',True)
stroke('Морская звезда с пятью округлыми лучами',[dict(d=star,strokeWidth=2.5)],'seabed-star',True)
colour('Чёрный зрачок — один блик оставляем белым',pupil+' '+glint,'black','eye')
colour('Голубая спинка, мордочку и живот оставляем белыми',blue_body+' '+eye,'light_blue','body');steps[-1]['clip']=blue_body
colour('Голубой плавник на спине',dorsal,'light_blue','dorsal-fin')
colour('Голубые боковые плавники',fin+' '+rear_fin,'light_blue','fins',[dict(d=fin,part='side-fin'),dict(d=rear_fin,part='rear-fin')])
colour('Глубина пасти — розовым без нажима, зубки белые',cavity+' '+cutouts,'pink','mouth');steps[-1]['clip']=cavity;steps[-1]['opacity']=.6
colour('Язык — красным без нажима, зубки белые',tongue+' '+cutouts,'red','tongue');steps[-1]['clip']=tongue;steps[-1]['opacity']=.55
# The sand excludes white stones and the two other pencil colours.
colour('Песок — жёлтым без нажима',sand+' '+' '.join(stones+leaves+[star]),'yellow','seabed-sand',background=True);steps[-1]['clip']=sand;steps[-1]['opacity']=.45
colour('Все широкие листья — зелёным',' '.join(leaves),'green','seabed-leaves',[dict(d=d,part='seabed-leaves',background=True) for d in leaves],True)
colour('Морская звезда — оранжевым',star,'orange','seabed-star',background=True)
# Preserve the complete early stroke; hide its covered section at the fin step.
fin_step=next(i+1 for i,s in enumerate(steps) if s['kind']=='stroke' and s['part']=='side-fin')
next(s for s in steps if s['part']=='belly')['paths'][0]['occlusion']=dict(afterStep=fin_step,d=fin)
leaf_step=next(i+1 for i,s in enumerate(steps) if s['kind']=='stroke' and s['part']=='seabed-leaves')
next(s for s in steps if s['kind']=='stroke' and s['part']=='seabed-sand')['paths'][0]['occlusion']=dict(afterStep=leaf_step,d=' '.join(leaves))
lesson=dict(id='smiling_shark',title='Улыбчивая акула',viewBox='65 95 690 475',paperOrientation='landscape',stepOrder='authored',progressRevision=4,palette=['black','light_blue','pink','red','yellow','green','orange'],steps=steps,
finale=dict(type='shark-swim',eye=dict(part='eye',centre=[279,222],radius=[27,28]),tailRoot=625,mouth=[190,325],color=P['light_blue']['color']),
source=dict(title='Акула — изображение владельца из шести этапов',note='Сначала верхняя и нижняя губы, потом спина и живот, затем хвост, плавники и белая граница, глаз и зубы, раскраска. Восемь верхних и семь нижних зубов; каждая группа одним шагом. Белые зубы, мордочка и живот остаются бумагой; один блик. Добавлены простой жёлтый песочный холмик, два белых камешка, две водоросли с широкими листьями и оранжевая морская звезда. Дно рисуется и раскрашивается по шагам и остаётся неподвижным, пока акула уплывает. Семь обычных карандашей. '))
(BASE/'lessons/smiling_shark.json').write_text(json.dumps(lesson,ensure_ascii=False,indent=2)+'\n')
print('Built shark:',len(steps),'steps')
