// Own boards for «Выезд»: random placements, full breadth-first search, no car that does not matter.
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {writeFileSync} from 'node:fs';
const STEPS=[
 {n:4,min:2,max:2,cars:[2,3],want:12},{n:4,min:3,max:3,cars:[3,4],want:12},{n:4,min:4,max:5,cars:[3,5],want:12},
 {n:5,min:5,max:6,cars:[4,7],want:12},{n:5,min:7,max:9,cars:[5,8],want:12},
 {n:6,min:10,max:12,cars:[7,10],want:12},{n:6,min:13,max:15,cars:[8,11],want:12},
 {n:6,min:16,max:19,cars:[8,12],want:10},{n:6,min:20,max:26,cars:[8,13],want:10}];
// car: [horizontal, length, line, position]; car 0 — ours. A move — one car, any distance.
function grid(cars,pos,n){const g=new Int8Array(n*n).fill(-1);cars.forEach((c,i)=>{for(let k=0;k<c[1];k++)g[c[0]?c[2]*n+pos[i]+k:(pos[i]+k)*n+c[2]]=i});return g}
function next(cars,pos,n){const g=grid(cars,pos,n),out=[];cars.forEach((c,i)=>{const at=p=>c[0]?g[c[2]*n+p]:g[p*n+c[2]];
 for(let p=pos[i]-1;p>=0&&at(p)<0;p--)out.push([i,p]);for(let p=pos[i]+1;p+c[1]<=n&&at(p+c[1]-1)<0;p++)out.push([i,p])});return out}
// Distances to the nearest solved state for the whole component.
function component(cars,n,limit){const key=p=>p.join(''),start=cars.map(c=>c[3]),seen=new Map([[key(start),0]]),all=[start],links=[];
 for(let i=0;i<all.length;i++){links.push([]);for(const[c,p]of next(cars,all[i],n)){const q=[...all[i]];q[c]=p;const k=key(q);let id=seen.get(k);if(id===undefined){id=all.length;seen.set(k,id);all.push(q);if(id>limit)return null}links[i].push(id)}}
 const d=new Int16Array(all.length).fill(-1),queue=[];all.forEach((p,i)=>{if(p[0]===n-cars[0][1]){d[i]=0;queue.push(i)}});
 for(let i=0;i<queue.length;i++)for(const j of links[queue[i]])if(d[j]<0){d[j]=d[queue[i]]+1;queue.push(j)}
 return{all,d}}
const solve=(cars,n)=>{const c=component(cars,n,60000);return c?c.d[0]:-1};
if(isMainThread){const t=Date.now(),res=await Promise.all(STEPS.map((_,i)=>new Promise(r=>{new Worker(new URL(import.meta.url),{workerData:i}).on('message',r)})));
 writeFileSync(new URL('boards.json',import.meta.url),JSON.stringify(res));res.forEach((r,i)=>console.log(i+1,r.length,r.map(b=>b.moves+'/'+b.cars.length).join(' ')));console.log(Date.now()-t,'ms')}
else{const S=STEPS[workerData],{n}=S;let seed=20270101+workerData*977;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647,R=(a,b)=>a+Math.floor(rnd()*(b-a+1));
 const found=[],shapes=new Set(),end=Date.now()+50000,row=n===4?1:2;
 while(found.length<S.want&&Date.now()<end){
  const cars=[[1,2,row,R(0,n-3)]],g=grid(cars,[cars[0][3]],n),want=R(...S.cars);
  for(let tries=0;cars.length<want&&tries<80;tries++){const h=R(0,1),len=n>4&&rnd()<.3?3:2,line=R(0,n-1),p=R(0,n-len);if(h&&line===row)continue;
   const cells=Array.from({length:len},(_,k)=>h?line*n+p+k:(p+k)*n+line);if(cells.some(c=>g[c]>=0))continue;cells.forEach(c=>g[c]=cars.length);cars.push([h,len,line,p])}
  const c=component(cars,n,25000);if(!c)continue;
  const fit=[];c.d.forEach((d,i)=>{if(d>=S.min&&d<=S.max&&c.all[i][0]<=n-3+(n===4?0:0))fit.push(i)});if(!fit.length)continue;
  // Prefer the longest way the step allows.
  const best=Math.max(...fit.map(i=>c.d[i])),pick=fit.filter(i=>c.d[i]>=best-(S.max-S.min>1?1:0)),i=pick[R(0,pick.length-1)];
  let board=cars.map((x,k)=>[x[0],x[1],x[2],c.all[i][k]]),moves=c.d[i];
  for(let k=board.length-1;k>0;k--){const less=board.filter((_,j)=>j!==k);if(solve(less,n)===moves)board=less}
  const shape=board.map(x=>x.slice(0,3).join('')).sort().join();if(shapes.has(shape))continue;
  if(solve(board,n)!==moves)continue;shapes.add(shape);found.push({n,moves,cars:board})}
 found.sort((a,b)=>a.moves-b.moves||a.cars.length-b.cars.length);parentPort.postMessage(found)}
