// How many solved boards earn a video in the puzzles (no opponent). Every level has its own
// goal and its own track; cells never burn. Decisions — docs/games-rewards.md.
export const MAX_BOARDS=20;
// Levels out the work per video (about 20–60 moves) rather than the number of boards.
export const RECOMMENDED_BOARDS=Object.freeze({
  parking:{first:10,practice:10,big:3,expert:2},
  fifteen:{1:10,2:5,3:5,4:3,5:3,6:1,7:1},
  kohs:{beginner:10,amateur:5,expert:3,master:1,grandmaster:1},
  exit:{beginner:10,amateur:5,expert:3,master:1},
});
const keyOf=(game,level)=>`${game}:${level}`;
const validGoal=value=>Number.isInteger(value)&&value>=1&&value<=MAX_BOARDS;

export function prizeTrack(prize,game,level) {
  const saved=prize.tracks[keyOf(game,level)]??{};
  const goal=saved.goal??RECOMMENDED_BOARDS[game][level],done=saved.done??0;
  // A started track keeps the promised length; a new goal waits for the next one.
  const total=done?saved.total:goal;
  return {goal,done,total,full:done>=total};
}
function withTrack(prize,game,level,patch) {
  const key=keyOf(game,level);
  return {...prize,tracks:{...prize.tracks,[key]:{...prize.tracks[key],...patch}}};
}
export const setPrizeGoal=(prize,game,level,goal)=>validGoal(goal)?withTrack(prize,game,level,{goal}):prize;
export function addPrizeCell(prize,game,level,hinted=false) {
  const {done,total,full}=prizeTrack(prize,game,level);
  return full||(hinted&&!prize.countHinted)?prize:withTrack(prize,game,level,{done:done+1,total});
}
export const clearPrizeTrack=(prize,game,level)=>withTrack(prize,game,level,{done:0,total:undefined});

const saveKey=studentId=>`games:prize:${studentId}`;
export function loadPrize(studentId,storage) {
  const prize={countHinted:true,tracks:{}};
  try {
    const saved=JSON.parse((storage??globalThis.localStorage).getItem(saveKey(studentId)));
    prize.countHinted=saved?.countHinted!==false;
    for(const [game,levels] of Object.entries(RECOMMENDED_BOARDS))for(const level of Object.keys(levels)) {
      const track=saved?.tracks?.[keyOf(game,level)],clean={};
      if(validGoal(track?.goal))clean.goal=track.goal;
      if(validGoal(track?.total)&&validGoal(track.done)&&track.done<=track.total)Object.assign(clean,{done:track.done,total:track.total});
      if(Object.keys(clean).length)prize.tracks[keyOf(game,level)]=clean;
    }
  } catch { /* storage is off or the record is damaged: use the recommended numbers */ }
  return prize;
}
export function savePrize(studentId,prize,storage) {
  try{(storage??globalThis.localStorage).setItem(saveKey(studentId),JSON.stringify(prize));}catch{ /* play on without saving */ }
}
