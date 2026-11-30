"""Resting puppy: six equal, touching, gently irregular flattened circles.

All joins and silhouette-edge spots share actual cubic boundaries. Palette:
five ordinary pencils; the white dog and muzzle remain uncoloured paper.
"""
import json
from pathlib import Path
from geometry import at, section
BASE=Path(__file__).resolve().parents[1]
P=json.loads((BASE/'pencils.json').read_text()); steps=[]
def stroke(title,paths,part,background=False):
    steps.append(dict(kind='stroke',title=title,paths=paths,tool='black',part=part,**({'background':True} if background else {})))
def colour(title,d,tool,part,regions=None,background=False,opacity=None):
    steps.append(dict(kind='color',title=title,d=d,tool=tool,fill=P[tool]['color'],part=part,**({'background':True} if background else {})))
    if regions:steps[-1]['regions']=regions
    if opacity is not None:steps[-1]['opacity']=opacity

def xy(p):return ' '.join(f'{v:.5f}' for v in p)
def csvg(c):return 'C'+' '.join(xy(p) for p in c[1:])
def path(cs,closed=False):return 'M'+xy(cs[0][0])+' '+ ' '.join(csvg(c) for c in cs)+(' Z' if closed else '')
def oval(x,y,rx,ry):
    k=.55228475
    return f'M{x+rx} {y} C{x+rx} {y+ry*k} {x+rx*k} {y+ry} {x} {y+ry} C{x-rx*k} {y+ry} {x-rx} {y+ry*k} {x-rx} {y} C{x-rx} {y-ry*k} {x-rx*k} {y-ry} {x} {y-ry} C{x+rx*k} {y-ry} {x+rx} {y-ry*k} {x+rx} {y} Z'
def root(c,axis,value,increasing=True,lo=0.,hi=1.):
    for _ in range(50):
        t=(lo+hi)/2
        if (at(c,t)[axis]<value)==increasing:lo=t
        else:hi=t
    return (lo+hi)/2

# Each pair meets at exactly the same point. Slightly asymmetric Bézier
# handles/top and bottom points avoid six identical perfect ellipses.
rows=[]
for i,(top_shift,bottom_shift,top_y,bottom_y) in enumerate([
    (-1.2,.7,323,378),(.8,-.6,324,377.5),(-.6,.9,322.5,378),
    (1.1,-.8,323.5,378),(-.7,.6,324,377.5),(.9,-.5,323,377)]):
    left=162+64*i;right=left+64;cx=left+32
    l=(left,350);r=(right,350);top=(cx+top_shift,top_y);bottom=(cx+bottom_shift,bottom_y)
    rows.append([
        (l,(left,334.5),(top[0]-18,top_y),top),
        (top,(top[0]+19,top_y),(right,334.2),r),
        (r,(right,365.5),(bottom[0]+18,bottom_y),bottom),
        (bottom,(bottom[0]-19,bottom_y),(left,365.2),l)])
row_paths=[path(cs,True) for cs in rows]
paw_indices=[0,3,4,5];paws=[row_paths[i] for i in paw_indices];muzzles=row_paths[1:3]

crown=((220,174),(238,136),(330,132),(350,174))
# Both ear ends meet the actual paw curve. The hidden lower edges of each
# orange ear follow the paw's upper arc and are never drawn through a paw.
ll=at(rows[0][0],.55);lr=at(rows[0][1],.40)
ri=at(rows[3][0],.60);ro=at(rows[3][1],.65)
left_outer=f'M220 174 C200 151 172 168 168 196 C163 230 148 254 141 274 Q132 307 {xy(ll)}'
# One bowed cheek curve, with the same tangent as the crown at their join.
left_cheek=(lr,(190,262),(202,212),(220,174))
left_inner=path([left_cheek])
right_outer=f'M350 174 C381 156 406 179 407 211 C410 239 429 265 430 285 Q433 312 {xy(ro)}'
right_inner=f'M{xy(ri)} C375 298 372 285 369 255 Q365 210 350 174'
# One continuous face silhouette, from the left paw over the crown to the
# right paw. These shared inner ear boundaries are drawn exactly once here.
head_outline=left_inner+' '+csvg(crown)+f' Q365 210 369 255 C372 285 375 298 {xy(ri)}'
head=head_outline+' Z'
left_ear=left_outer+' '+csvg(section(rows[0][0],.55,1))+' '+csvg(section(rows[0][1],0,.40))+' '+csvg(left_cheek)+' Z'
right_ear=right_outer+' '+csvg(tuple(reversed(section(rows[3][1],0,.65))))+' '+csvg(tuple(reversed(section(rows[3][0],.60,1))))+' C375 298 372 285 369 255 Q365 210 350 174 Z'

