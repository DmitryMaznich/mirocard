// «Выезд»: slide the cars away and let the taxi out. Method, levels and the board generators — docs/games-exit.md.
// A board is "moves:cars", a car is four digits: along a row (1) or a column (0), length, its row/column, place.
// The taxi comes first. The number is the shortest solution; a move is one car by any number of cells.
const STEPS=[
 {n:4,p:["2:1211 0230", "2:1210 0220", "2:1210 0231", "2:1211 0231", "2:1210 0221", "2:1210 0230"]},
 {n:4,p:["3:1210 0220 0230", "3:1210 0220 1221", "3:1210 0220 0231", "3:1210 0220 1232", "3:1210 0221 0230", "3:1210 0230 1222", "3:1210 0221 0231", "3:1210 0230 1331", "3:1211 0230 1222", "3:1211 0230 1331"]},
 {n:4,p:["4:1210 0220 0230 1221", "4:1210 0220 1221 1231", "4:1210 0220 0230 1222", "4:1210 0220 1221 1232", "4:1210 0220 0230 1232", "4:1210 0220 1222 1232", "4:1210 0220 0231 1231", "4:1210 0230 1222 1232", "4:1210 0221 0230 1231", "4:1210 0230 1232 1321", "4:1210 0221 0231 1231", "4:1210 0230 1321 1331", "4:1211 0201 0230 1321", "4:1211 0230 1222 1331", "4:1211 0202 0230 1331", "4:1211 0230 1232 1321"]},
 {n:5,p:["5:1220 0232 1342 0221 0240 0242", "5:1220 1300 1231 1241 0231 0221", "5:1220 0242 0222 1213 1243 0232", "5:1222 1203 0241 1233 1241 0220 1243", "6:1221 0220 0233 0241 1203 0231", "6:1222 0201 1203 0220 0241 0243", "6:1221 0232 0220 1213 1340 1243", "6:1222 0223 1201 0240 1243 0242", "6:1222 0241 0220 1203 1232 0243", "6:1220 0210 1212 1341 0241 0232 0222", "6:1220 0213 1243 0220 0241 0222 1203", "6:1220 0232 1202 0242 0210 0223 1243"]},
 {n:5,p:["7:1220 0230 0222 1342 1201 1233 0200", "7:1221 0220 1243 1203 0232 1241 0202", "7:1220 1202 1342 0221 0213 0242 0200", "7:1221 0210 0241 1302 1232 0231 0243", "7:1221 0223 1202 0241 1243 0231 0210", "7:1220 1213 1240 1203 1242 0232 0242 0220", "7:1221 1312 0242 1342 0210 1230 1240 1302", "7:1220 1242 0221 1203 1232 0243 1201 0241", "7:1220 1311 1241 1202 0222 0233 0203 0241", "8:1221 1241 1203 0202 0220 0233 0241 0231", "8:1221 0223 0241 0210 0202 1233 1202 0231", "8:1220 0231 1202 0221 1243 0223 0242 0210"]},
 {n:6,p:["10:1223 0322 0333 0214 0350 1254", "10:1223 1203 0350 1201 0233 0222 1340 1244 1234", "10:1222 0340 0201 1254 0223 1243 0352 1212 0212", "10:1222 0233 1244 0204 0351 1253 0341 1251 0202", "10:1220 1244 1202 0350 1254 0224 0340 0221 0231", "11:1220 1352 0320 1340 0351 1204 0241", "11:1222 0333 0341 0323 0211 0252 0204 1254", "11:1221 1311 0313 0352 1200 0341 0224 1232 1254", "11:1220 1301 1253 0200 0340 0233 0351 0231 1244", "11:1222 0224 0351 0204 0234 0341 0220 1244 0213 1303", "11:1220 0332 0250 1353 0204 1202 1230 0253 1212 0214", "12:1220 0210 0352 0241 0220 0243 1203 1353 0231 0222"]},
 {n:6,p:["13:1220 0240 1201 0221 1340 0200 0352 0244", "13:1220 0351 1244 1230 1353 1332 0204 0221 1251", "13:1222 1343 1250 1201 0252 0341 0311 0224 0301", "13:1221 1343 1202 1200 0214 0240 1234 1353 0232 0350", "13:1220 1330 0232 0221 0224 0353 0200 1243 1202 0251", "14:1220 1353 1230 0340 0332 0214 0222", "14:1220 0232 1242 0321 0213 0252 1254 0342", "14:1220 0210 0231 1203 0303 0222 0220 0241 1243 0351", "14:1222 0343 0251 0230 1232 1230 0220 1204 0211 0253", "15:1220 1243 1352 0340 0214 0253 1300 0330", "15:1222 0310 1240 0341 1230 1251 0353 1204 0230 0223 0251"]},
 {n:6,p:["16:1220 1330 1244 0204 0331 0224 0351 0341 0221", "16:1220 0221 0342 0230 1300 1242 0240 1230 0204", "16:1221 0241 0244 1350 0231 0333 0220 1203 0302", "16:1220 1241 0342 0221 0204 1300 0332 1203 0252", "16:1221 0253 0213 1243 1204 0242 0251 1252 0330", "16:1220 0323 0233 0221 0210 1202 0231 0200 0252 0250", "16:1220 1300 0250 0342 1242 0232 0204 1203 1254 0221", "16:1222 0234 1244 1200 0311 0340 0250 1212 1350 1202", "16:1220 0251 1340 0254 0230 1204 1234 0320 1231 1251", "16:1220 0350 0234 1203 1350 1213 0242 0320 1244 0232", "16:1222 1301 0252 1343 1232 0340 0250 0203 0224 1254", "16:1220 1300 0230 1342 0250 0204 0352 0222 1211 1254"]},
 {n:6,p:["18:1221 1330 0232 0352 1253 1204 0224 0230 1243", "18:1222 1243 0251 1210 0212 0302 0242 1241 0220 0253 1204", "18:1221 0223 0341 0302 1310 1353 1302 1243 0250 0214 0253", "18:1220 0352 0210 0214 0242 1232 1204 1342 1254 0221 1202 1252", "18:1220 1243 0222 1302 1213 1250 0224 0254 1234 1210 0213 0232", "18:1222 1232 0341 1251 0234 1254 0210 0220 0212 1203 0253 0204", "19:1223 0322 1204 1233 1301 1350 0234 1244 0351", "19:1220 0230 1242 0210 1351 0320 0353 0251 0204 1204", "19:1221 0352 1243 0231 0210 1214 1331 1302 0242 0224", "19:1220 1213 0210 1204 0222 0244 0220 1341 0252 0254", "19:1222 1311 0234 1201 1203 0200 0341 1232 1244 0312 1251 0252", "21:1222 1202 0341 0310 1230 1244 0223 1352 1204 0251"]}];
