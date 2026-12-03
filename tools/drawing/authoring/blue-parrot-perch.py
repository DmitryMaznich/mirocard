"""Blue parrot on a branch from the owner's 27-second portrait video.

Native 720x1280 coordinates, authored order, shared cubic joins and six ordinary
pencils. This is a new lesson, independent of the existing older parrot.
"""
import json
from pathlib import Path
from geometry import at,section
BASE=Path(__file__).resolve().parents[1]
P=json.loads((BASE/'pencils.json').read_text());steps=[]
def xy(p):return ' '.join(f'{v:.5f}' for v in p)
def curve(c):return 'C'+' '.join(xy(p) for p in c[1:])
def path(cs,closed=False):return 'M'+xy(cs[0][0])+' '+' '.join(curve(c) for c in cs)+(' Z' if closed else '')
def rev(cs):return [tuple(reversed(c)) for c in reversed(cs)]
def stroke(title,paths,part,time,background=False):steps.append(dict(kind='stroke',title=title,paths=paths,tool='black',part=part,sourceTime=time,**({'background':True} if background else {})))
def colour(title,d,tool,part,time,regions=None,background=False):
    step=dict(kind='color',title=title,d=d,tool=tool,fill=P[tool]['color'],part=part,sourceTime=time,**({'background':True} if background else {}))
    if regions:step['regions']=regions
    steps.append(step)
def oval(x,y,rx,ry):
    k=.55228475
    return path([((x+rx,y),(x+rx,y+k*ry),(x+k*rx,y+ry),(x,y+ry)),((x,y+ry),(x-k*rx,y+ry),(x-rx,y+k*ry),(x-rx,y)),((x-rx,y),(x-rx,y-k*ry),(x-k*rx,y-ry),(x,y-ry)),((x,y-ry),(x+k*rx,y-ry),(x+rx,y-k*ry),(x+rx,y))],True)

separator=((145,470),(190,519),(220,597),(225,690))
crown=((145,470),(215,398),(318,396),(374,441))
head_side=((374,441),(451,496),(401,610),(354,643))
head_lower=((354,643),(316,674),(260,693),(225,690))
head=path([crown,head_side,head_lower,*rev([separator])],True)
eye=oval(274,496,39,41);pupil=oval(274,496,17,18)
beak_outer=((145,470),(110,500),(77,577),(99,643))
beak_join=at(separator,.55)
upper_inner=((99,643),(120,595),(166,548),beak_join)
upper_beak=path([beak_outer,upper_inner,*rev([section(separator,0,.55)])],True)
lower_inner=(beak_join,(214,593),(188,631),(149,612))
lower_outer=((149,612),(150,653),(185,677),(225,690))
lower_beak=path([lower_inner,lower_outer,*rev([section(separator,.55,1)])],True)
nostril=oval(133,531,4.5,10)

ca,cb=at(crown,.80),at(crown,.99)
crest_tall=[(ca,(351,394),(368,355),(360,332)),((360,332),(403,349),(421,397),cb)]
crest1=path(crest_tall)+ ' '+curve(tuple(reversed(section(crown,.80,.99))))+' Z'
ce=at(head_side,.24)
crest_small=[(cb,(403,436),(426,411),(431,388)),((431,388),(458,416),(466,461),ce)]
crest2=path(crest_small)+' '+curve(tuple(reversed(section(head_side,0,.24))))+' '+curve(tuple(reversed(section(crown,.99,1))))+' Z'

r=at(head_side,.82);n=at(head_lower,.65);q=at(head_lower,.06)
w=(543,725)
back=(r,(r[0]+(w[0]-r[0])/3,r[1]+(w[1]-r[1])/3),(r[0]+2*(w[0]-r[0])/3,r[1]+2*(w[1]-r[1])/3),w)
belly=[(n,(257,759),(312,811),(386,808)),((386,808),(467,816),(527,786),w)]
body=path([back,*rev(belly),*rev([section(head_lower,0,.65)]),*rev([section(head_side,.82,1)])],True)
wing_outer=[(q,(326,696),(345,741),(389,748)),((389,748),(448,760),(506,738),w)]
wing=path(wing_outer)+' '+curve(tuple(reversed(back)))+' '+curve(section(head_side,.82,1))+' '+curve(section(head_lower,0,.06))+' Z'
feather_end=at(wing_outer[1],.54)
feathers=['M433 689 C466 703 505 717 543 725',f'M409 713 C435 727 459 738 {xy(feather_end)}']
d=at(belly[1],.68)
tail_curves=[(w,(590,737),(646,747),(660,776)),((660,776),(682,811),(631,823),(597,785)),((597,785),(634,840),(593,860),(565,817)),((565,817),(537,784),(528,781),d)]
tail=path(tail_curves)+' '+curve(section(belly[1],.68,1))+' Z'

