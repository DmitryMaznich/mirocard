import {FIFTEEN_STARTS} from './fifteenStarts.js';

// Board: row by row, 0 is the empty space. Method and rules — docs/games-fifteen.md.
// lock — rows already assembled at the start.
export const FIFTEEN_STEPS=Object.freeze({
  1:{columns:2,rows:2,lock:0},
  2:{columns:3,rows:2,lock:0},
  3:{columns:3,rows:3,lock:0},
  4:{columns:3,rows:3,lock:0},
  5:{columns:4,rows:4,lock:2},
  6:{columns:4,rows:4,lock:1},
  7:{columns:4,rows:4,lock:0},
});
export const FIFTEEN_MOVE_MS=250;
// The adult picks a level by its name; the steps inside follow by themselves: three boards in a row
// without a shown move, and the next step opens after the bell. The game never changes the level.
export const FIFTEEN_LEVELS=Object.freeze([
  {id:'beginner',from:1,to:2},{id:'amateur',from:3,to:4},{id:'expert',from:5,to:6},{id:'master',from:7,to:7},
]);
export const FIFTEEN_STREAK=3;
export const fifteenLevel=step=>FIFTEEN_LEVELS.find(level=>step<=level.to);
export const fifteenNextStep=(step,streak)=>streak>=FIFTEEN_STREAK&&step<fifteenLevel(step).to?step+1:step;

export const fifteenGoal=size=>Array.from({length:size},(_,i)=>(i+1)%size);
export const fifteenSolved=board=>board.every((value,i)=>value===(i+1)%board.length);
export function fifteenNeighbors(blank,columns,rows) {
  const x=blank%columns,y=Math.floor(blank/columns);
  return [y>0?blank-columns:null,x>0?blank-1:null,x<columns-1?blank+1:null,y<rows-1?blank+columns:null].filter(i=>i!==null);
}
export function slideTile(board,index) {
  const next=[...board];
  next[next.indexOf(0)]=next[index];next[index]=0;
  return next;
}
// Rows freeze from the top and only while two or more stay below: such a rest is always solvable.
export function lockedRows(board,columns,rows) {
  let count=0;
  while(count<rows-2&&board.slice(count*columns,(count+1)*columns).every((value,x)=>value===count*columns+x+1))count++;
  return count;
}
export function fifteenSolvable(board,columns,rows) {
  const tiles=board.filter(Boolean);
  let inversions=0;
  for(let i=0;i<tiles.length;i++)for(let j=i+1;j<tiles.length;j++)if(tiles[i]>tiles[j])inversions++;
  const rowFromBottom=rows-1-Math.floor(board.indexOf(0)/columns);
  return (columns%2?inversions:inversions+rowFromBottom)%2===0;
}

// Assembly order a person can follow: a row left to right with its last two tiles
// together, the two bottom rows by columns, the last 2 × 2 square at the end.
function stagesOf(columns,rows) {
  const stages=[];
  for(let y=0;y<rows-2;y++) {
    for(let x=0;x<columns-2;x++)stages.push([y*columns+x+1]);
    stages.push([y*columns+columns-1,y*columns+columns]);
  }
  const top=(rows-2)*columns,bottom=top+columns;
  for(let x=0;x<columns-2;x++)stages.push([top+x+1,bottom+x+1]);
  stages.push([bottom-1,bottom,bottom+columns-1]);
  return stages;
}
// Breadth-first search over the empty space and the few tiles of one stage.
function solveStage(board,columns,rows,frozen,tiles) {
  const keyOf=(blank,places)=>blank+','+places.join();
  const queue=[[board.indexOf(0),tiles.map(tile=>board.indexOf(tile))]];
  const previous=new Map([[keyOf(...queue[0]),null]]);
  for(let cursor=0;cursor<queue.length;cursor++) {
    const [blank,places]=queue[cursor],key=keyOf(blank,places);
    if(places.every((place,i)=>place===tiles[i]-1)) {
      const path=[];
      for(let step=previous.get(key);step;step=previous.get(step.key))path.push(step.index);
      return path.reverse();
    }
    for(const index of fifteenNeighbors(blank,columns,rows)) {
      if(frozen.has(index))continue;
      const moved=places.map(place=>place===index?blank:place),nextKey=keyOf(index,moved);
      if(!previous.has(nextKey)){previous.set(nextKey,{key,index});queue.push([index,moved]);}
    }
  }
  return null;
}
// The nearest unfinished stage: {tiles, path of cell indices}, or null when all is in order.
export function fifteenPlan(board,columns,rows) {
  const frozen=new Set();
  for(const tiles of stagesOf(columns,rows)) {
    if(tiles.every(tile=>board[tile-1]===tile))tiles.forEach(tile=>frozen.add(tile-1));
    else return {tiles,path:solveStage(board,columns,rows,frozen,tiles)};
  }
  return null;
}

