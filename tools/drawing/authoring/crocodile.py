"""Friendly crocodile adapted from the owner's six-panel reference; five ordinary pencils."""
import json, math
from pathlib import Path
BASE=Path(__file__).resolve().parents[1]
P=json.loads((BASE/'pencils.json').read_text()); steps=[]
def stroke(title,paths,part,background=False):
    steps.append(dict(kind='stroke',title=title,paths=paths,tool='black',part=part,**({'background':True} if background else {})))
def colour(title,d,tool,part,regions=None,background=False):
    steps.append(dict(kind='color',title=title,d=d,tool=tool,fill=P[tool]['color'],part=part,**({'background':True} if background else {})))
    if regions: steps[-1]['regions']=regions

def oval(x,y,rx,ry):
    k=.55228475
    return f'M{x+rx} {y} C{x+rx} {y+ry*k} {x+rx*k} {y+ry} {x} {y+ry} C{x-rx*k} {y+ry} {x-rx} {y+ry*k} {x-rx} {y} C{x-rx} {y-ry*k} {x-rx*k} {y-ry} {x} {y-ry} C{x+rx*k} {y-ry} {x+rx} {y-ry*k} {x+rx} {y} Z'
back='M267 191 C395 188 537 208 680 309'
upper='M183 191 C172 165 151 162 137 173 C112 187 109 221 123 237 Q131 246 149 246 L292 246'
lower='M130 246 C126 276 137 293 165 294 L278 294'
base='M680 309 L440 309 L440 350 L389 350 L389 309 L340 309 L340 350 L290 350 L290 307 Q290 294 278 294'
body=upper+' L130 246 C126 276 137 293 165 294 L278 294 Q290 294 290 307 L290 350 L340 350 L340 309 L389 309 L389 350 L440 350 L440 309 L680 309 C537 208 395 188 267 191 Z'
jaw='M130 246 L292 246 L292 294 L165 294 C137 293 126 276 130 246 Z'
eye_l=oval(202,171,21,28);eye_r=oval(246,171,21,28)
left_pupil=oval(193,177,6.5,10);right_pupil=oval(237,177,6.5,10)
lid_l='M181 169 C182 134 222 134 223 169 Z';lid_r='M225 169 C226 134 266 134 267 169 Z'
rear_left='M272 294 L272 329 L290 329 L290 294 Z';rear_right='M371 309 L371 332 L389 332 L389 309 Z'
teeth='M141 246 '+ ' '.join(f'L{152+22*i} 259 L{163+22*i} 246' for i in range(6))+' Z'
belly_l='M340 294 L389 294 L389 309 L340 309 Z'
belly_r='M440 294 L657.5 294 L680 309 L440 309 Z'
water='M83 380 Q113 369 143 380 Q173 391 203 380 Q233 369 263 380 Q293 391 323 380 Q353 369 383 380 Q413 391 443 380 Q473 369 503 380 Q533 391 563 380 Q593 369 623 380 Q653 391 683 380 Q713 369 743 380 L743 422 Q413 450 83 422 Z'
leaves=['M103 420 Q78 397 81 365 Q102 380 103 420 Z','M105 421 Q113 384 137 376 Q134 405 105 421 Z','M710 421 Q685 397 685 368 Q709 384 710 421 Z','M713 420 Q725 382 747 374 Q742 407 713 420 Z']
reeds=[oval(105,340,6,19),oval(713,341,6,19)]
stroke('Два больших глазика',[dict(d=eye_l,part='eye-left'),dict(d=eye_r,part='eye-right')],'eyes')
stroke('Закруглённый нос и длинная улыбка',[upper],'snout')
stroke('Спина плавно переходит в острый хвост',[back],'back')
stroke('Низ туловища и две большие лапки',[base],'body')
stroke('Нижняя челюсть',[lower,'M130 246 L292 246'],'jaw')
stroke('Две маленькие лапки сзади',['M272 294 L272 329 L290 329','M371 309 L371 332 L389 332'],'rear-feet')
stroke('Пальчики на всех четырёх лапках',['M303 340 L303 350','M320 340 L320 350','M402 340 L402 350','M419 340 L419 350','M281 320 L281 329','M380 323 L380 332'],'toes')
stroke('Шесть белых зубов одной зубчатой линией',[dict(d=teeth,fill='#fffefa')],'teeth')
stroke('Две ноздри',[oval(137,216,4.5,6),oval(158,216,4.5,6)],'nostrils')
stroke('Полуприкрытые веки',[dict(d='M181 169 L223 169',part='eye-left'),dict(d='M225 169 L267 169',part='eye-right')],'lids')
stroke('Два зрачка',[dict(d=left_pupil,part='eye-left'),dict(d=right_pupil,part='eye-right')],'pupils')
stroke('Две короткие брови',['M185 130 Q200 123 215 130','M230 130 Q245 123 260 130'],'brows')
# Dorsal triangles share exact endpoints with the cubic back; the existing back is their base.
def point(t):
    return ((1-t)**3*267+3*(1-t)**2*t*395+3*(1-t)*t*t*537+t**3*680,
            (1-t)**3*191+3*(1-t)**2*t*188+3*(1-t)*t*t*208+t**3*309)
