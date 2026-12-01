"""Boy in sneakers, manually adapted from the owner's 50-second video (2026-11-30)."""
import json
from pathlib import Path
from geometry import at, section, line
BASE=Path(__file__).resolve().parents[1]
P=json.loads((BASE/'pencils.json').read_text()); steps=[]
def xy(p):return ' '.join(f'{v:.5f}' for v in p)
def csvg(c):return 'C'+' '.join(xy(p) for p in c[1:])
def path(cs,closed=False):return 'M'+xy(cs[0][0])+' '+ ' '.join(csvg(c) for c in cs)+(' Z' if closed else '')
def quad(a,b,c):return (a,tuple(a[i]+(b[i]-a[i])*2/3 for i in (0,1)),tuple(c[i]+(b[i]-c[i])*2/3 for i in (0,1)),c)
def stroke(title,paths,part):steps.append(dict(kind='stroke',title=title,paths=paths,tool='black',part=part))
def colour(title,d,tool,part,regions=None,opacity=None):
    steps.append(dict(kind='color',title=title,d=d,tool=tool,fill=P[tool]['color'],part=part))
    if regions:steps[-1]['regions']=regions
    if opacity is not None:steps[-1]['opacity']=opacity

def oval(x,y,rx,ry):
    k=.55228475
    return f'M{x+rx} {y} C{x+rx} {y+ry*k} {x+rx*k} {y+ry} {x} {y+ry} C{x-rx*k} {y+ry} {x-rx} {y+ry*k} {x-rx} {y} C{x-rx} {y-ry*k} {x-rx*k} {y-ry} {x} {y-ry} C{x+rx*k} {y-ry} {x+rx} {y-ry*k} {x+rx} {y} Z'

face_left=((225,568),(229,609),(272,645),(315,650))
face_right=((315,650),(367,660),(416,625),(443,573))
face_bangs='M446 538 C446 518 433 506 415 495 Q388 476 375 443 C349 471 324 486 286 496 L301 467 Q279 484 257 492 C237 516 231 541 225 568'
face=path([face_left,face_right])+' Q447 554 446 538 '+face_bangs[face_bangs.index(' C'):]+' Z'
left_ear_top=((225,568),(218,557),(212,553),(205,553))
right_ear_top=((443,573),(449,556),(458,546),(468,552))
left_ear_end=at(face_left,.20)
left_ear=path([left_ear_top])+f' C190 552 187 566 194 582 C201 601 216 614 {xy(left_ear_end)}'
right_ear_end=at(face_right,.85)
right_ear=path([right_ear_top])+f' C484 556 481 581 469 588 Q451 608 {xy(right_ear_end)}'
hair_outer='M205 553 C191 532 189 506 194 480 L174 492 Q176 451 220 413 L204 407 C264 350 340 339 394 371 Q448 360 469 405 C486 437 485 478 468 552'
hair=hair_outer+' '+csvg(tuple(reversed(right_ear_top)))+' Q447 554 446 538'+face_bangs[face_bangs.index(' C'):]+' '+csvg(left_ear_top)+' Z'
# The fringe and outer hair are separate steps, matching the video. Ear tops close the hair mask without hidden crossing lines.

left_eye=oval(284,556,20,21);right_eye=oval(391,546,20,21)
# A 4-unit inset leaves a narrow white rim inside the 3.5-unit outline.
left_ink=oval(284,556,16,17);right_ink=oval(391,546,16,17)
# One upper highlight per eye, left white during black shading. It touches
# the upper rim as in the video; the region is clipped to the eye circle.
eye_lights=[oval(292,546,6,6),oval(399,536,6,6)]
smile_top=quad((316,599),(340,610),(367,589))
smile_bottom=(at(smile_top,.18),(335,624),(354,621),(367,589))
smile=path([section(smile_top,.18,1),tuple(reversed(smile_bottom))],True)