function shuffled({columns,rows,lock},random) {
  const size=columns*rows,from=lock*columns;
  for(;;) {
    const board=fifteenGoal(size);
    for(let i=size-1;i>from;i--) {
      const j=from+Math.min(i-from,Math.floor(random()*(i-from+1)));
      [board[i],board[j]]=[board[j],board[i]];
    }
    // Half of all orders cannot be solved; a ready row at the start would skip a part of the step.
    if(fifteenSolvable(board,columns,rows)&&lockedRows(board,columns,rows)===lock)return board;
  }
}
export function fifteenStart(step,boardNumber=0,random=Math.random) {
  const lists=FIFTEEN_STARTS[step];
  if(!lists)return shuffled(FIFTEEN_STEPS[step],random);
  // Easy steps go round their distances (1, 2, 3, 1, 2, 3…) along the prize track.
  const list=lists[boardNumber%lists.length];
  return Array.from(list[Math.min(list.length-1,Math.floor(random()*list.length))],cell=>Number.parseInt(cell,16));
}

const fixedRows=(board,{step,columns,rows,locking})=>fifteenSolved(board)?rows:step===7&&!locking?0:lockedRows(board,columns,rows);
export function createFifteen({step=1,locking=true,boardNumber=0,board,moves=0,hinted=false,random=Math.random}={}) {
  const {columns,rows}=FIFTEEN_STEPS[step];
  const base={step,columns,rows,locking,board:board??fifteenStart(step,boardNumber,random),moves,hinted,hint:null,aimed:''};
  return {...base,fixed:fixedRows(base.board,base),phase:fifteenSolved(base.board)?'ready':'playing'};
}
export function fifteenCanMove(state,index) {
  return state.phase==='playing'&&index>=state.fixed*state.columns&&fifteenNeighbors(state.board.indexOf(0),state.columns,state.rows).includes(index);
}
export function fifteenReducer(state,action) {
  if(action.type==='move'&&fifteenCanMove(state,action.index))
    return {...state,board:slideTile(state.board,action.index),moves:state.moves+1,hint:null,phase:'moving'};
  if(action.type==='settled'&&state.phase==='moving')
    return {...state,fixed:fixedRows(state.board,state),phase:fifteenSolved(state.board)?'ready':'playing'};
  if(action.type==='hint'&&state.phase==='playing') {
    // First press: which tile goes where. Next presses for the same goal: which tile to move.
    const {tiles,path}=fifteenPlan(state.board,state.columns,state.rows),aimed=tiles.join();
    return state.aimed===aimed?{...state,hinted:true,hint:{kind:'move',tile:state.board[path[0]]}}:{...state,aimed,hint:{kind:'goal',tiles}};
  }
  if(action.type==='bell'&&state.phase==='ready')return {...state,phase:'celebrating'};
  if(action.type==='celebrated'&&state.phase==='celebrating')return {...state,phase:'finished'};
  if(action.type==='new'&&action.game)return action.game;
  return state;
}

// A round may take more than one lesson, so it stays on the device, one per student.
const saveKey=studentId=>`games:fifteen:${studentId}`;
export function loadFifteen(studentId,storage) {
  const result={step:1,sample:true,locking:true,streak:0,round:null};
  try {
    const saved=JSON.parse((storage??globalThis.localStorage).getItem(saveKey(studentId)));
    if(!saved||!Object.hasOwn(FIFTEEN_STEPS,saved.step))return result;
    Object.assign(result,{step:Number(saved.step),sample:saved.sample!==false,locking:saved.locking!==false,streak:Number.isInteger(saved.streak)&&saved.streak>0?saved.streak:0});
    const {columns,rows,lock}=FIFTEEN_STEPS[result.step],board=saved.round?.board;
    if(Array.isArray(board)&&board.length===columns*rows&&fifteenGoal(board.length).every(value=>board.includes(value))
      &&fifteenSolvable(board,columns,rows)&&(fifteenSolved(board)||lockedRows(board,columns,rows)>=lock))
      result.round={board,moves:Math.max(1,Number(saved.round.moves)||1),hinted:saved.round.hinted===true};
  } catch { /* storage is off or the record is damaged: start afresh */ }
  return result;
}
export function saveFifteen(studentId,record,storage) {
  try{(storage??globalThis.localStorage).setItem(saveKey(studentId),JSON.stringify(record));}catch{ /* play on without saving */ }
}
