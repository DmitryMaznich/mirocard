// «Начинающий», 4×4: every placement of two and three cars in the way; each car is needed.
import {writeFileSync} from 'node:fs';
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

const n=4,row=1,places=[];
for(const h of[0,1])for(const len of h?[2,3]:[2])for(let line=0;line<n;line++)for(let at=0;at+len<=n;at++)if(!(h&&line===row))places.push([h,len,line,at]);
const cellsOf=c=>Array.from({length:c[1]},(_,k)=>c[0]?c[2]*n+c[3]+k:(c[3]+k)*n+c[2]),res={2:[],3:[]};
for(const own of[0,1]){const ours=[1,2,row,own];
 const go=(from,cars,taken)=>{if(cars.length>2){const m=solve(cars,n);if(m===cars.length&&cars.every((_,k)=>!k||solve(cars.filter((_,x)=>x!==k),n)<m))res[cars.length-1].push({n,moves:m,chain:cars.slice(1).filter(c=>c[0]).length,cars:[...cars]})}
  if(cars.length<4)for(let i=from;i<places.length;i++){const cs=cellsOf(places[i]);if(cs.every(c=>!taken.has(c)))go(i+1,[...cars,places[i]],new Set([...taken,...cs]))}};
 go(0,[ours],new Set(cellsOf(ours)))}
for(const k of[2,3]){const by={};res[k].forEach(b=>by[b.chain]=(by[b.chain]||0)+1);console.log(k,res[k].length,by)}
// Alternate kinds, spread over the list so that neighbours differ.
const pick=(l,chain,count)=>{const a=l.filter(b=>b.chain===chain);return Array.from({length:Math.min(count,a.length)},(_,i)=>a[Math.floor(i*a.length/Math.min(count,a.length))])};
const mix=(p,q)=>Array.from({length:Math.max(p.length,q.length)},(_,i)=>[p[i],q[i]]).flat().filter(Boolean);
writeFileSync(new URL('boards5.json',import.meta.url),JSON.stringify([mix(pick(res[2],0,4),pick(res[2],1,6)),mix(pick(res[3],1,8),pick(res[3],2,8))]));
