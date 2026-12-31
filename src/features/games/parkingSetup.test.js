import {expect,test} from 'vitest';
import {loadParkingSetup,saveParkingSetup} from './parkingSetup';

const memory=(value=null)=>({getItem:()=>value,setItem(_,next){value=next;}});
const fallback={level:'first',playMode:'solo',adultName:''};
test('the adult choice comes back for the next game',()=>{
  const storage=memory(),setup={level:'expert',playMode:'together',adultName:'Логопед'};
  saveParkingSetup('kid',setup,storage);
  expect(loadParkingSetup('kid',storage)).toEqual(setup);
});
test('a missing or damaged record gives the first level',()=>{
  for(const value of [null,'{','null','{"level":"toString","playMode":7,"adultName":{}}'])expect(loadParkingSetup('kid',memory(value))).toEqual(fallback);
});
