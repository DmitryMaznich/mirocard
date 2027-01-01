import {useEffect,useRef,useState} from 'react';
import {useUiTranslation} from '@/shared/i18n/useUiTranslation';
import {useRewardSettings} from '@/features/rewards/useRewardSettings';
import {normalizeRewardVideoIds} from '@/shared/utils/rewardVideoPicker';
import {setBackInterceptor} from '@/shared/navigation/backInterceptor';
import {BackArrowIcon} from '@/shared/components/ArrowIcons';
import RewardVideoModal from '@/shared/components/RewardVideoModal';
import {useAdultPin} from '@/features/settings/useAdultPin';
import {EXIT_LEVELS,createExit,exitItem,exitLevel,exitLevelStarted,exitMastered,exitRange,exitReducer,exitRound,exitSolved,exitStep,loadExit,restartExitLevel,saveExit} from './exitEngine';
import {createExitSound} from './exitSound';
import {ExitCar,ExitPicture,ExitTrees,exitCarType} from './ExitArt';
import {PrizeSettings,PrizeTrack} from './PuzzlePrize';
import {usePuzzlePrize} from './usePuzzlePrize';
import PuzzleStart from './PuzzleStart';
import {ParkingBell} from './ParkingArt';
import './games.css';
// The dialogs are the ones of «Пятнашки».
import './fifteen.css';
import './exit.css';

const CARD_PICTURES={beginner:[1,1],amateur:[4,2],expert:[6,2],master:[9,2]};
const RING_MS=700,LEAVE_MS=1130,DRAG_START=8;
const PRIZE_WORDS='exit.prize';
const ARROWS={true:[['left',180],['right',0]],false:[['up',-90],['down',90]]};
const Arrow=({turn=0})=><svg viewBox="0 0 24 24" aria-hidden="true" style={{transform:`rotate(${turn}deg)`}}><path d="M4 12h15M13 5l7 7-7 7" /></svg>;
// Where a car, an arrow or the outline of the hint lies, in cells.
const spot=({across,length,line},at,size=length)=>({'--x':across?at:line,'--y':across?line:at,'--w':across?size:1,'--h':across?1:size});

