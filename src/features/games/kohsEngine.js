// «Узоры из кубиков». Method, ladder and sources — docs/games-kohs.md.
// A pattern is read row by row: 0 white, 1 blue, a b c d — two-coloured with the blue corner
// top left, top right, bottom right, bottom left (a cube 't' turned 0–3 quarters).
// lines on the sample: 2 — full, 1 — ticks at the edges, 0 — none; floor — the pattern lies on the board.
// No pinwheels with bent or long arms: they look like a swastika (the owner spotted one on 2027-01-02).
// Patterns of a step go from simple to hard; a word after a pattern is its name for the child.
const T='abcd';
const STEPS=[
  {n:2,lines:2,floor:true,p:['1001','1100','1101','0111','1010','1000']},
  {n:2,lines:2,floor:true,p:['100a','1a00','cd11 house','c0ba','cdba rhombus','bacd']},
  {n:2,lines:2,p:['0110','1110','0010','0011','1011','0101']},
  {n:2,lines:2,p:['1b00','110a','0c11','cd00','11ba','c11a']},
  {n:2,lines:2,p:['0dba','cdb1','cdcd tree','abdc','dcab butterfly','cdab']},
  {n:2,lines:0,p:['cb0a','a1ad','cbcb','bcad pinwheel','1b0b','1c0c']},
  {n:2,lines:1,p:['00ba','11dc','0cc1','cd11 house','cdba rhombus','abdc']},
  {n:2,lines:0,p:['1aa0','11ba','c11a','dcab butterfly','bacd','cdab']},
  {n:3,lines:2,p:['010111010 cross','c1d010010 arrow','c1d111101 house','0c0010b1a boat','a0b010d0c','0d0c1a0b0 star']},
  {n:3,lines:1,p:['c0dd1ca0b','cbda1cbda','d1cd0cb0a','111a0bd1c','bacd1bacd','b1a010c1d spool']},
  {n:3,lines:0,p:['bccb1daad','a0ba1bd0c','a1bb1ad1c','c1d101b1a ring','ab1dca1a0','1dcbabcd0']},
  {n:4,lines:2,p:['10a1d110011b1c01','0cd00ba00cd0c11d','0cd0c11d11111001 house','0cd0c11dc11d0110 tree','0cd0c00db00a0ba0','dcdc0dc00ab0abab']},
  {n:4,lines:1,p:['b00a1cd11ba1c00d','d00cd11ca11ba00b','0ad0c11bd11a0bc0','0cd0ccddbbaa0ba0','cabdcabdbdcabdca','cdcd1111b11a0ba0 heart']},
  {n:4,lines:0,p:['00a0d110011b0c00','dabcc11db11aadcb','a00b0da00cb0d00c','0cd01ab1bcdadbac','1dc1b11ac11d1ab1 butterfly','abab0cd00ba0dcdc']},
  {n:5,lines:2,p:['d000c1d0c11111110101b111a cat','001000c1d001110c111d1a0b1 rocket','0cd0cc11d111111b11a10ba0b fish','ca0bd1d0c11a0b1bd0ca0b1a0','1dcab11a00ba0cd00c11dcab1','00c1d0cab1ca0ca1dcacb1ac1']},
  {n:5,lines:1,p:['0c1d00b1a00c1d0c111dab1ab','0c1dbc111d11abab1d00dba00','dc1d01aba0a000c0cdc10b1ab','1abdca0c1a0c1a0c1a0cabdc1','11a0b1acdcacab10bdc1dc11a','cab1d1dcabab1dcdcab1b1dca']},
  {n:5,lines:0,p:['ba0bad000c1d0c11a0b11d0c1','c1a0b11d00ab1dc00b1ad0ca0','abd00dca0c1a0c1a0cab00bdc','0cd0bc11dcb1ab10bd0bdc1dc','1acdcacab1ca00bbd0cdc1db1','c1aba1acd0ac1ac0bac1cdc1a']},
];
export const KOHS_STEPS=Object.freeze(Object.fromEntries(STEPS.map((item,i)=>[i+1,{size:item.n,lines:item.lines,floor:item.floor===true,patterns:item.p.map(text=>text.split(' ')[0])}])));
// The adult picks a level by its name; the steps inside follow by themselves, the level never does.
export const KOHS_LEVELS=Object.freeze([
  {id:'beginner',from:1,to:5},{id:'amateur',from:6,to:8},{id:'expert',from:9,to:11},{id:'master',from:12,to:14},
  {id:'grandmaster',from:15,to:17},
]);
// Patterns solved before the next ones get harder; a 5 × 5 one takes about fifty moves.
export const kohsEnough=step=>KOHS_STEPS[step].size===5?3:5;
export const kohsLevel=step=>KOHS_LEVELS.find(level=>step<=level.to);