export const EXIT_STEPS=Object.freeze(Object.fromEntries(STEPS.map((item,i)=>[i+1,{size:item.n,boards:item.p}])));
// The adult picks a level by its name; the steps inside follow by themselves, the level never does.
export const EXIT_LEVELS=Object.freeze([
  {id:'beginner',from:1,to:3},{id:'amateur',from:4,to:5},{id:'expert',from:6,to:7},{id:'master',from:8,to:9},
]);
// Boards solved before the next ones get harder: two with one car in the way, four with two, then five on every step.
export const exitEnough=step=>[2,4][step-1]??5;
export const exitLevel=step=>EXIT_LEVELS.find(level=>step<=level.to);

const parse=(text,size,flipped)=>{
  const [moves,cars]=text.split(':');
  return {size,moves:Number(moves),cars:cars.split(' ').map(code=>{
    const [across,length,line,at]=Array.from(code,Number);
    return across?{across:true,length,line:flipped?size-1-line:line,at}:{across:false,length,line,at:flipped?size-length-at:at};
  })};
};
// Every other board is turned upside down, on the second lap the others: as many moves, the way out now higher, now lower.
const queues={};
export function exitQueue(step) {
  if(queues[step])return queues[step];
  const {size,boards}=EXIT_STEPS[step],seen=new Set();
  return queues[step]=[0,1].flatMap(lap=>boards.map((text,i)=>parse(text,size,(i+lap)%2===1))).filter(board=>{
    const key=JSON.stringify(board.cars);
    return !seen.has(key)&&seen.add(key);
  });
}
export const exitItem=(step,index)=>exitQueue(step)[index%exitQueue(step).length];

// The cells of the lot: the number of the car there or -1; null when the cars overlap or stick out.
function gridOf({cars,size},places) {
  const grid=Array(size*size).fill(-1);
  for(const [i,{across,length,line}] of cars.entries())for(let k=0;k<length;k++) {
    const at=places[i]+k,cell=across?line*size+at:at*size+line;
    if(at<0||at>=size||grid[cell]>=0)return null;
    grid[cell]=i;
  }
  return grid;
}
// The first and the last place a car can slide to.
export function exitRange(board,places,index,grid=gridOf(board,places)) {
  const {across,length,line}=board.cars[index],{size}=board;
  const free=at=>at>=0&&at<size&&grid[across?line*size+at:at*size+line]<0;
  let from=places[index],to=from;
  while(free(from-1))from--;
  while(free(to+length))to++;
  return [from,to];
}
const exitEnd=board=>board.size-board.cars[0].length;
// The shortest way out of the current position: {moves, car, at} — its length and the first move.
export function solveExit(board,places) {
  const end=exitEnd(board),came=new Map([[places.join(),null]]),queue=[places];
  for(const current of queue) {
    if(current[0]===end) {
      let key=current.join(),step=came.get(key),first=null,moves=0;
      while(step){first=step;moves++;step=came.get(step.from);}
      return {moves,car:first?.car??0,at:first?.at??end};
    }
    const grid=gridOf(board,current),from=current.join();
    board.cars.forEach((_,car)=>{
      const [low,high]=exitRange(board,current,car,grid);
      for(let at=low;at<=high;at++)if(at!==current[car]) {
        const next=current.map((old,i)=>i===car?at:old),key=next.join();
        if(!came.has(key)){came.set(key,{from,car,at});queue.push(next);}
      }
    });
  }
  return null;
}

