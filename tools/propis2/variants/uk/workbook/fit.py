"""Измерить шаг каждой пары по сканам: SCANS=папка python3 fit.py out 0..3 (4 части параллельно) -> out0..out3 (JSON)"""
from pages import *
import json;out=sys.argv[1];K=int(sys.argv[2])
from collections import defaultdict
H=Hand();R=[];bad=[]
def base(w,d): # точки букв без соединений
  n=[]
  for f,x in zip(d['forms'],d['at']): n.append(np.array([(q[0]+x,q[1]) for l in pts(FORMS[f]['paths']) for q in l]))
  return n
for pg,(y0,f,ws) in list(P.items())[K::4]:
  im=Image.open(f'{SCANS}/p-{pg:03d}.jpg').convert('L')
  for it in ws.split(','):
    w,y=it.split();b=y0+float(y)*f;d=H.word(w);n=base(w,d);A=np.concatenate(n);mn=A[:,0].min()
    x0=250;y1=int(b)-170;W=int((A[:,0].max()-mn)*2.35+380);c=np.array(im.crop((x0,y1,x0+W,y1+290)));ink=c<110
    # толстые штрихи: тонкие косые линейки мешают, убираем размыканием
    di=edt(ink);core=di>3.2;ink2=edt(~core)<4.2;S=np.minimum(edt(~ink2),14)-np.minimum(edt(ink2),4)
    def val(B,s,dx,dy): return S[np.clip((B[:,1]*s+170+dy).astype(int),0,289),np.clip((B[:,0]*s+dx).astype(int),0,W-1)]
    off=[0.]*len(n);s0=(9e9,)
    for it2 in range(3):
      B=np.concatenate([m+[o,0] for m,o in zip(n,off)]);best=(9e9,)
      for s in ([2.0] if it2==0 else np.arange(1.96,2.05,.01)):
        for dy in range(-10,11,2 if it2==0 else 1):
          rng=range(-30,W-int((A[:,0].max()-mn)*s)+20,3) if it2==0 else range(int(s0[2]+mn*s0[1])-6,int(s0[2]+mn*s0[1])+7)
          for dx in rng:
            v=val(B,s,dx-mn*s,dy).mean()
            if v<best[0]:best=(v,s,dx-mn*s,dy)
      s0=best;_,s,dx,dy=best
      for i,m in enumerate(n):
        cs=[(val(m+[o,0],s,dx,dy).mean()+.03*abs(o-off[i]),o) for o in np.arange(off[i]-11,off[i]+11.1,.25)];off[i]=min(cs)[1]
    q=[val(m+[o,0],s,dx,dy).mean() for m,o in zip(n,off)]
    for i in range(len(n)-1):
      a,bf=d['forms'][i],d['forms'][i+1];ex,ey,run,*_=H.join(a,bf,w[i],w[i+1])
      R.append(dict(ny=float(xy(FORMS[bf]['paths'][0])[1]),w=w,pg=pg,p=w[i:i+2],top=ey<-10,a=a,b=bf,run=round(float(run+off[i+1]-off[i]),2),was=round(float(run),2),how=d['how'][i][3:],q=round(float(max(q[i],q[i+1])),2)))
json.dump(R,open(out+str(K),'w'),ensure_ascii=False)