// Six patterns of a step, then their turns, reflections and colour swaps: as many two-coloured
// cubes and hidden joints, so the difficulty is the same.
const change=(pattern,map)=>Array.from(pattern,code=>map[code]??code).join('');
const turn=pattern=>{
  const n=Math.sqrt(pattern.length);
  return change(Array.from(pattern,(_,i)=>pattern[(n-1-i%n)*n+Math.floor(i/n)]),{a:'b',b:'c',c:'d',d:'a'});
};
const flip=pattern=>{
  const n=Math.sqrt(pattern.length);
  return change(Array.from(pattern,(_,i)=>pattern[Math.floor(i/n)*n+n-1-i%n]),{a:'b',b:'a',c:'d',d:'c'});
};
const swap=pattern=>change(pattern,{0:'1',1:'0',a:'c',c:'a',b:'d',d:'b'});
const forms=pattern=>[pattern,turn(turn(pattern)),turn(pattern),turn(turn(turn(pattern)))].flatMap(item=>[swap(item),item,swap(flip(item)),flip(item)]);
const queues={};
export function kohsQueue(step) {
  if(queues[step])return queues[step];
  const {patterns}=KOHS_STEPS[step],seen=new Set(patterns);
  const queue=STEPS[step-1].p.map((text,base)=>({pattern:patterns[base],name:text.split(' ')[1]??null,base}));
  for(let lap=0;lap<16;lap++)patterns.forEach((pattern,base)=>{
    const fresh=forms(pattern).find(form=>!seen.has(form));
    if(fresh){seen.add(fresh);queue.push({pattern:fresh,name:null,base});}
  });
  return queues[step]=queue;
}
export const kohsItem=(step,index)=>kohsQueue(step)[index%kohsQueue(step).length];

export const cubeOf=code=>T.includes(code)?{kind:'t',turns:T.indexOf(code)}:{kind:code,turns:0};
const codeOf=cube=>!cube?null:cube.kind==='t'?T[cube.turns%4]:cube.kind;
export const kohsTarget=state=>Array.from(state.pattern).findIndex((code,i)=>codeOf(state.cells[i])!==code);
const mostLines=state=>KOHS_STEPS[state.step].lines===2||state.lines;