spikes=[]; spike_shapes=[]
for i in range(19):
    a=(i+.15)/19;b=(i+.95)/19;u=(a+b)/2
    x,y=point(u);p1=point(a);p2=point(b);dx=3*(1-u)**2*(395-267)+6*(1-u)*u*(537-395)+3*u*u*(680-537);dy=3*(1-u)**2*(-3)+6*(1-u)*u*20+3*u*u*101
    length=math.hypot(dx,dy);h=9-4*u
    tip=(x+dy/length*h,y-dx/length*h)
    d=f'M{p1[0]:.4f} {p1[1]:.4f} L{tip[0]:.4f} {tip[1]:.4f} L{p2[0]:.4f} {p2[1]:.4f}'
    spikes.append(d);spike_shapes.append(d+' Z')
stroke('Все маленькие гребешки вдоль спины',spikes,'spikes')
stroke('Тонкая граница жёлтого животика',[dict(d=belly_l,strokeWidth=1.6),dict(d=belly_r,strokeWidth=1.6)],'belly-border')
scales=[]
for x,y in [(310,217),(355,221),(400,226),(445,233),(490,245),(535,261),(332,249),(377,254),(422,260),(467,272),(300,276),(345,280),(390,282)]:
    scales.append(dict(d=f'M{x-3} {y+2} Q{x} {y-3} {x+3} {y+2}',strokeWidth=1.4))
stroke('Маленькие чешуйки — короткие дуги',scales,'scales')
stroke('Волнистая полоска воды под крокодилом',[water],'water',True)
stroke('Три короткие волны на воде',[dict(d='M170 405 Q185 398 200 405 Q215 412 230 405',strokeWidth=1.6),dict(d='M355 417 Q370 410 385 417 Q400 424 415 417',strokeWidth=1.6),dict(d='M540 403 Q555 396 570 403 Q585 410 600 403',strokeWidth=1.6)],'waves',True)
stroke('Стебли двух камышей',['M105 420 L105 359','M713 420 L713 360'],'reed-stems',True)
stroke('Четыре простых листа камыша',leaves,'reed-leaves',True)
stroke('Два овальных колоска камыша',reeds,'reed-heads',True)
colour('Чёрные зрачки с белыми искорками',left_pupil+' '+oval(191,173,2,2.5)+' '+right_pupil+' '+oval(235,173,2,2.5),'black','pupils',[dict(d=left_pupil+' '+oval(191,173,2,2.5),part='eye-left'),dict(d=right_pupil+' '+oval(235,173,2,2.5),part='eye-right')])
colour('Голубая вода под крокодилом',water,'light_blue','water',background=True)
colour('Зелёное туловище — глаза и животик не закрашиваем',body+' '+jaw+' '+eye_l+' '+eye_r+' '+belly_l+' '+belly_r,'green','body-coat');steps[-1]['clip']=body
colour('Зелёная нижняя челюсть — зубки остаются белыми',jaw.replace('L292 246 L292 294','L294 246 L294 294'),'green','jaw')
colour('Зелёные маленькие лапки',rear_left+' '+rear_right,'green','rear-feet')
colour('Зелёные верхние веки',lid_l+' '+lid_r,'green','lids',[dict(d=lid_l,part='eye-left'),dict(d=lid_r,part='eye-right')])
colour('Все зелёные гребешки',' '.join(spike_shapes),'green','spikes')
colour('Четыре зелёных листа камыша',' '.join(leaves),'green','reed-leaves',background=True)
colour('Две жёлтые полоски животика',belly_l+' '+belly_r,'yellow','belly')
colour('Два коричневых колоска',' '.join(reeds),'brown','reed-heads',background=True)
lesson=dict(id='friendly_crocodile',title='Крокодил у воды',viewBox='65 110 700 350',paperOrientation='landscape',stepOrder='authored',palette=['black','light_blue','green','yellow','brown'],steps=steps,
 finale=dict(type='crocodile',jaw=dict(part='jaw',hinge=[292,246],edge=[130,246]),eyes=[dict(part='eye-left',centre=[202,171]),dict(part='eye-right',centre=[246,171])],eyePatch=P['green']['color']),
 source=dict(title='Крокодил — изображение владельца',note='По шести кадрам пошагового рисунка. Добавлены вода, волны и два простых камыша. Обычные карандаши: чёрный, зелёный, жёлтый, голубой, коричневый. Белые глаза и зубы — цвет бумаги.'))
(BASE/'lessons/friendly_crocodile.json').write_text(json.dumps(lesson,ensure_ascii=False,indent=2)+'\n')
print('Built crocodile:',len(steps),'steps')