back_top=((402,201),(473,162),(540,162),(587,190))
back_side=((587,190),(616,212),(626,251),(616,286))
# The back stops on the final paw's upper-right quarter.
back_join=at(rows[5][1],.65)
back_bottom=((616,286),(608,315),(580,334),back_join)
body=path([back_top,back_side,back_bottom])+ ' L425 338 Z'
# Trim the front of the back to the outside of the right ear, instead of
# leaving a short black line inside its orange fill.
ear_upper=((350,174),(381,156),(406,179),(407,211))
lo,hi=0.,.1
for _ in range(50):
    t=(lo+hi)/2;x,y=at(back_top,t);u=root(ear_upper,1,y,lo=.5)
    if x<at(ear_upper,u)[0]:lo=t
    else:hi=t
visible_back=path([section(back_top,(lo+hi)/2,1),back_side,back_bottom])

a,b=at(back_side,.48),at(back_side,.65)
outer=(a,(653,221),(672,196),(674,159));inner=((674,159),(683,207),(663,245),b)
tail=path([outer,inner],True)
tail_spots=[]
for y0,y1 in [(182,193),(205,216)]:
    u0,u1=root(outer,1,y0,False),root(outer,1,y1,False)
    v0,v1=root(inner,1,y0),root(inner,1,y1)
    a1=section(outer,u1,u0);a2=section(inner,v0,v1)
    tail_spots.append(path([a1])+f' L{xy(a2[0])} '+csvg(a2)+' Z')

# Spots touching the silhouette reuse its exact curve. Only the inward edge
# needs a new contour; no spot boundary crosses beyond the dog's outline.
head_edge=section(crown,.52,.83);hs,he=head_edge[0],head_edge[-1]
head_inward=f'M{xy(he)} C{he[0]-4:.5f} {he[1]+15:.5f} 315 176 311 163 Q305 157 {xy(hs)}'
head_spots=[path([head_edge])+head_inward[head_inward.index(' C'):]+' Z',
 'M253 180 Q257 175 262 176 Q265 169 271 173 Q276 172 277 177 Q272 184 265 184 Q259 187 253 180 Z',
 'M218 263 Q228 257 232 267 L229 282 Q221 287 217 279 Z',
 'M352 263 Q362 257 362 269 L359 284 Q349 282 352 263 Z']
head_contours=[head_inward,*head_spots[1:]]
body_edge=section(back_top,.20,.55);bs,be=body_edge[0],body_edge[-1]
body_inward=f'M{xy(be)} Q{be[0]-2:.5f} {be[1]+12:.5f} 494 187 Q482 184 474 193 Q459 193 {xy(bs)}'
rear_a=section(back_side,.76,1);rear_b=section(back_bottom,0,.30)
rs,re=rear_a[0],rear_b[-1]
rear_inward=f'M{xy(re)} C{re[0]-18:.5f} {re[1]-2:.5f} 596 295 591 287 Q594 275 603 276 Q600 267 {xy(rs)}'
body_spots=[path([body_edge])+body_inward[body_inward.index(' Q'):]+' Z',
 'M493 231 C498 218 511 226 515 221 C532 216 543 230 531 239 Q522 247 515 244 Q505 259 491 250 Q483 242 493 231 Z',
 path([rear_a,rear_b])+rear_inward[rear_inward.index(' C'):]+' Z']
body_contours=[body_inward,body_spots[1],rear_inward]

eye_l=oval(250,226,9,12);eye_r=oval(322,226,9,12)
nose='M271 316 C275 305 304 305 309 316 Q309 327 290 338 Q271 327 271 316 Z'
# The visible tongue begins exactly at the lower muzzle edges.
tl=at(rows[1][2],root(rows[1][2],1,370));tr=at(rows[2][3],root(rows[2][3],1,370,False))
tongue_curve=(tl,(tl[0]-1,390),(tr[0]+1,390),tr)
tongue=path([tongue_curve],True)
floor_y=378
cut_left=at(tongue_curve,root(tongue_curve,1,floor_y,hi=.5))[0]
cut_right=at(tongue_curve,root(tongue_curve,1,floor_y,False,lo=.5))[0]
bone='M246 424 C229 405 218 420 232 432 C216 444 229 457 246 442 L358 442 C375 457 388 444 372 432 C386 420 375 405 358 424 Z'
floor=f'M125 {floor_y} L666 {floor_y} L720 485 L70 485 Z'

stroke('Шесть приплюснутых кружков — лапки и щёчки',row_paths,'six-round-shapes')
stroke('Носик и короткая линия к щёчкам',[nose,'M290 338 L290 350'],'nose')
stroke('Язычок между щёчками',[path([tongue_curve]),'M290 372 L290 383'],'tongue')
toes=[]
for i in paw_indices:
    for x in [162+64*i+23,162+64*i+41]:
        c=rows[i][2] if x>rows[i][2][-1][0] else rows[i][3]
        end=at(c,root(c,0,x,False))
        toes.append(f'M{x-1} {end[1]-11:.5f} Q{x+1} {end[1]-6:.5f} {xy(end)}')
