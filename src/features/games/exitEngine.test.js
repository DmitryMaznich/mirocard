import {describe,expect,it} from 'vitest';
import {EXIT_LEVELS,EXIT_STEPS,createExit,exitEnough,exitItem,exitLevel,exitMastered,exitQueue,exitRange,exitReducer,exitRound,exitSolved,exitStep,loadExit,restartExitLevel,saveExit,solveExit} from './exitEngine.js';

const memory=()=>{const data=new Map();return {getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};};
const steps=Object.keys(EXIT_STEPS).map(Number);
const start=board=>board.cars.map(car=>car.at);
function solve(state) {
  let current=state,moves=0;
  while(current.phase==='playing'){const {car,at}=solveExit(current.board,current.places);current=exitReducer(current,{type:'move',car,at});moves++;}
  return {state:current,moves};
}
describe('exit boards',()=>{
  it.each(steps)('step %i: every board and its reflection is solved in exactly the stated number of moves',step=>{
    const queue=exitQueue(step);
    expect(queue.length).toBeGreaterThanOrEqual(EXIT_STEPS[step].boards.length);
    for(const board of queue) {
      expect(board.cars[0]).toMatchObject({across:true,length:2});
      expect(solveExit(board,start(board)).moves).toBe(board.moves);
    }
  },20000);
  it('beginners meet one, two and three cars in the way, and every car is needed',()=>{
    for(const step of [1,2,3])for(const board of exitQueue(step)) {
      expect(board.cars).toHaveLength(step+1);
      for(let i=1;i<board.cars.length;i++) {
        const cars=board.cars.filter((_,k)=>k!==i);
        expect(solveExit({...board,cars},cars.map(car=>car.at)).moves).toBeLessThan(board.moves);
      }
    }
  });
  it('gets longer from step to step and mirrors every other board',()=>{
    const longest=steps.map(step=>Math.max(...exitQueue(step).map(board=>board.moves)));
    expect(longest).toEqual([...longest].sort((a,b)=>a-b));
    expect(new Set(exitQueue(2).map(board=>board.cars[0].line)).size).toBe(2);
    expect(exitItem(1,exitQueue(1).length)).toBe(exitItem(1,0));
  });
});
describe('exit moves',()=>{
  it('a car stops at its neighbours and never leaves its line',()=>{
    const state=createExit({step:8}),{board,places}=state;
    board.cars.forEach((_,car)=>{
      const [from,to]=exitRange(board,places,car);
      expect(exitReducer(state,{type:'move',car,at:99}).places[car]).toBe(to);
      expect(exitReducer(state,{type:'move',car,at:-99}).places[car]).toBe(from);
    });
  });
  it('a tap picks a free car, a locked one stays',()=>{
    const state=createExit({step:8}),free=state.board.cars.map((_,car)=>{const [a,b]=exitRange(state.board,state.places,car);return b>a;});
    const open=free.indexOf(true),locked=free.indexOf(false);
    const picked=exitReducer(state,{type:'tap',car:open});
    expect(picked.selected).toBe(open);
    expect(exitReducer(picked,{type:'tap',car:open}).selected).toBeNull();
    expect(exitReducer(picked,{type:'tap',car:locked}).selected).toBeNull();
  });
  it('the hint names the car, then the place; a mixed-up lot still has one',()=>{
    let state=createExit({step:5});
    const {car}=solveExit(state.board,state.places);
    state=exitReducer(state,{type:'hint'});
    expect(state).toMatchObject({hint:1,shown:false,tip:{car}});
    state=exitReducer(state,{type:'hint'});
    expect(state).toMatchObject({hint:2,shown:true});
    state=exitReducer(state,{type:'move',car,at:state.tip.at});
    expect(state).toMatchObject({hint:0,tip:null,shown:true});
  });
  it('the taxi drives off, then the bell, then the prize; the lot takes no moves',()=>{
    let {state}=solve(createExit({step:3}));
    expect(state.phase).toBe('leaving');
    expect(exitReducer(state,{type:'move',car:1,at:0})).toBe(state);
    expect(exitReducer(state,{type:'bell'})).toBe(state);
    for(const [type,phase] of [['left','ready'],['bell','celebrating'],['celebrated','finished']]){state=exitReducer(state,{type});expect(state.phase).toBe(phase);}
  });
});
describe('exit progress',()=>{
  const play=(progress,times,shown=false)=>{for(let i=0;i<times;i++)progress=exitSolved(progress,{step:exitStep(progress),index:progress.next[exitStep(progress)]??0,shown});return progress;};
  const fresh=()=>loadExit('kid',memory()).progress;
  it('two boards with one car, four with two, then three; the level stays',()=>{
    const seen=[];let progress=fresh();
    for(let i=0;i<13;i++){seen.push(exitStep(progress));progress=play(progress,1);}
    expect(seen.join('')).toBe('1122223333333');
    expect(progress.level).toBe('beginner');
    expect(exitMastered(progress)).toBe(true);
    expect(exitMastered(play(fresh(),10))).toBe(false);
  });
  it('a shown move does not make the boards harder',()=>{
    const progress=play(fresh(),6,true);
    expect(exitStep(progress)).toBe(1);
    expect(progress.next[1]).toBe(6);
  });
  it('the level can be started over; the steps cover the levels',()=>{
    const again=restartExitLevel(play(fresh(),8));
    expect(exitStep(again)).toBe(1);
    expect(again.solved).toEqual({});
    expect(steps.map(step=>exitLevel(step).id)).toEqual(['beginner','beginner','beginner','amateur','amateur','expert','expert','master','master']);
    expect(steps.map(exitEnough)).toEqual([2,4,5,5,5,5,5,5,5]);
    expect(EXIT_LEVELS).toHaveLength(4);
  });
  it('keeps an unfinished lot, refuses a damaged one',()=>{
    const storage=memory(),state=createExit({step:4,index:1}),{car,at}=solveExit(state.board,state.places),moved=exitReducer(state,{type:'move',car,at});
    expect(exitRound(state)).toBeNull();
    expect(exitRound(moved)).toEqual({step:4,index:1,places:moved.places,shown:false});
    expect(exitRound({...moved,phase:'finished'})).toBeNull();
    const save=places=>saveExit('kid',{...fresh(),sound:false},{step:4,index:1,places,shown:false},storage);
    save(moved.places);
    const loaded=loadExit('kid',storage);
    expect(loaded.progress.sound).toBe(false);
    expect(createExit(loaded.round).places).toEqual(moved.places);
    for(const bad of [moved.places.slice(1),moved.places.map(()=>4),moved.places.map(()=>9)]){save(bad);expect(loadExit('kid',storage).round).toBeNull();}
    // The taxi on top of the car in its way.
    saveExit('kid',fresh(),{step:1,index:0,places:[2,0],shown:false},storage);
    expect(loadExit('kid',storage).round).toBeNull();
    storage.setItem('games:exit:kid','{oops');
    expect(loadExit('kid',storage)).toMatchObject({round:null,progress:{level:'beginner',sound:true}});
  });
  it('a solved lot comes back with the taxi gone',()=>{
    const {state}=solve(createExit({step:2}));
    expect(createExit({step:2,places:state.places}).phase).toBe('ready');
    expect(createExit({step:2,solved:true}).phase).toBe('ready');
  });
});
