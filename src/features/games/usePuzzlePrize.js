import {useEffect,useState} from 'react';
import {addPrizeCell,clearPrizeTrack,loadPrize,prizeTrack,savePrize,setPrizeGoal} from './puzzlePrize';

// After the bell the finished track stays on the screen, while the saved copy is already empty:
// the same track cannot be exchanged for a second video by reopening the game.
export function usePuzzlePrize(studentId,game) {
  const [{prize,claimed},setState]=useState(()=>({prize:loadPrize(studentId),claimed:null}));
  useEffect(()=>{
    savePrize(studentId,claimed===null?prize:clearPrizeTrack(prize,game,claimed));
  },[studentId,game,prize,claimed]);
  const update=change=>setState(state=>({...state,prize:change(state.prize)}));
  return {
    countHinted:prize.countHinted,
    track:level=>prizeTrack(prize,game,level),
    due:level=>claimed!==level&&prizeTrack(prize,game,level).full,
    setGoal:(level,goal)=>update(current=>setPrizeGoal(current,game,level,goal)),
    setCountHinted:countHinted=>update(current=>({...current,countHinted})),
    add:(level,hinted)=>update(current=>addPrizeCell(current,game,level,hinted)),
    claim:level=>setState(state=>({...state,claimed:level})),
    renew:()=>setState(state=>state.claimed===null?state:{prize:clearPrizeTrack(state.prize,game,state.claimed),claimed:null}),
  };
}
