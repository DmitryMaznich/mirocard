import {describe,expect,it} from 'vitest';
import {loadGameSettings,prizeOn,switchPrize} from './gameSettings.js';

const memory=()=>{const data=new Map();return {getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};};
describe('game settings',()=>{
  it('are remembered for each student separately',()=>{
    const storage=memory(),settings=loadGameSettings({id:'a',sex:'f'},storage);
    expect(settings).toMatchObject({adultName:null,characters:['girl','man'],parkingLevel:'first'});
    storage.setItem('games:settings:a',JSON.stringify({...settings,adultName:' Мама ',parkingLevel:'big'}));
    expect(loadGameSettings({id:'a',sex:'f'},storage)).toMatchObject({adultName:'Мама',parkingLevel:'big'});
    expect(loadGameSettings({id:'b',sex:'m'},storage)).toMatchObject({adultName:null,characters:['boy','man'],parkingLevel:'first'});
  });
  it('switch the prize off in one game only',()=>{
    const settings=loadGameSettings({id:'a'},memory()),off={...settings,...switchPrize(settings,'dice_race',false)};
    expect(prizeOn(off,'dice_race')).toBe(false);
    expect(prizeOn(off,'parking')).toBe(true);
    expect(prizeOn({...off,...switchPrize(off,'dice_race',true)},'dice_race')).toBe(true);
  });
  it('survive a damaged record',()=>{
    const storage=memory(),clean=loadGameSettings({id:'a'},storage);
    storage.setItem('games:settings:a','{');
    expect(loadGameSettings({id:'a'},storage)).toEqual(clean);
    storage.setItem('games:settings:a',JSON.stringify({adultName:7,characters:['cat','man'],parkingLevel:'toString',noPrize:'all'}));
    expect(loadGameSettings({id:'a'},storage)).toEqual(clean);
  });
});
