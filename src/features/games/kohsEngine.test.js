import {describe,expect,it} from 'vitest';
import {KOHS_LEVELS,KOHS_STEPS,chooseKohsStep,createKohs,cubeOf,kohsMastered,kohsQueue,kohsReducer,kohsSolved,kohsStep,kohsTarget,loadKohs,saveKohs} from './kohsEngine.js';
import {KOHS_MESSAGES} from '../../shared/i18n/kohsMessages.js';

const memory=()=>{const data=new Map();return {getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};};
const run=(state,...actions)=>actions.reduce(kohsReducer,state);
const steps=Object.keys(KOHS_STEPS).map(Number);
const two=pattern=>Array.from(pattern).filter(code=>'abcd'.includes(code)).length;
function hidden(pattern) {
  const n=Math.sqrt(pattern.length);
  // Colours of the sides: top, right, bottom, left.
  const sides=code=>({0:'0000',1:'1111',a:'1001',b:'1100',c:'0110',d:'0011'})[code];
  let same=0;
  Array.from(pattern).forEach((code,i)=>{
    if(i%n<n-1&&sides(code)[1]===sides(pattern[i+1])[3])same++;
    if(i+n<pattern.length&&sides(code)[2]===sides(pattern[i+n])[0])same++;
  });
  return same;
}
describe('block patterns',()=>{
  it('has six patterns per step, then different ones of the same difficulty',()=>{
    for(const step of steps) {
      const {size,patterns}=KOHS_STEPS[step],queue=kohsQueue(step);
      expect(patterns).toHaveLength(6);
      expect(new Set(queue.map(item=>item.pattern)).size).toBe(queue.length);
      expect(queue.length).toBeGreaterThanOrEqual(step<4?10:20);
      for(const {pattern,base} of queue) {
        expect(pattern).toMatch(new RegExp(`^[01abcd]{${size*size}}$`));
        expect([two(pattern),hidden(pattern)]).toEqual([two(patterns[base]),hidden(patterns[base])]);
      }
    }
  });
  it('covers every step with one level and names every named pattern',()=>{
    expect(KOHS_LEVELS.flatMap(({from,to})=>Array.from({length:to-from+1},(_,i)=>from+i))).toEqual(steps);
    for(const messages of Object.values(KOHS_MESSAGES))for(const step of steps) {
      expect(messages[`kohs.step${step}`]).toBeTruthy();
      for(const {name} of kohsQueue(step))if(name)expect(messages[`kohs.name.${name}`]).toBeTruthy();
    }
  });
  it('places by tap and turns a two-coloured cube, picked or not',()=>{
    let state=run(createKohs({step:4}),{type:'pick',kind:'t'},{type:'tap',index:1});
    expect(state.cells[1]).toEqual({kind:'t',turns:0});
    expect(state.picked).toBeNull();
    state=run(state,{type:'tap',index:1},{type:'pick',kind:'t'},{type:'tap',index:1});
    expect(state.cells[1].turns).toBe(2);
    expect(kohsReducer(state,{type:'tap',index:0})).toBe(state);
  });
  it('carries, replaces and takes away',()=>{
    const blue=cubeOf('1'),turned=cubeOf('c');
    let state=run(createKohs({step:4}),{type:'drop',cube:turned,from:null,to:3},{type:'drop',cube:turned,from:3,to:0});
    expect(state.cells).toEqual([turned,null,null,null]);
    state=run(state,{type:'drop',cube:blue,from:null,to:0},{type:'drop',cube:blue,from:0,to:0});
    expect(state.cells[0]).toEqual(blue);
    expect(run(state,{type:'drop',cube:blue,from:0,to:null}).cells[0]).toBeNull();
  });
  it('is ready only when every cube is right, then waits for the bell',()=>{
    let state=createKohs({step:1});
    Array.from(state.pattern).forEach((code,to)=>{expect(state.phase).toBe('playing');state=run(state,{type:'drop',cube:cubeOf(code),from:null,to});});
    expect(state.phase).toBe('ready');
    expect(kohsReducer(state,{type:'tap',index:0})).toBe(state);
    expect(run(state,{type:'bell'},{type:'celebrated'}).phase).toBe('finished');
    expect(createKohs({step:14,solved:true}).phase).toBe('ready');
  });
  it('hints with lines, the cell, the cube; only the cube counts as shown',()=>{
    let state=kohsReducer(createKohs({step:8}),{type:'hint'});
    expect(state).toMatchObject({lines:true,hint:0,helped:true,shown:false});
    state=kohsReducer(state,{type:'hint'});
    expect(state).toMatchObject({hint:1,shown:false});
    state=kohsReducer(state,{type:'hint'});
    expect(state).toMatchObject({hint:2,shown:true});
    expect(kohsTarget(state)).toBe(0);
    expect(kohsReducer(createKohs({step:1}),{type:'hint'}).hint).toBe(1);
  });
  it('opens the next step after five patterns without a hint and never the next level',()=>{
    const solve=(progress,step,base,helped=false)=>kohsSolved(progress,{step,index:base,base,helped});
    let {progress}=loadKohs('a',memory());
    progress=solve(solve(progress,1,0,true),1,0);
    for(const base of [0,1,2,3])progress=solve(progress,1,base);
    expect(kohsStep(progress)).toBe(1);
    progress=solve(progress,1,4);
    expect(kohsStep(progress)).toBe(2);
    // Back by hand: counted afresh.
    progress=solve(chooseKohsStep(progress,1),1,5);
    expect(kohsStep(progress)).toBe(1);
    progress=chooseKohsStep(progress,5);
    for(const base of [0,1,2,3,4])progress=solve(progress,5,base);
    expect([progress.level,kohsStep(progress),kohsMastered(progress)]).toEqual(['beginner',5,true]);
  });
  it('keeps the round per student and survives damaged records',()=>{
    const storage=memory(),fresh=loadKohs('b',storage);
    expect(fresh.round).toBeNull();
    const progress={...fresh.progress,level:'expert',steps:{...fresh.progress.steps,expert:10},alone:{10:[1]},next:{10:2}};
    const round={step:10,index:2,cells:[cubeOf('d'),...Array(8).fill(null)],lines:true,helped:true,shown:false};
    saveKohs('a',progress,round,storage);
    expect(loadKohs('a',storage)).toEqual({progress,round});
    expect(loadKohs('b',storage)).toEqual(fresh);
    for(const cells of [[],Array(9).fill({kind:'x',turns:0}),Array(9).fill(3)]) {
      saveKohs('a',progress,{...round,cells},storage);
      expect(loadKohs('a',storage)).toEqual({progress,round:null});
    }
    storage.setItem('games:kohs:a',JSON.stringify({level:'x',steps:{beginner:9},alone:{1:'x'},next:{1:-1}}));
    expect(loadKohs('a',storage)).toEqual(fresh);
    storage.setItem('games:kohs:a','{');
    expect(loadKohs('a',storage)).toEqual(fresh);
  });
});