// moves, ms, helped (any hint was asked for) are for the adult's summary; ms is null when the time is not known.
export function createKohs({step=1,index=0,cells,lines=false,shown=false,helped=false,moves=0,ms=0,solved=false}={}) {
  const {pattern,name,base}=kohsItem(step,index);
  const state={step,index,pattern,name,base,size:KOHS_STEPS[step].size,lines,shown,helped,moves,ms,picked:null,hint:0,
    cells:solved?Array.from(pattern,cubeOf):cells??Array(pattern.length).fill(null)};
  return {...state,phase:kohsTarget(state)<0?'ready':'playing'};
}
function placed(state,cells) {
  const next={...state,cells,picked:null,hint:0,moves:state.moves+1};
  return kohsTarget(next)<0?{...next,phase:'ready'}:next;
}
const replaced=(cells,index,cube)=>cells.map((old,i)=>i===index?cube:old);
export function kohsReducer(state,action) {
  if(action.type==='bell'&&state.phase==='ready')return {...state,phase:'celebrating'};
  if(action.type==='celebrated'&&state.phase==='celebrating')return {...state,phase:'finished'};
  if(state.phase!=='playing')return state;
  if(action.type==='pick')return {...state,picked:state.picked===action.kind?null:action.kind};
  if(action.type==='lift')return {...state,picked:null,hint:0};
  if(action.type==='tap') {
    const cube=state.cells[action.index],turned=cube?.kind==='t'&&{kind:'t',turns:cube.turns+1};
    if(state.picked)return placed(state,replaced(state.cells,action.index,state.picked==='t'&&turned?turned:{kind:state.picked,turns:0}));
    return turned?placed(state,replaced(state.cells,action.index,turned)):state;
  }
  // from — a cell or null for the tray; to — a cell or null for outside the board.
  if(action.type==='drop') {
    const {cube,from,to}=action;
    if(from===to||(from===null&&to===null))return state;
    const cells=from===null?state.cells:replaced(state.cells,from,null);
    return placed(state,to===null?cells:replaced(cells,to,cube));
  }
  if(action.type==='hint') {
    // Lines on the sample, then the cell to look at, then the cube itself. The child places it.
    if(!mostLines(state))return {...state,picked:null,lines:true,helped:true};
    const hint=Math.min(2,state.hint+1);
    return {...state,picked:null,hint,helped:true,shown:state.shown||hint===2};
  }
  return state;
}

// Progress: the level, the step of every level, patterns solved on every step and the place in the queue.
// The adult never sees the steps: after every few patterns the next ones get harder, up to the end of the level.
const saveKey=studentId=>`games:kohs:${studentId}`;
const emptyProgress=()=>({level:'beginner',steps:Object.fromEntries(KOHS_LEVELS.map(level=>[level.id,level.from])),solved:{},next:{},stats:{}});
export const kohsStep=progress=>progress.steps[progress.level];
export const kohsMastered=progress=>{
  const step=kohsStep(progress);
  return step===kohsLevel(step).to&&(progress.solved[step]??0)>=kohsEnough(step);
};
// A pattern where the hint showed the cube does not make the next ones harder.
export function kohsSolved(progress,{step,index,shown}) {
  const level=kohsLevel(step),solved=(progress.solved[step]??0)+(shown?0:1);
  const up=!shown&&solved>=kohsEnough(step)&&step<level.to;
  return {...progress,solved:{...progress.solved,[step]:solved},next:{...progress.next,[step]:index+1},steps:{...progress.steps,[level.id]:up?step+1:step}};
}

// The adult's summary: on every step the last ten patterns made without hints, as [time, needed moves, extra moves].
const KEPT=10;
// A cube is one move, a quarter turn one more: nobody can do with fewer.
export const kohsNeeded=pattern=>Array.from(pattern).reduce((sum,code)=>sum+1+cubeOf(code).turns,0);
export function kohsRecorded(progress,{step,pattern,helped,moves,ms}) {
  const {alone=0,helped:hinted=0,last=[]}=progress.stats[step]??{};
  let now={alone,helped:hinted+1,last};
  if(!helped) {
    const needed=kohsNeeded(pattern);
    now={alone:alone+1,helped:hinted,last:ms===null?last:[...last,[Math.round(ms),needed,Math.max(0,moves-needed)]].slice(-KEPT)};
  }
  return {...progress,stats:{...progress.stats,[step]:now}};
}
const median=list=>{
  const sorted=[...list].sort((a,b)=>a-b),half=sorted.length>>1;
  return sorted.length%2?sorted[half]:(sorted[half-1]+sorted[half])/2;
};
const sum=(list,key)=>list.reduce((total,item)=>total+(item?.[key]??0),0);
export const KOHS_COMPARED=3;
export function kohsSummary({stats}) {
  const all=Object.values(stats);
  // Patterns laid right on the picture (steps 1, 2) say nothing about cutting a whole into parts.
  const groups=Object.entries(KOHS_STEPS).filter(([,item])=>!item.floor).map(([step,{size,lines}])=>({size,lines,last:stats[step]?.last??[]}));
  const rows=[...new Set(groups.map(item=>item.size))].map(size=>{
    const of=lines=>groups.filter(item=>item.size===size&&(lines===undefined||item.lines===lines)).flatMap(item=>item.last);
    const speed=lines=>{const last=of(lines);return last.length?{count:last.length,seconds:median(last.map(([ms,needed])=>ms/needed))/1000}:null;};
    const last=of();
    return {size,lines:speed(2),ticks:speed(1),none:speed(0),count:last.length,extra:last.length?median(last.map(item=>item[2])):null,
      extraShare:last.length?median(last.map(([,needed,extra])=>extra/needed)):null};
  }).filter(row=>row.count);
  // The biggest board tells most; on 2 × 2 there is hardly anything to cut.
  const big=rows.filter(row=>row.size>2),enough=item=>item?.count>=KOHS_COMPARED;
  const compared=[...big].reverse().find(row=>enough(row.lines)&&enough(row.none));
  const tried=[...big].reverse().find(row=>row.count>=KOHS_COMPARED);
  return {alone:sum(all,'alone'),helped:sum(all,'helped'),rows,
    slower:compared?{size:compared.size,times:compared.none.seconds/compared.lines.seconds}:null,
    extra:tried?{size:tried.size,share:tried.extraShare}:null};
}
export const clearKohsSummary=progress=>({...progress,stats:{}});

