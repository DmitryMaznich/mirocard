import {useEffect,useState} from 'react';
import {PARKING_LEVELS} from './parkingEngine';

// What the adult chose behind the PIN; kept on the device, per student. Decisions — docs/games-rewards.md.
const CHARACTERS=['boy','girl','man','woman'];
const saveKey=studentId=>`games:settings:${studentId}`;

export function loadGameSettings(student,storage) {
  const result={adultName:null,characters:[student.sex==='f'?'girl':'boy','man'],countMoves:false,parkingLevel:'first',parkingMode:'solo',noPrize:[]};
  try {
    const saved=JSON.parse((storage??globalThis.localStorage).getItem(saveKey(student.id)));
    if(typeof saved?.adultName==='string'&&saved.adultName.trim())result.adultName=saved.adultName.trim().slice(0,24);
    if(saved?.characters?.length===2&&saved.characters.every(id=>CHARACTERS.includes(id)))result.characters=saved.characters;
    result.countMoves=saved?.countMoves===true;
    if(Object.hasOwn(PARKING_LEVELS,saved?.parkingLevel))result.parkingLevel=saved.parkingLevel;
    if(saved?.parkingMode==='together')result.parkingMode='together';
    if(Array.isArray(saved?.noPrize))result.noPrize=saved.noPrize.filter(id=>typeof id==='string');
  } catch { /* storage is off or the record is damaged: start with the defaults */ }
  return result;
}
export const prizeOn=(settings,game)=>!settings.noPrize.includes(game);
export const switchPrize=(settings,game,on)=>({noPrize:on?settings.noPrize.filter(id=>id!==game):[...new Set([...settings.noPrize,game])]});

export function useGameSettings(student,storage) {
  const [settings,setSettings]=useState(()=>loadGameSettings(student,storage));
  useEffect(()=>{
    try{(storage??globalThis.localStorage).setItem(saveKey(student.id),JSON.stringify(settings));}catch{ /* play on without saving */ }
  },[settings,student.id,storage]);
  return [settings,patch=>setSettings(current=>({...current,...patch}))];
}