la,lc=at(belly[0],.61),at(belly[0],.82)
ra,rc=at(belly[1],.02),at(belly[1],.20)
left_foot=[(la,(280,834),(284,860),(318,866)),((318,866),(337,867),(338,826),lc)]
right_foot=[(ra,(370,839),(360,867),(384,880)),((384,880),(407,891),(418,843),rc)]
left_region=path(left_foot)+' '+curve(tuple(reversed(section(belly[0],.61,.82))))+' Z'
right_region=path(right_foot)+' '+curve(tuple(reversed(section(belly[1],.02,.20))))+' Z'
branch_top=((140,886),(297,742),(421,779),(598,915))
branch_bottom=((164,925),(310,780),(416,823),(557,961))
branch=path([branch_top])+ ' L557 961 '+curve(tuple(reversed(branch_bottom)))+' Z'

stroke('Первая плавная дуга — граница клюва',[path([separator])],'beak-border',.6)
stroke('Округлый силуэт головы',[path([crown,head_side,head_lower])],'head',1.8)
stroke('Один большой круглый глаз',[dict(d=eye,part='eye')],'eye',2.7)
colour('Чёрный зрачок внутри белого глазика',pupil,'black','eye',3.4)
stroke('Длинный загнутый клюв',[path([beak_outer,upper_inner])],'upper-beak',4.4)
stroke('Короткий крючок и нижняя часть клюва',[path([lower_inner,lower_outer])],'lower-beak',5)
stroke('Одна маленькая ноздря',[dict(d=nostril,fill=P['black']['color'],strokeWidth=1.2)],'nostril',5.5)
stroke('Первое длинное перо хохолка',[path(crest_tall)],'crest-tall',6)
stroke('Второе короткое перо хохолка',[path(crest_small)],'crest-small',6.5)
stroke('Спинка, грудка и круглый животик',[path([back]),path(belly)],'body',7.6)
stroke('Большая плавная дуга крыла',[path(wing_outer)],'wing',8.4)
stroke('Две линии перьев внутри крыла',feathers,'wing-feathers',8.9)
stroke('Хвост из двух округлых перьев',[path(tail_curves)],'tail',9.5)
stroke('Две короткие лапки',[path(left_foot),path(right_foot)],'feet',10.6)
stroke('По одной линии между пальчиками',['M328 820 Q312 843 318 866','M405 832 Q388 852 384 880'],'toes',11)
stroke('Широкая изогнутая ветка под лапками',[dict(d=branch,occlusion=dict(afterStep=0,d=body+' '+left_region+' '+right_region))],'branch',12,True)
colour('Обе части клюва — красным',upper_beak+' '+lower_beak,'red','beak',13.5,[dict(d=upper_beak,part='upper-beak'),dict(d=lower_beak,part='lower-beak')])
colour('Оба пера хохолка — жёлтым',crest1+' '+crest2,'yellow','crest',15,[dict(d=crest1,part='crest-tall'),dict(d=crest2,part='crest-small')])
colour('Крыло — зелёным',wing,'green','wing',16.6)
colour('Грудка и животик — жёлтым',body+' '+wing,'yellow','body',18.5);steps[-1]['clip']=body
colour('Обе лапки — красным',left_region+' '+right_region,'red','feet',20,[dict(d=left_region,part='left-foot'),dict(d=right_region,part='right-foot')])
colour('Голова — синим, глазик оставляем белым',head+' '+eye,'blue','head',22.5);steps[-1]['clip']=head
colour('Хвост — синим',tail,'blue','tail',24)
colour('Ветка — коричневым, лапки не закрашиваем',branch+' '+body+' '+left_region+' '+right_region,'brown','branch',26.5,background=True);steps[-1]['clip']=branch
lesson=dict(id='blue_parrot_perch',title='Синий попугай на ветке',viewBox='65 230 635 765',paperOrientation='portrait',stepOrder='authored',progressRevision=1,palette=['black','red','yellow','green','blue','brown'],steps=steps,
finale=dict(type='perched-parrot',eye=dict(part='eye',centre=[274,496],radius=[39,41],headPart='head',textureOffset=[-46,-94],patchColor=P['blue']['color']),crest=[dict(part='crest-tall',root=ca[1],lift=.75),dict(part='crest-small',root=cb[1],lift=.75)],tail=dict(part='tail',root=543,lift=.65)),
source=dict(title='Синий попугай на ветке — видео владельца от 3 декабря',duration=27.44458,frameSize=[720,1280],note='Порядок видео: граница клюва, голова, глаз и зрачок, обе части клюва, ноздря, два пера хохолка, туловище, крыло, два пера хвоста, лапки и ветка. Затем красный клюв, жёлтый хохолок, зелёное крыло, жёлтая грудка, красные лапки, синяя голова и хвост, коричневая ветка. Шесть обычных карандашей, глаз и открытое пространство между половинками клюва остаются белыми.'))
(BASE/'lessons/blue_parrot_perch.json').write_text(json.dumps(lesson,ensure_ascii=False,indent=2)+'\n')
print('Built blue parrot:',len(steps),'steps')