hem=quad((281,812),(353,841),(428,809))
shoulder_right=((465,728),(448,697),(430,666),(376,653))
shirt='M301 654 C266 666 249 689 242 714 L232 749 L279 762 L281 812 '+csvg(hem)+' L419 749 L465 728 '+csvg(shoulder_right)+' Q338 704 301 654 Z'
collar='M301 654 Q338 704 376 653 L367 655 Q338 690 310 655 Z'
lc_top=(234.285714,741);lc_inner=(279.333333,754)
rc_inner=(417,741);rc_outer=at(shoulder_right,.085)
left_cuff=f'M232 749 L279 762 L{xy(lc_inner)} L{xy(lc_top)} Z'
right_cuff=f'M419 749 L465 728 '+csvg(section(shoulder_right,0,.085))+f' L{xy(rc_inner)} Z'

pant_left_side=quad((281,812),(267,828),(264,854))
left_hem=quad((261,936),(304,950),(350,940))
right_hem=quad((377,936),(422,936),(465,919))
shorts_outer=path([pant_left_side])+' L261 936 '+csvg(left_hem)+' L363 878 L377 936 '+csvg(right_hem)+' L445 834 L428 809'
shorts=shorts_outer+' '+csvg(tuple(reversed(hem)))+' Z'
front_l,front_r=at(hem,.50),at(hem,.56)
pocket_l,pocket_r=at(hem,.12),at(hem,.88)
arm_l=at(pant_left_side,.75);arm_start_l=(241.4,751.6)
arm_start_r=(450.333333,734.7)
neck_l,neck_r=at(face_left,.93),at(face_right,.35)
legs=[(at(left_hem,.33),(289,1014)),(at(left_hem,.92),(339,1015)),(at(right_hem,.16),(405,1009)),(at(right_hem,.71),(449,999))]

# Shoe surfaces, toe caps and soles share the same outline segments.
left_toe=((265,1043),(248,1049),(235,1064),(247,1080))
left_bottom=quad((247,1080),(300,1083),(356,1064))
left_shoe='M289 1014 Q279 1015 274 1032 L265 1043 '+csvg(left_toe)+' '+csvg(left_bottom)+' C358 1042 348 1026 339 1015 L313 1026 Q300 1019 289 1014 Z'
left_sole_outer='M247 1080 Q248 1092 258 1093 Q310 1091 358 1074 L356 1064'
left_cap_end=at(left_bottom,.5)
left_cap_curve=quad((265,1043),(293,1050),left_cap_end)
left_cap=path([left_cap_curve,tuple(reversed(section(left_bottom,0,.5))),tuple(reversed(left_toe))],True)
right_bottom=quad((405,1064),(455,1082),(504,1061))
right_toe=quad((504,1061),(511,1044),(490,1035))
right_shoe='M405 1009 C393 1010 397 1044 405 1064 '+csvg(right_bottom)+' '+csvg(right_toe)+' L480 1035 Q474 1019 462 1018 Q462 1001 449 999 Q432 997 421 1019 L405 1009 Z'
right_sole_outer='M405 1064 L409 1079 Q458 1090 505 1072 L504 1061'
right_cap_curve=quad((480,1035),(456,1034),at(right_bottom,.5))
right_cap=path([right_cap_curve,section(right_bottom,.5,1),right_toe,line((490,1035),(480,1035))],True)

# Closed white lace ribbons replace the loose black arcs of the first draft.
def ribbon(a,b,c,r=3):
    return f'M{a[0]} {a[1]-r} Q{b[0]} {b[1]-r} {c[0]} {c[1]-r} Q{c[0]+4} {c[1]} {c[0]} {c[1]+r} Q{b[0]} {b[1]+r} {a[0]} {a[1]+r} Q{a[0]-4} {a[1]} {a[0]} {a[1]-r} Z'
