"""Мои слова поверх скана: SCANS=папка python3 overlay.py out.png слово,слово (нужны numpy, scipy, Pillow)"""
from pages import *
WS=sys.argv[2].split(',');sys.argv[2:]=[];P={(k,n):(v[0],v[1],i) for k,v in P.items() for n,i in enumerate(v[2].split(',')) if i.split()[0] in WS}
H=Hand();cells=[];only=list(P)
for pg in only:
  y0,f,ws=P[pg];im=Image.open(f'{SCANS}/p-{pg[0]:03d}.jpg').convert('L')
  for it in ws.split(','):
    w,y=it.split();b=y0+float(y)*f;L=pts(H.word(w)['paths']);A=np.array([q for l in L for q in l])
    x0=300;y1=int(b)-170;W=int((A[:,0].max()-A[:,0].min())*2.35+330)
    c=im.crop((x0,y1,x0+W,y1+290));ink=np.array(c)<110
    D=np.minimum(edt(~ink),14);best=(9e9,)
    # центр линии: расстояние до фона внутри чернил даёт центр штриха
    C=np.minimum(edt(ink),4);S=D-C
    for s in np.arange(1.95,2.3,.025):
      B=A*s;B[:,0]-=B[:,0].min()
      for dy in range(-12,13,3):
        yy=np.clip((B[:,1]+170+dy).astype(int),0,289)
        for dx in range(5,W-int(B[:,0].max())-5,4):
          v=S[yy,np.clip((B[:,0]+dx).astype(int),0,W-1)].mean()
          if v<best[0]:best=(v,s,dx,dy)
    v,s,dx,dy=best
    for ss in np.arange(s-.02,s+.021,.01):
      for ddy in range(dy-3,dy+4):
        for ddx in range(dx-5,dx+6):
          B=A*ss;X=np.clip((B[:,0]-A[:,0].min()*ss+ddx).astype(int),0,W-1);Y=np.clip((B[:,1]+170+ddy).astype(int),0,289)
          q=S[Y,X].mean()
          if q<best[0]:best=(q,ss,ddx,ddy)
    v,s,dx,dy=best;ox=dx-A[:,0].min()*s
    X=np.clip((A[:,0]*s+ox).astype(int),0,W-1);Y=np.clip((A[:,1]*s+170+dy).astype(int),0,289);d=D[Y,X]
    print(pg,w,'мимо чернил %d%%'%(100*(d>2).mean()),'масштаб %.2f'%s)
    c=c.resize((W*2,580)).point(lambda v:255-(255-v)//2).convert('RGB');g=ImageDraw.Draw(c)
    for l in L:g.line([((x*s+ox)*2,(yy*s+170+dy)*2) for x,yy in l],fill=(220,0,0),width=3)
    cells.append(c.crop((0,60,min(W*2,int((A[:,0].max()*s+ox+40)*2)),540)))
x=y=0;O=Image.new('RGB',(2400,480*30),'white')
for c in cells:
  if x+c.width>2400:x=0;y+=480
  O.paste(c,(x,y));x+=c.width+10
O.crop((0,0,2400,y+480)).save(sys.argv[1])