export function createExit({step=1,index=0,places,shown=false,solved=false}={}) {
  const board=exitItem(step,index),start=board.cars.map(car=>car.at);
  const now=solved?[exitEnd(board),...start.slice(1)]:places??start;
  return {step,index,board,places:now,shown,selected:null,hint:0,tip:null,phase:solved||now[0]===exitEnd(board)?'ready':'playing'};
}
// An untouched lot is not worth asking about next time; after the bell the round is over.
export const exitRound=({phase,board,step,index,places,shown})=>
  phase==='celebrating'||phase==='finished'||board.cars.every((car,i)=>car.at===places[i])?null:{step,index,places,shown};
export function exitReducer(state,action) {
  // The taxi has reached the gate and drives off; then the bell.
  if(action.type==='left'&&state.phase==='leaving')return {...state,phase:'ready'};
  if(action.type==='bell'&&state.phase==='ready')return {...state,phase:'celebrating'};
  if(action.type==='celebrated'&&state.phase==='celebrating')return {...state,phase:'finished'};
  if(state.phase!=='playing')return state;
  const {board,places}=state;
  if(action.type==='lift')return {...state,selected:null,hint:0,tip:null};
  if(action.type==='tap') {
    const [from,to]=exitRange(board,places,action.car);
    return {...state,selected:from===to||state.selected===action.car?null:action.car};
  }
  if(action.type==='move') {
    const [from,to]=exitRange(board,places,action.car),at=Math.min(to,Math.max(from,action.at));
    if(at===places[action.car])return state;
    const next={...state,places:places.map((old,i)=>i===action.car?at:old),hint:0,tip:null};
    return next.places[0]===exitEnd(board)?{...next,selected:null,phase:'leaving'}:next;
  }
  if(action.type==='hint') {
    // Which car, then where to. The child moves it.
    const hint=Math.min(2,state.hint+1);
    return {...state,selected:null,hint,tip:state.tip??solveExit(board,places),shown:state.shown||hint===2};
  }
  return state;
}

// Progress: the level, the step of every level, boards solved on every step and the place in the queue.
const saveKey=studentId=>`games:exit:${studentId}`;
const emptyProgress=()=>({level:'beginner',sound:true,steps:Object.fromEntries(EXIT_LEVELS.map(level=>[level.id,level.from])),solved:{},next:{}});
export const exitStep=progress=>progress.steps[progress.level];
export const exitMastered=progress=>{
  const step=exitStep(progress);
  return step===exitLevel(step).to&&(progress.solved[step]??0)>=exitEnough(step);
};
// A board where the hint showed the move does not make the next ones harder.
export function exitSolved(progress,{step,index,shown}) {
  const level=exitLevel(step),solved=(progress.solved[step]??0)+(shown?0:1);
  const up=!shown&&solved>=exitEnough(step)&&step<level.to;
  return {...progress,solved:{...progress.solved,[step]:solved},next:{...progress.next,[step]:index+1},steps:{...progress.steps,[level.id]:up?step+1:step}};
}
export const exitLevelStarted=progress=>exitStep(progress)>exitLevel(exitStep(progress)).from;
export function restartExitLevel(progress) {
  const {id,from,to}=exitLevel(exitStep(progress));
  const solved=Object.fromEntries(Object.entries(progress.solved).filter(([step])=>step<from||step>to));
  return {...progress,solved,steps:{...progress.steps,[id]:from}};
}
const count=value=>Number.isInteger(value)&&value>=0;
export function loadExit(studentId,storage) {
  const progress=emptyProgress();
  let round=null;
  try {
    const saved=JSON.parse((storage??globalThis.localStorage).getItem(saveKey(studentId)));
    if(EXIT_LEVELS.some(level=>level.id===saved?.level))progress.level=saved.level;
    progress.sound=saved?.sound!==false;
    for(const {id,from,to} of EXIT_LEVELS){const step=saved?.steps?.[id];if(count(step)&&step>=from&&step<=to)progress.steps[id]=step;}
    for(const step of Object.keys(EXIT_STEPS)) {
      if(count(saved?.solved?.[step]))progress.solved[step]=saved.solved[step];
      if(count(saved?.next?.[step]))progress.next[step]=saved.next[step];
    }
    const old=saved?.round;
    if(old&&Object.hasOwn(EXIT_STEPS,old.step)&&count(old.index)&&Array.isArray(old.places)&&old.places.every(count)) {
      const board=exitItem(old.step,old.index);
      if(old.places.length===board.cars.length&&gridOf(board,old.places))round={step:Number(old.step),index:old.index,places:old.places,shown:old.shown===true};
    }
  } catch { /* storage is off or the record is damaged: start afresh */ }
  return {progress,round};
}
export function saveExit(studentId,progress,round,storage) {
  try{(storage??globalThis.localStorage).setItem(saveKey(studentId),JSON.stringify({...progress,round}));}catch{ /* play on without saving */ }
}