left_laces=[ribbon((281,1028),(296,1028),(314,1038)),ribbon((272,1038),(289,1038),(305,1049))]
right_laces=[ribbon((433,1025),(446,1016),(462,1024)),ribbon((439,1038),(453,1028),(471,1030),2.5)]
left_ear_skin=left_ear+' '+csvg(tuple(reversed(section(face_left,0,.20))))+' Z'
right_ear_skin=right_ear+' '+csvg(section(face_right,.85,1))+' Z'
neck_skin=f'M{xy(neck_l)} L301 654 L310 655 Q338 690 367 655 L376 653 L{xy(neck_r)} '+csvg(tuple(reversed(section(face_right,0,.35))))+' '+csvg(tuple(reversed(section(face_left,.93,1))))+' Z'
left_arm_skin=f'M{xy(arm_start_l)} C240 790 246 822 {xy(arm_l)} '+csvg(tuple(reversed(section(pant_left_side,0,.75))))+f' L279 762 L{xy(arm_start_l)} Z'
right_arm_skin=f'M{xy(arm_start_r)} C458 779 456 806 445 834 L428 809 L419 749 Z'
left_leg_skin=f'M{xy(legs[0][0])} L289 1014 Q300 1019 313 1026 L339 1015 L{xy(legs[1][0])} '+csvg(tuple(reversed(section(left_hem,.33,.92))))+' Z'
right_leg_skin=f'M{xy(legs[2][0])} L405 1009 L421 1019 Q432 997 449 999 L{xy(legs[3][0])} '+csvg(tuple(reversed(section(right_hem,.16,.71))))+' Z'

