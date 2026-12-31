import {describe,expect,it} from 'vitest';
import {FIFTEEN_STARTS} from './fifteenStarts.js';
import {
  FIFTEEN_STEPS,createFifteen,fifteenCanMove,fifteenGoal,fifteenNeighbors,fifteenPlan,fifteenReducer,fifteenSolvable,
  fifteenSolved,fifteenStart,fifteenLevel,fifteenNextStep,loadFifteen,lockedRows,saveFifteen,slideTile,
} from './fifteenEngine.js';

const seeded=seed=>()=>(seed=(seed*16807)%2147483647)/2147483647;
const parse=text=>Array.from(text,cell=>Number.parseInt(cell,16));
function distances(columns,rows) {
  const goal=fifteenGoal(columns*rows),found=new Map([[goal.join(''),0]]),queue=[goal];
  for(let i=0;i<queue.length;i++) {
    const distance=found.get(queue[i].join(''));
    for(const index of fifteenNeighbors(queue[i].indexOf(0),columns,rows)) {
      const next=slideTile(queue[i],index),key=next.join('');
      if(!found.has(key)){found.set(key,distance+1);queue.push(next);}
    }
  }
  return found;
}
function playByHints(state) {
  let guard=0;
  while(state.phase==='playing'&&guard++<1000) {
    state=fifteenReducer(state,{type:'hint'});
    if(state.hint.kind==='goal')continue;
    const index=state.board.indexOf(state.hint.tile);
    expect(fifteenCanMove(state,index)).toBe(true);
    const fixed=state.fixed;
    state=fifteenReducer(fifteenReducer(state,{type:'move',index}),{type:'settled'});
    expect(state.fixed).toBeGreaterThanOrEqual(fixed);
  }
  return state;
}
const memory=()=>{const data=new Map();return {getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};};

describe('fifteen starts',()=>{
  it('keeps the exact distances of the ladder for the selected boards',()=>{
    const ranges={1:[[1,1],[2,2],[3,3]],2:[[3,3],[6,6],[9,9]],3:[[4,6],[7,8]],4:[[18,24]],5:[[16,24]]};
    const graphs={1:distances(2,2),2:distances(3,2),3:distances(3,3),5:distances(4,2)};
    graphs[4]=graphs[3];
    for(const [step,lists] of Object.entries(FIFTEEN_STARTS)) {
      expect(lists).toHaveLength(ranges[step].length);
      lists.forEach((list,i)=>list.forEach(text=>{
        const board=parse(text);
        // Step 5 is the bottom half of a 4 × 4 board under two ready rows.
        if(step==='5')expect(board.slice(0,8)).toEqual([1,2,3,4,5,6,7,8]);
        const key=(step==='5'?board.slice(8).map(value=>value&&value-8):board).join('');
        const distance=graphs[step].get(key);
        expect(distance).toBeGreaterThanOrEqual(ranges[step][i][0]);
        expect(distance).toBeLessThanOrEqual(ranges[step][i][1]);
      }));
    }
  });
  it('never opens a shuffled 4 × 4 that is unsolvable or has an extra ready row',()=>{
    const random=seeded(5);
    for(const step of [6,7])for(let i=0;i<300;i++) {
      const board=fifteenStart(step,0,random);
      expect([...board].sort((a,b)=>a-b)).toEqual(Array.from({length:16},(_,n)=>n));
      expect(fifteenSolvable(board,4,4)).toBe(true);
      expect(lockedRows(board,4,4)).toBe(FIFTEEN_STEPS[step].lock);
    }
  });
});

