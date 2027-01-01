import {describe,expect,it} from 'vitest';
import {RECOMMENDED_BOARDS,addPrizeCell,clearPrizeTrack,loadPrize,prizeTrack,savePrize,setPrizeGoal} from './puzzlePrize.js';
import {FIFTEEN_STEPS} from './fifteenEngine.js';
import {KOHS_LEVELS} from './kohsEngine.js';
import {EXIT_LEVELS} from './exitEngine.js';
import {PARKING_LEVELS} from './parkingEngine.js';

const empty={countHinted:true,tracks:{}};
const memory=()=>{const data=new Map();return {getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};};
describe('puzzle prize',()=>{
  it('recommends a number for every level of the puzzles',()=>{
    expect(Object.keys(RECOMMENDED_BOARDS.parking)).toEqual(Object.keys(PARKING_LEVELS));
    expect(Object.keys(RECOMMENDED_BOARDS.fifteen)).toEqual(Object.keys(FIFTEEN_STEPS));
    expect(Object.keys(RECOMMENDED_BOARDS.kohs)).toEqual(KOHS_LEVELS.map(level=>level.id));
    expect(Object.keys(RECOMMENDED_BOARDS.exit)).toEqual(EXIT_LEVELS.map(level=>level.id));
  });
  it('fills the track of one level only and stops when it is full',()=>{
    let prize=setPrizeGoal(empty,'fifteen',1,2);
    prize=addPrizeCell(prize,'fifteen',1);
    expect(prizeTrack(prize,'fifteen',1)).toEqual({goal:2,done:1,total:2,full:false});
    expect(prizeTrack(prize,'fifteen',2).done).toBe(0);
    prize=addPrizeCell(prize,'fifteen',1);
    expect(prizeTrack(prize,'fifteen',1).full).toBe(true);
    expect(addPrizeCell(prize,'fifteen',1)).toBe(prize);
    expect(prizeTrack(clearPrizeTrack(prize,'fifteen',1),'fifteen',1)).toEqual({goal:2,done:0,total:2,full:false});
  });
  it('keeps the promised length of a started track',()=>{
    let prize=addPrizeCell(setPrizeGoal(empty,'parking','first',3),'parking','first');
    prize=setPrizeGoal(prize,'parking','first',10);
    expect(prizeTrack(prize,'parking','first')).toMatchObject({goal:10,done:1,total:3});
    expect(prizeTrack(clearPrizeTrack(prize,'parking','first'),'parking','first').total).toBe(10);
    expect(setPrizeGoal(prize,'parking','first',0)).toBe(prize);
    expect(setPrizeGoal(prize,'parking','first',21)).toBe(prize);
  });
  it('leaves out boards solved with a shown move only when the adult says so',()=>{
    expect(prizeTrack(addPrizeCell(empty,'parking','big',true),'parking','big').done).toBe(1);
    const strict={...empty,countHinted:false};
    expect(addPrizeCell(strict,'parking','big',true)).toBe(strict);
    expect(prizeTrack(addPrizeCell(strict,'parking','big',false),'parking','big').done).toBe(1);
  });
  it('is kept per student and survives damaged records',()=>{
    const storage=memory(),prize=addPrizeCell(setPrizeGoal({...empty,countHinted:false},'fifteen',3,7),'fifteen',3);
    savePrize('a',prize,storage);
    expect(loadPrize('a',storage)).toEqual(prize);
    expect(loadPrize('b',storage)).toEqual(empty);
    storage.setItem('games:prize:a',JSON.stringify({tracks:{'fifteen:3':{goal:99,done:5,total:2}}}));
    expect(loadPrize('a',storage)).toEqual(empty);
    storage.setItem('games:prize:a','{');
    expect(loadPrize('a',storage)).toEqual(empty);
  });
});