# Follow the video: lower face, ears, lower hairstyle, upper hairstyle.
stroke('Нижняя часть лица — плавная дуга',[path([face_left,face_right])],'face-lower')
stroke('Правое ушко и короткая складочка',[right_ear,'M452 579 Q459 567 470 570'],'right-ear')
stroke('Левое ушко и короткая складочка',[left_ear,'M202 571 Q214 568 221 578'],'left-ear')
stroke('Нижняя часть причёски — чёлка',['M225 568 C231 541 237 516 257 492 Q279 484 301 467 L286 496 C324 486 349 471 375 443 Q388 476 415 495 C433 506 446 518 446 538 Q447 554 443 573'],'hair-lower')
stroke('Верхняя часть причёски с прядками',[hair_outer],'hair-upper')
stroke('Два круглых глазика',[dict(d=right_eye,part='eye-right'),dict(d=left_eye,part='eye-left')],'eyes')
stroke('Две дуги бровей',['M260 520 Q279 509 298 512','M373 501 Q387 494 402 500'],'brows')
stroke('Маленький носик',['M329 571 Q339 580 346 570'],'nose')
stroke('Улыбка — верхняя линия и нижняя дуга',[path([smile_top]),path([tuple(reversed(smile_bottom))])],'mouth')
colour('Закрашиваем глазки: один блик сверху и тонкий белый ободок',left_ink+' '+eye_lights[0]+' '+right_ink+' '+eye_lights[1],'black','eyes',[dict(d=left_ink+' '+eye_lights[0],clip=left_ink,part='eye-left'),dict(d=right_ink+' '+eye_lights[1],clip=right_ink,part='eye-right')])
stroke('Две короткие линии шеи',[f'M{xy(neck_l)} L301 654',f'M{xy(neck_r)} L376 653'],'neck')
stroke('Футболка целиком — рукава и низ',[shirt],'shirt')
stroke('Круглый воротничок',['M301 654 L310 655 Q338 690 367 655 L376 653'],'collar')
stroke('Линии рукавов и узкие манжеты',['M281 714 L279 762','M408 705 L419 749',f'M{xy(lc_top)} L{xy(lc_inner)}',f'M{xy(rc_inner)} L{xy(rc_outer)}'],'sleeve-details')
stroke('Две штанины шорт одним контуром',[shorts_outer],'shorts')
stroke('Две короткие линии посередине шорт',[f'M{xy(front_l)} L355 861 Q356 875 363 878',f'M{xy(front_r)} L363 878'],'shorts-seam')
stroke('Два кармана',[f'M{xy(pocket_l)} Q284 843 264 854',f'M{xy(pocket_r)} Q421 834 445 834'],'pockets')
stroke('Узкие края обеих штанин',['M261.25610 929 Q304 943 351.46774 933','M375.31034 929 Q422 929 463.35294 912'],'shorts-hems')
stroke('Руки от рукавов до карманов',[f'M{xy(arm_start_l)} C240 790 246 822 {xy(arm_l)}',f'M{xy(arm_start_r)} C458 779 456 806 445 834'],'arms')
stroke('Две ножки — четыре линии',[f'M{xy(a)} L{xy(b)}' for a,b in legs],'legs')
stroke('Два кеда',[left_shoe,right_shoe],'shoes')
stroke('Белые подошвы двух кед',[left_sole_outer,right_sole_outer],'soles')
stroke('Границы белых носков на кедах',[path([left_cap_curve]),path([right_cap_curve])],'toe-caps')
stroke('По два белых шнурка на каждом кеде',left_laces+right_laces,'laces')
face_skin=face+' '+left_eye+' '+right_eye+' '+smile
skin_regions=[dict(d=face_skin,clip=face,part='skin-face'),dict(d=left_ear_skin,part='skin-ear-left'),dict(d=right_ear_skin,part='skin-ear-right'),dict(d=neck_skin,part='skin-neck'),dict(d=left_arm_skin,part='skin-arm-left'),dict(d=right_arm_skin,part='skin-arm-right'),dict(d=left_leg_skin,part='skin-leg-left'),dict(d=right_leg_skin,part='skin-leg-right')]
colour('Лицо, ушки, шея, руки и ноги — розовым без нажима',' '.join(r['d'] for r in skin_regions),'pink','skin',skin_regions,opacity=.25)
colour('Коричневые волосы',hair,'brown','hair')
colour('Голубая футболка — манжеты оставляем для синего',shirt+' '+left_cuff+' '+right_cuff,'light_blue','shirt');steps[-1]['clip']=shirt
regions=[dict(d=shorts,part='shorts'),dict(d=collar,part='collar'),dict(d=left_cuff,part='left-cuff'),dict(d=right_cuff,part='right-cuff')]
colour('Синие шорты, воротничок и две манжеты',' '.join(r['d'] for r in regions),'blue','blue-clothes',regions)
shoe_regions=[dict(d=' '.join([left_shoe,left_cap,*left_laces]),clip=left_shoe,part='shoe-left'),dict(d=' '.join([right_shoe,right_cap,*right_laces]),clip=right_shoe,part='shoe-right')]
colour('Красные кеды — носки, шнурки и подошвы оставляем белыми',' '.join(r['d'] for r in shoe_regions),'red','shoes',shoe_regions)
lesson=dict(id='boy_in_sneakers',title='Мальчик в кедах',viewBox='155 330 375 790',paperOrientation='portrait',stepOrder='authored',progressRevision=3,palette=['black','pink','brown','light_blue','blue','red'],steps=steps,
 finale=dict(type='boy-smile',eyes=[dict(part='eye-left',centre=[284,556]),dict(part='eye-right',centre=[391,546])],mouth=dict(part='mouth',centre=[342,605],mask=smile,maxScale=1.28),skin=dict(color=P['pink']['color'],patchColor='#f9e1ea')),
 source=dict(title='Мальчик с руками в карманах — видео владельца от 30.11.2026',url='https://drive.google.com/file/d/1CNSmCN-WnKcS9kqqhJqaGblgwGPTnlPc/view',durationSeconds=50.130476,referenceFrameSeconds=49,note='Порядок начала как в видео: нижняя часть лица, ушки, нижняя часть причёски, верхняя часть причёски, глаза с одним верхним бликом, брови, нос, улыбка и чёрная закраска глаз до туловища. Оба ушка начинаются точно на концах нижней дуги лица. Чёрная закраска глаз не доходит до окружности, оставляя тонкий белый ободок. У улыбки верхняя линия чуть выступает слева. Контуры шорт завершаются вместе с карманами и подгибами до ног и обуви. Кеды имеют белые шнурки, носки и подошвы. Лицо, ушки, шея, руки и ноги раскрашиваются обычным розовым карандашом без нажима.'))
(BASE/'lessons/boy_in_sneakers.json').write_text(json.dumps(lesson,ensure_ascii=False,indent=2)+'\n')
print('Built boy in sneakers:',len(steps),'steps')