export const kohsLevelStarted=progress=>kohsStep(progress)>kohsLevel(kohsStep(progress)).from;
export function restartKohsLevel(progress) {
  const {id,from,to}=kohsLevel(kohsStep(progress));
  const solved=Object.fromEntries(Object.entries(progress.solved).filter(([step])=>step<from||step>to));
  return {...progress,solved,steps:{...progress.steps,[id]:from}};
}
const count=value=>Number.isInteger(value)&&value>=0;
const goodStats=item=>count(item?.alone)&&count(item.helped)&&Array.isArray(item.last)&&item.last.length<=KEPT
  &&item.last.every(record=>Array.isArray(record)&&record.length===3&&record.every(count)&&record[1]>0);
const goodCube=cube=>cube===null||(['0','1','t'].includes(cube?.kind)&&count(cube.turns));
export function loadKohs(studentId,storage) {
  const progress=emptyProgress();
  let round=null;
  try {
    const saved=JSON.parse((storage??globalThis.localStorage).getItem(saveKey(studentId)));
    if(KOHS_LEVELS.some(level=>level.id===saved?.level))progress.level=saved.level;
    for(const {id,from,to} of KOHS_LEVELS){const step=saved?.steps?.[id];if(count(step)&&step>=from&&step<=to)progress.steps[id]=step;}
    for(const step of Object.keys(KOHS_STEPS)) {
      // 1.1.474 kept a list of patterns in `alone`.
      const solved=saved?.solved?.[step]??saved?.alone?.[step]?.length;
      if(count(solved))progress.solved[step]=solved;
      if(count(saved?.next?.[step]))progress.next[step]=saved.next[step];
      if(goodStats(saved?.stats?.[step]))progress.stats[step]=saved.stats[step];
    }
    const old=saved?.round;
    if(old&&Object.hasOwn(KOHS_STEPS,old.step)&&count(old.index)&&Array.isArray(old.cells)&&old.cells.length===KOHS_STEPS[old.step].size**2&&old.cells.every(goodCube))
      round={step:Number(old.step),index:old.index,cells:old.cells,lines:old.lines===true,shown:old.shown===true,helped:old.helped===true,moves:count(old.moves)?old.moves:0,ms:count(old.ms)?old.ms:null};
  } catch { /* storage is off or the record is damaged: start afresh */ }
  return {progress,round};
}
export function saveKohs(studentId,progress,round,storage) {
  try{(storage??globalThis.localStorage).setItem(saveKey(studentId),JSON.stringify({...progress,round}));}catch{ /* play on without saving */ }
}
