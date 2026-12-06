"""Sitting ginger cat adapted from the owner's eight-panel drawing reference."""
import json
from pathlib import Path
BASE=Path(__file__).resolve().parents[1]
P=json.loads((BASE/'pencils.json').read_text()); steps=[]
def stroke(title,paths,part):
    steps.append(dict(kind='stroke',title=title,paths=paths,tool='black',part=part))
def colour(title,d,tool,part,regions=None):
    steps.append(dict(kind='color',title=title,d=d,tool=tool,fill=P[tool]['color'],part=part))
    if regions: steps[-1]['regions']=regions

def oval(x,y,rx,ry):
    k=.55228475
    return f'M {x+rx} {y} C {x+rx} {y+ry*k} {x+rx*k} {y+ry} {x} {y+ry} C {x-rx*k} {y+ry} {x-rx} {y+ry*k} {x-rx} {y} C {x-rx} {y-ry*k} {x-rx*k} {y-ry} {x} {y-ry} C {x+rx*k} {y-ry} {x+rx} {y-ry*k} {x+rx} {y} Z'
head=oval(280,210,105,105)
body='M223 298 C204 332 203 400 216 465 C224 500 230 527 238 552 L322 552 C330 527 336 500 344 465 C357 400 356 332 337 298 Z'
left_ear='M184 168 Q174 130 178 92 Q180 82 198 99 L222 123 Z'
right_ear='M338 123 L362 99 Q380 82 382 92 Q386 130 376 168 Z'
inner_left='M189 143 L187 104 L209 125 Z';inner_right='M351 125 L373 104 L371 143 Z'
left_hip='M213 450 C176 451 163 490 176 525 Q185 541 211 536 L232 526 Z'
right_hip='M347 450 C384 451 397 490 384 525 Q375 541 349 536 L328 526 Z'
tail='M388.696 503.808 C417 495 418 447 417 403 C416 375 420 349 438 342 C452 336 462 352 449 362 C438 373 441 394 442 414 C445 467 429 510 384 525 Z'
left_eye=oval(244,211,13,15);right_eye=oval(316,211,13,15)
left_glint=oval(240,206,3.5,4);right_glint=oval(312,206,3.5,4)
left_back=oval(195,541,22,13);right_back=oval(365,541,22,13)
left_paw=oval(255,552,26,17);right_paw=oval(305,552,26,17)
muzzle='M204 255 C220 235 250 242 280 255 C310 242 340 235 356 255 C351 285 321 301 280 301 C239 301 209 285 204 255 Z'
bib='M247 321 Q280 340 313 321 Q329 372 311 437 Q280 468 249 437 Q231 372 247 321 Z'
nose='M270 240 Q280 237 290 240 Q292 242 280 251 Q268 242 270 240 Z'
mouth='M280 251 L280 262 M253 261 Q263 280 280 262 Q297 280 307 261'
# Only visible contours: no construction axes or hidden lines through the head/paws.
stroke('Круглая голова',[head],'head')
stroke('Два остреньких ушка',[left_ear.replace(' Z',''),right_ear.replace(' Z','')],'ears')
stroke('Маленькие треугольники внутри ушек',[inner_left,inner_right],'inner-ears')
stroke('Овальное туловище под головой',['M223 298 C204 332 203 400 216 465 C224 500 230 527 238 537','M322 537 C330 527 336 500 344 465 C357 400 356 332 337 298'],'body')
stroke('Две задние лапки',['M213 450 C176 451 163 490 176 525 Q178 528 181 530.96','M347 450 C384 451 397 490 384 525 Q382 528 379 530.96'],'haunches')
stroke('Передние ножки — три длинные линии',['M238 420 L238 539','M280 452.5 L280 547','M322 420 L322 539'],'legs')
stroke('Четыре круглые лапки',[left_back,right_back,left_paw,right_paw],'paws')
stroke('Короткие пальчики на передних лапках',['M246 558 L246 566','M260 558 L260 568','M300 558 L300 568','M314 558 L314 566'],'toes')
stroke('Длинный загнутый хвост',[tail.replace(' Z','')],'tail')
stroke('Левый глазик',[left_eye],'eye-left')
stroke('Правый глазик',[right_eye],'eye-right')
stroke('Маленький треугольный носик',[nose],'nose')
stroke('Улыбка под носиком',[mouth],'mouth')
stroke('Тонкий контур белой мордочки',[dict(d=muzzle,strokeWidth=1.6)],'muzzle-border')
stroke('Тонкий контур белой грудки',[dict(d=bib,strokeWidth=1.6)],'bib-border')
stroke('По три усика с каждой стороны',['M198 232 L155 225','M198 245 L151 246','M201 258 L160 270','M362 232 L405 225','M362 245 L409 246','M359 258 L400 270'],'whiskers')
colour('Чёрные глазки — оставляем по белой искорке',left_eye+' '+left_glint+' '+right_eye+' '+right_glint,'black','eyes',[dict(d=left_eye+' '+left_glint,part='eye-left'),dict(d=right_eye+' '+right_glint,part='eye-right')])
# Each coat has cutouts for the pale details; its shading cannot cover another part.
colour('Рыжая голова — глазки и светлая мордочка остаются чистыми',head+' '+left_eye+' '+right_eye+' '+muzzle,'orange','head-coat')
colour('Рыжие ушки вокруг розовых серединок',left_ear+' '+inner_left+' '+right_ear+' '+inner_right,'orange','ear-coat')
colour('Рыжее туловище со светлой грудкой',body+' '+bib+' '+left_paw+' '+right_paw,'orange','body-coat')
# Restrict body/paw overlaps with explicit clips rather than XOR outside the body.
steps[-1]['clip']=body
colour('Рыжие задние лапки',left_hip+' '+right_hip+' '+left_back+' '+right_back,'orange','haunch-coat');steps[-1]['clip']=left_hip+' '+right_hip
colour('Рыжий хвост',tail,'orange','tail')
colour('Серединки ушек — красным без нажима',inner_left+' '+inner_right,'red','ear-pink')
colour('Маленький носик — красным без нажима',nose,'red','nose')
# Soft, tapered tabby markings. All stripes of the same pencil are one step.
stripes=[
'M253 110 Q256 130 263 145 Q269 132 267 106 Z',
'M276 105 Q275 132 280 151 Q286 133 285 105 Z',
'M294 106 Q291 132 298 145 Q305 130 307 110 Z',
'M176 219 Q197 219 208 226 Q196 231 178 231 Z',
'M179 238 Q198 237 209 244 Q198 249 184 250 Z',
'M384 219 Q363 219 352 226 Q364 231 382 231 Z',
'M381 238 Q362 237 351 244 Q362 249 376 250 Z',
'M213 343 Q232 344 239 354 Q224 359 210 356 Z',
'M208 380 Q227 380 238 391 Q224 398 209 393 Z',
'M213 421 Q229 419 239 430 Q227 436 216 434 Z',
'M347 343 Q328 344 321 354 Q336 359 350 356 Z',
'M352 380 Q333 380 322 391 Q336 398 351 393 Z',
'M347 421 Q331 419 321 430 Q333 436 344 434 Z',
]
tail_stripes=['M417 383 Q430 378 441 382 L441 394 Q429 390 417 396 Z','M417 421 Q430 416 442 420 L441 433 Q428 429 417 435 Z','M412 460 Q422 459 437 468 L432 480 Q420 472 408 473 Z','M397 491 Q409 494 419 502 L409 513 Q402 505 389 503 Z']
regions=[dict(d=s,part='tabby-stripes') for s in stripes]+[dict(d=s,part='tail') for s in tail_stripes]
colour('Все коричневые полоски — на лбу, щёчках, боках и хвосте',' '.join(stripes+tail_stripes),'brown','tabby-stripes',regions)
# Shared clip keeps the ear-adjacent forehead stripes and tail bands inside the coat.
steps[-1]['clip']=' '.join([head,body,tail])
lesson=dict(id='ginger_cat',title='Рыжая кошка',viewBox='130 65 350 535',paperOrientation='portrait',stepOrder='authored',progressRevision=2,palette=['black','orange','red','brown'],steps=steps,
 finale=dict(type='cat',tail=dict(part='tail',root=[377,522]),eyes=[dict(part='eye-left',centre=[244,211]),dict(part='eye-right',centre=[316,211])],mouth=dict(part='mouth',centre=[280,263]),eyePatch='#efaa12'),
 source=dict(title='Пошаговая кошка — изображение владельца',note='Адаптация финального рисунка с рыжей кошкой. Четыре обычных карандаша из набора 12 цветов: чёрный, оранжевый, красный и коричневый. Мордочка, грудка и лапки — белая бумага; границы мордочки и грудки показаны тонким контуром. Без вспомогательных осей. Все полоски закрашиваются одним шагом; светлые детали не перекрываются рыжей закраской.'))
(BASE/'lessons/ginger_cat.json').write_text(json.dumps(lesson,ensure_ascii=False,indent=2)+'\n')
print('Built ginger cat:',len(steps),'steps')