export default function ExitGame({student,onStart,onBack}) {
  const {t}=useUiTranslation();
  const settings=useRewardSettings(student.id);
  const prize=usePuzzlePrize(student.id,'exit');
  const {ask:askPin,cancel:cancelPin,open:pinOpen,modal:pinModal}=useAdultPin();
  const [saved]=useState(()=>loadExit(student.id));
  const [progress,setProgress]=useState(saved.progress);
  const [state,setState]=useState(()=>createExit(saved.round??{step:exitStep(saved.progress)}));
  const [screen,setScreen]=useState(saved.round?'resume':'start');
  const [paused,setPaused]=useState(false);
  const [reward,setReward]=useState(null),[rewardClaimed,setRewardClaimed]=useState(false);
  const [boardNumber,setBoardNumber]=useState(0);
  const [sound]=useState(createExitSound);
  const drag=useRef(null),lot=useRef(null);

  const {step,index,board,places,phase,selected,hint,tip}=state,{size,cars}=board;
  const boardLevel=exitLevel(step).id;
  const playing=screen==='play',finished=playing&&phase==='finished',moving=phase==='playing';
  const hasVideo=normalizeRewardVideoIds((playing?reward?.videos:student.rewardVideos)??[]).length>0;
  const track=prize.track(boardLevel),last=!hasVideo||track.full;
  const rewardOpen=finished&&hasVideo&&!rewardClaimed;
  const covered=!playing||paused||finished;

  useEffect(()=>sound.open(),[sound]);
  useEffect(()=>sound.enable(progress.sound),[sound,progress.sound]);
  useEffect(()=>{if(covered)sound.hush();},[sound,covered]);
  useEffect(()=>{
    const wait={leaving:['left',LEAVE_MS],celebrating:['celebrated',RING_MS]}[phase];
    if(paused||!wait)return undefined;
    const timer=setTimeout(()=>setState(current=>exitReducer(current,{type:wait[0]})),wait[1]);
    return()=>clearTimeout(timer);
  },[phase,paused]);
  useEffect(()=>{
    if(playing)saveExit(student.id,progress,exitRound(state));
  },[playing,progress,state,student.id]);
  useEffect(()=>{
    setBackInterceptor(()=>{
      if(pinOpen)cancelPin();
      else if(rewardOpen)setRewardClaimed(true);
      else if(!playing||finished)onBack();
      else setPaused(value=>!value);
      return true;
    });
    return()=>setBackInterceptor(null);
  },[pinOpen,cancelPin,rewardOpen,playing,finished,onBack]);

  function act(action) {
    const next=exitReducer(state,action);
    // The solved lot, its prize cell and the step are saved together.
    if(state.phase==='playing'&&next.phase==='leaving') {
      sound.leave();
      if(hasVideo)prize.add(boardLevel,next.shown);
      setProgress(current=>exitSolved(current,next));
    }
    setState(next);
  }
  function enter() {
    onStart();
    setReward({settings,videos:[...(student.rewardVideos??[])]});setRewardClaimed(false);
    setPaused(false);setScreen('play');
  }
  function openBoard(waiting=false) {
    const id=exitStep(progress),next=progress.next[id]??0;
    setState(createExit(waiting?{step:id,index:Math.max(0,next-1),solved:true}:{step:id,index:next}));
    setBoardNumber(boardNumber+1);
  }
  function configure() {askPin(()=>{prize.renew();setScreen('configure');});}
  function begin() {
    saveExit(student.id,progress,null);
    // A full track without its bell (the game was closed): the prize is still waiting.
    openBoard(!playing&&hasVideo&&prize.due(progress.level));
    prize.renew();
    enter();
  }
  function ring() {
    sound.bell();
    if(hasVideo)prize.claim(boardLevel);
    act({type:'bell'});
  }

  function tap(car,item) {
    const [from,to]=exitRange(board,places,car);
    // Locked in: a short silent shake.
    if(from===to)item.animate?.({transform:['translate(-4px)','translate(4px)','none']},{duration:280,composite:'add'});
    act({type:'tap',car});
  }
  function slide(direction) {
    sound.roll(.8,cars[selected].length,190);
    act({type:'move',car:selected,at:places[selected]+direction});
  }
  // A car follows the finger along its line; the cell it ends up on is counted when the finger is lifted.
  function press(event) {
    const item=event.target.closest('.exit-car');
    if(!item||covered||!moving||drag.current||event.button)return;
    const car=Number(item.dataset.car),[from,to]=exitRange(board,places,car);
    drag.current={pointer:event.pointerId,item,car,x:event.clientX,y:event.clientY,cell:lot.current.clientWidth/size,low:from-places[car],high:to-places[car],shift:0,moved:false};
    item.setPointerCapture?.(event.pointerId);
  }
  function carry(event) {
    const held=drag.current;
    if(!held||held.pointer!==event.pointerId)return;
    const {across,length}=cars[held.car],way=across?event.clientX-held.x:event.clientY-held.y;
    if(!held.moved) {
      if(Math.abs(way)<DRAG_START)return;
      held.moved=true;held.item.dataset.drag='true';
      act({type:'lift'});
    }
    const before=held.shift;
    held.shift=Math.max(held.low,Math.min(held.high,way/held.cell));
    held.item.style.setProperty(across?'--dx':'--dy',`${held.shift*held.cell}px`);
    const gone=Math.abs(held.shift-before);
    if(gone>.004)sound.roll(Math.min(1,.45+gone*4),length,110);
  }
  function release(event,accepted) {
    const held=drag.current;
    if(!held||held.pointer!==event.pointerId)return;
    drag.current=null;
    delete held.item.dataset.drag;
    held.item.style.removeProperty('--dx');held.item.style.removeProperty('--dy');
    if(!accepted||covered)return;
    if(held.moved)act({type:'move',car:held.car,at:places[held.car]+Math.round(held.shift)});
    else tap(held.car,held.item);
  }

  const level=EXIT_LEVELS.find(item=>item.id===progress.level),chosen=exitStep(progress),nextLevel=EXIT_LEVELS[EXIT_LEVELS.indexOf(level)+1];
  const levelName=item=>t(`fifteen.level.${item.id}`);
  const carName=car=>t(`exit.car.${exitCarType(cars[car],car)}`);
  const status=!moving?t('exit.ready'):tip?t(hint===2?'exit.placeHint':'exit.carHint',{car:carName(tip.car)}):'';
  const range=selected===null?null:exitRange(board,places,selected);
  const arrows=range&&[-1,1].filter(way=>way<0?range[0]<places[selected]:range[1]>places[selected]);
  return <main className="games-home fifteen-game exit-game" data-phase={phase} data-step={step} data-index={index}>
    <ExitTrees />
    <div className="exit-content" inert={covered} aria-hidden={covered||undefined} style={{'--n':size}}
      onPointerDown={press} onPointerMove={carry} onPointerUp={event=>release(event,true)} onPointerCancel={event=>release(event,false)}>
      <button className="exit-sign exit-back" aria-label={t('gamesPrize.back')} onClick={()=>setPaused(true)}><BackArrowIcon /></button>
      <div className="exit-side">
        {playing&&hasVideo&&<PrizeTrack track={track} words={PRIZE_WORDS} skipped={state.shown&&!prize.countHinted} />}
      </div>
      <div className="exit-stage">
        <div className="exit-board" role="group" aria-label={t('exit.board')}>
          <div key={boardNumber} ref={lot} className="exit-lot">
            <span className="exit-road" style={{'--y':cars[0].line}}><Arrow /></span>
            {cars.map((car,i)=><button key={i} type="button" className="exit-car" data-car={i} data-at={places[i]} style={spot(car,places[i])}
              data-gone={(!i&&!moving)||undefined} data-selected={selected===i||undefined} data-hint={tip?.car===i||undefined}
              aria-label={carName(i)} onClick={event=>{if(event.detail===0&&!covered&&moving)tap(i,event.currentTarget);}}><ExitCar car={car} index={i} /></button>)}
            {tip&&hint===2&&<span className="exit-place" style={spot(cars[tip.car],tip.at)} />}
            {arrows?.map(way=>{
              const car=cars[selected],[name,turn]=ARROWS[car.across][way<0?0:1];
              return <button key={way} type="button" className="exit-arrow" aria-label={t(`exit.move.${name}`)} style={spot(car,way<0?places[selected]-1:places[selected]+car.length,1)} onClick={()=>slide(way)}><Arrow turn={turn} /></button>;
            })}
          </div>
        </div>
      </div>
      <div className="exit-tools">
        {moving?<button className="exit-sign exit-hint" onClick={()=>act({type:'hint'})}>{t('fifteen.hint')}</button>
          :phase!=='leaving'&&(!last?<button className="exit-sign exit-sign--go exit-next" onClick={()=>openBoard()}>{t('gamesPrize.next')}</button>
            :<button className="fifteen-bell" aria-label={t('exit.bell')} disabled={phase!=='ready'} onClick={ring}><ParkingBell /></button>)}
      </div>
      <span className="fifteen-announcement" role="status">{status}</span>
    </div>

    {screen==='resume'&&<div className="games-overlay"><section className="games-dialog fifteen-dialog" role="dialog" aria-modal="true" aria-labelledby="exit-resume-title">
      <div className="fifteen-dialog-body">
        <h2 id="exit-resume-title">{t('fifteen.resumeTitle')}</h2>
        <div className="fifteen-resume"><ExitPicture className="exit-picture--resume" board={board} places={places} gone={!moving} /><p>{t('exit.resumeText',{level:levelName(exitLevel(step))})}</p></div>
      </div>
      <div className="games-dialog-actions">
        <button className="games-secondary" onClick={()=>setScreen('start')}>{t('fifteen.restart')}</button>
        <button className="games-primary" autoFocus onClick={enter}>{t('fifteen.continue')}</button>
      </div>
    </section></div>}
    {screen==='start'&&<PuzzleStart title={t('exit.title')} level={levelName(level)} track={hasVideo?prize.track(level.id):null} words={PRIZE_WORDS} onPlay={begin} onSettings={configure} onBack={onBack}>
      <ExitPicture className="exit-picture--start" board={exitItem(chosen,progress.next[chosen]??0)} />
    </PuzzleStart>}
    {screen==='configure'&&<div className="games-overlay"><section className="games-dialog fifteen-dialog fifteen-dialog--start" role="dialog" aria-modal="true" aria-labelledby="exit-start-title">
      <div className="fifteen-dialog-body">
        <h2 id="exit-start-title">{t('exit.title')}</h2>
        <div className="fifteen-steps" role="radiogroup" aria-label={t('fifteen.levels')}>
          {EXIT_LEVELS.map(item=><button key={item.id} type="button" role="radio" aria-checked={level===item} onClick={()=>setProgress({...progress,level:item.id})}>
            <span className="fifteen-mini-slot"><ExitPicture className="exit-picture--card" board={exitItem(...CARD_PICTURES[item.id])} /></span>
            <strong>{levelName(item)}</strong><span className="fifteen-level-text">{t(`exit.levelText.${item.id}`)}</span>
          </button>)}
        </div>
        <div className="fifteen-detail">
          <span>{t('exit.grows')}</span>
          {exitMastered(progress)&&nextLevel&&<strong>{t('fifteen.mastered',{level:levelName(nextLevel)})}</strong>}
          {exitLevelStarted(progress)&&<button type="button" className="games-secondary" onClick={()=>setProgress(restartExitLevel(progress))}>{t('fifteen.restartLevel')}</button>}
        </div>
        <PrizeSettings prize={prize} level={level.id} hasVideo={hasVideo} words={PRIZE_WORDS} />
        <button type="button" className="fifteen-toggle" role="switch" aria-checked={progress.sound} onClick={()=>setProgress({...progress,sound:!progress.sound})}>{t('exit.sound')}</button>
      </div>
      <div className="games-dialog-actions">
        <button className="games-secondary" onClick={onBack}>{t('gamesPrize.back')}</button>
        <button className="games-primary" autoFocus onClick={begin}>{t('fifteen.start')}</button>
      </div>
    </section></div>}
    {playing&&paused&&<div className="games-overlay"><section className="games-dialog fifteen-dialog" role="dialog" aria-modal="true" aria-labelledby="exit-pause-title">
      <div className="fifteen-dialog-body"><h2 id="exit-pause-title">{t('fifteen.pause')}</h2><p>{t('exit.pauseText')}</p></div>
      <div className="games-dialog-actions">
        <button className="games-secondary" onClick={onBack}>{t('gamesPrize.back')}</button>
        <button className="games-primary" autoFocus onClick={()=>setPaused(false)}>{t('fifteen.continue')}</button>
      </div>
    </section></div>}
    {finished&&!rewardOpen&&<div className="games-overlay"><section className="games-dialog fifteen-dialog" role="dialog" aria-modal="true" aria-labelledby="exit-result-title">
      <div className="fifteen-dialog-body"><h2 id="exit-result-title">{t('exit.ready')}</h2><p>{t('fifteen.resultText')}</p></div>
      <div className="games-dialog-actions">
        <button className="games-secondary" onClick={onBack}>{t('gamesPrize.back')}</button>
        <button className="games-secondary" onClick={configure}>{t('fifteen.configure')}</button>
        <button className="games-primary" autoFocus onClick={begin}>{t('fifteen.replay')}</button>
      </div>
    </section></div>}
    {rewardOpen&&<RewardVideoModal studentId={student.id} rewardVideos={reward.videos} settingsOverride={reward.settings} title={t('exit.ready')} continueLabel={t('exit.return')} onDismiss={()=>setRewardClaimed(true)} />}
    {pinModal}
  </main>;
}