stroke('Пальчики доходят до края каждой лапки',toes,'toes')
stroke('Весь силуэт мордочки — от левой лапки до правой',[head_outline],'head')
stroke('Дорисовываем левое ухо',[left_outer],'left-ear')
stroke('Дорисовываем правое ухо',[right_outer],'right-ear')
stroke('Спинка и круглый бок',[visible_back],'body')
stroke('Поднятый хвост',[path([outer,inner])],'tail')
stroke('Два глазика',[dict(d=eye_l,part='eye-left'),dict(d=eye_r,part='eye-right')],'eyes')
stroke('Две короткие брови',['M240 201 Q250 194 261 201','M312 201 Q322 194 332 201'],'brows')
dots=[oval(x,y,1.6,1.6) for x,y in [(243,341),(256,338),(269,343),(244,353),(258,352),(270,359),(310,342),(323,338),(335,343),(308,355),(322,353),(335,359)]]
stroke('Точки на двух щёчках',[dict(d=d,fill='#26352d',strokeWidth=1) for d in dots],'freckles')
stroke('Косточка перед собакой',[bone],'bone')
stroke('Тонкие границы всех пятнышек',[dict(d=d,strokeWidth=1.6,part=part) for part,paths in [('head-spots',head_contours),('body-spots',body_contours),('tail',tail_spots)] for d in paths],'spots')
stroke('Пол под собакой',[dict(d=f'M125 {floor_y} L{cut_left:.5f} {floor_y}',strokeWidth=1.6),dict(d=f'M{cut_right:.5f} {floor_y} L666 {floor_y} L720 485 L70 485 L125 {floor_y}',strokeWidth=1.6)],'floor',True)
stroke('Три длинные линии между досками',[dict(d=f'M205 {floor_y} L170 485',strokeWidth=1.4),dict(d=f'M455 {floor_y} L470 485',strokeWidth=1.4),dict(d=f'M595 {floor_y} L635 485',strokeWidth=1.4)],'floor-seams',True)
colour('Чёрные глазки с белыми искорками',eye_l+' '+oval(247,222,2.5,3)+' '+eye_r+' '+oval(319,222,2.5,3),'black','eyes',[dict(d=eye_l+' '+oval(247,222,2.5,3),part='eye-left'),dict(d=eye_r+' '+oval(319,222,2.5,3),part='eye-right')])
colour('Чёрный носик — оставляем маленький блик',nose+' '+oval(286,314,7,2),'black','nose')
colour('Оранжевое левое ухо — лапку не закрашиваем',left_ear,'orange','left-ear');steps[-1]['clip']=left_ear
colour('Оранжевое правое ухо — лапку не закрашиваем',right_ear,'orange','right-ear');steps[-1]['clip']=right_ear
regions=[dict(d=d,clip=head,part='head-spots') for d in head_spots]+[dict(d=d,clip=body,part='body-spots') for d in body_spots]+[dict(d=d,clip=tail,part='tail') for d in tail_spots]
colour('Все оранжевые пятнышки одним шагом',' '.join(head_spots+body_spots+tail_spots),'orange','spots',regions)
colour('Язычок — красным без нажима',tongue,'red','tongue',opacity=.55)
colour('Жёлтая косточка',bone,'yellow','bone')
colour('Пол — коричневым без нажима',floor+' '+bone+' '+tongue,'brown','floor',background=True,opacity=.20);steps[-1]['clip']=floor
lesson=dict(id='resting_puppy',title='Собака с косточкой',viewBox='60 125 675 380',paperOrientation='landscape',stepOrder='authored',progressRevision=5,palette=['black','orange','red','yellow','brown'],steps=steps,
 finale=dict(type='resting-dog',tail=dict(part='tail',root=list(b),anchor=list(a),amplitude=20),eyes=[dict(part='eye-left',centre=[250,226]),dict(part='eye-right',centre=[322,226])]),
 source=dict(title='Лежащая собака — изображение владельца',note='Шесть одинаковых по размеру, слегка приплюснутых и неидеальных кружков соприкасаются краями. Четыре лапки и две щёчки рисуются одним первым шагом. Пятна и их контуры остаются внутри силуэта; внешние границы общие с макушкой и спиной. Пальчики и стыки ушей/спины привязаны к кривым лап. Добавлен простой деревянный пол. Пять обычных карандашей, белые участки остаются бумагой.'))
(BASE/'lessons/resting_puppy.json').write_text(json.dumps(lesson,ensure_ascii=False,indent=2)+'\n')
print('Built resting puppy:',len(steps),'steps')