describe('fifteen game',()=>{
  it('is solved by its own hints on every step, with and without frozen rows',()=>{
    const random=seeded(11);
    for(const step of [1,2,3,4,5,6,7])for(let boardNumber=0;boardNumber<(FIFTEEN_STARTS[step]?.length??1);boardNumber++)for(let i=0;i<12;i++)
      expect(playByHints(createFifteen({step,boardNumber,random})).phase).toBe('ready');
    for(let i=0;i<12;i++)expect(playByHints(createFifteen({step:7,locking:false,random})).phase).toBe('ready');
  });
  it('moves only a neighbour of the empty space and ignores taps while a tile travels',()=>{
    const state=createFifteen({step:4,board:[5,2,3,7,0,6,8,4,1]});
    expect(fifteenReducer(state,{type:'move',index:0})).toBe(state);
    const moving=fifteenReducer(state,{type:'move',index:1});
    expect(moving.board).toEqual([5,0,3,7,2,6,8,4,1]);
    expect(fifteenReducer(moving,{type:'move',index:0})).toBe(moving);
    expect(fifteenReducer(moving,{type:'hint'})).toBe(moving);
  });
  it('freezes a finished top row, but not a finished tile, and lets the last step switch it off',()=>{
    const board=[1,2,3,4,5,6,7,0,9,10,11,8,13,14,15,12];
    expect(createFifteen({step:6,board}).fixed).toBe(1);
    expect(fifteenCanMove(createFifteen({step:7,board}),3)).toBe(false);
    expect(fifteenCanMove(createFifteen({step:7,board,locking:false}),3)).toBe(true);
    expect(createFifteen({step:6,board,locking:false}).fixed).toBe(1);
  });
  it('shows the goal first, then the move, and only the move while the goal is the same',()=>{
    let state=createFifteen({step:4,board:[5,2,3,7,0,6,8,4,1]});
    state=fifteenReducer(state,{type:'hint'});
    expect(state.hint).toEqual({kind:'goal',tiles:[1]});
    state=fifteenReducer(state,{type:'hint'});
    expect(state.hint.kind).toBe('move');
    state=fifteenReducer(fifteenReducer(state,{type:'move',index:state.board.indexOf(state.hint.tile)}),{type:'settled'});
    expect(state.hint).toBeNull();
    expect(fifteenReducer(state,{type:'hint'}).hint.kind).toBe('move');
    expect(fifteenPlan(fifteenGoal(9),3,3)).toBeNull();
  });
  it('rings the bell on a solved board and remembers a shown move',()=>{
    const playing=createFifteen({step:4,board:[5,2,3,7,0,6,8,4,1]});
    expect(fifteenReducer(playing,{type:'bell'})).toBe(playing);
    const aimed=fifteenReducer(playing,{type:'hint'});
    expect(aimed.hinted).toBe(false);
    expect(fifteenReducer(aimed,{type:'hint'}).hinted).toBe(true);
    const solved=createFifteen({step:1,board:fifteenGoal(4)});
    const celebrating=fifteenReducer(solved,{type:'bell'});
    expect(celebrating.phase).toBe('celebrating');
    expect(fifteenReducer(celebrating,{type:'celebrated'}).phase).toBe('finished');
    expect(fifteenSolved(solved.board)).toBe(true);
  });
});

describe('fifteen saved round',()=>{
  const record={step:6,sample:false,locking:true,streak:2,round:{board:[1,2,3,4,5,6,7,0,9,10,11,8,13,14,15,12],moves:9,hinted:true}};
  it('returns the board of the same student only',()=>{
    const storage=memory();
    saveFifteen('a',record,storage);
    expect(loadFifteen('a',storage)).toEqual(record);
    expect(loadFifteen('b',storage)).toEqual({step:1,sample:true,locking:true,streak:0,round:null});
  });
  it('drops a damaged or unsolvable round and keeps the settings',()=>{
    const storage=memory(),bad=board=>{saveFifteen('a',{...record,round:{board}},storage);return loadFifteen('a',storage);};
    expect(bad([1,2,3])).toEqual({...record,round:null});
    expect(bad([1,2,3,4,5,6,7,8,9,10,11,12,13,15,14,0]).round).toBeNull();
    expect(bad([2,1,4,3,5,6,7,8,9,10,11,12,13,14,15,0]).round).toBeNull();
    storage.setItem('games:fifteen:a','{');
    expect(loadFifteen('a',storage).round).toBeNull();
  });
  it('leads through the steps of a level and stops at its end',()=>{
    expect([1,2,3,4,5,6,7].map(step=>fifteenLevel(step).id)).toEqual(['beginner','beginner','amateur','amateur','expert','expert','master']);
    expect([1,2,3,4,5,6,7].map(step=>fifteenNextStep(step,3))).toEqual([2,2,4,4,6,6,7]);
    expect(fifteenNextStep(1,2)).toBe(1);
  });
});
