import {useEffect,useReducer,useRef,useState} from 'react';
import {useUiTranslation} from '@/shared/i18n/useUiTranslation';
import {useRewardSettings} from '@/features/rewards/useRewardSettings';
import {normalizeRewardVideoIds} from '@/shared/utils/rewardVideoPicker';
import {setBackInterceptor} from '@/shared/navigation/backInterceptor';
import {BackArrowIcon} from '@/shared/components/ArrowIcons';
import RewardVideoModal from '@/shared/components/RewardVideoModal';
import {FIFTEEN_LEVELS,FIFTEEN_MOVE_MS,FIFTEEN_STEPS,FIFTEEN_STREAK,createFifteen,fifteenCanMove,fifteenGoal,fifteenLevel,fifteenNextStep,fifteenReducer,fifteenSolved,fifteenStart,loadFifteen,saveFifteen} from './fifteenEngine';
import {FifteenMini} from './FifteenArt';
import {PrizeSettings,PrizeTrack} from './PuzzlePrize';
import {usePuzzlePrize} from './usePuzzlePrize';
import {useAdultPin} from '@/features/settings/useAdultPin';
import PuzzleStart from './PuzzleStart';
import {ParkingBell} from './ParkingArt';
import './games.css';
import './fifteen.css';

const STEP_IDS=Object.keys(FIFTEEN_STEPS).map(Number);
const RING_MS=700,DRAG_START=6,DRAG_ENOUGH=.3;

export default function FifteenGame({student,onStart,onBack}) {
  const {t}=useUiTranslation();
  const settings=useRewardSettings(student.id);
  const prize=usePuzzlePrize(student.id,'fifteen');
  const {ask:askPin,cancel:cancelPin,open:pinOpen,modal:pinModal}=useAdultPin();
  const [saved]=useState(()=>loadFifteen(student.id));
  const [step,setStep]=useState(saved.step),[sample,setSample]=useState(saved.sample),[locking,setLocking]=useState(saved.locking);
  const [streak,setStreak]=useState(saved.streak),[left,setLeft]=useState({});
  const [state,dispatch]=useReducer(fifteenReducer,undefined,()=>createFifteen({...saved,...saved.round}));
  const [screen,setScreen]=useState(saved.round?'resume':'start');
  const [paused,setPaused]=useState(false);
  const [reward,setReward]=useState(null),[rewardClaimed,setRewardClaimed]=useState(false);
  const [examples]=useState(()=>STEP_IDS.map(id=>fifteenStart(id,2)));
  const bellAudio=useRef(null),drag=useRef(null);

  const {columns,rows,board,phase,hint,hinted}=state;
  const [boardNumber,setBoardNumber]=useState(0);
  const playing=screen==='play',finished=playing&&phase==='finished';
  const hasVideo=normalizeRewardVideoIds((playing?reward?.videos:student.rewardVideos)??[]).length>0;
  const track=prize.track(state.step),last=!hasVideo||track.full;
  const rewardOpen=finished&&hasVideo&&!rewardClaimed;
  const covered=!playing||paused||finished;
  const solved=phase==='ready'||phase==='celebrating'||phase==='finished';
  const blank=board.indexOf(0),aim=hint?.kind==='goal'?hint.tiles:[];

  useEffect(()=>{
    if(paused||(phase!=='moving'&&phase!=='celebrating'))return undefined;
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer=phase==='moving'?setTimeout(()=>{
      if(fifteenSolved(board)) {
        if(hasVideo)prize.add(state.step,hinted);
        setStreak(count=>hinted?0:count+1);
      }
      dispatch({type:'settled'});
    },reduced?30:FIFTEEN_MOVE_MS)
      :setTimeout(()=>dispatch({type:'celebrated'}),RING_MS);
    return()=>clearTimeout(timer);
    // The board and the counters do not change while a tile travels.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[phase,paused]);
  useEffect(()=>{
    // A tile on its way is not saved: a solved board must be saved together with its prize cell.
    if(!playing||phase==='moving')return;
    // An untouched board is not worth asking about next time; after the bell the round is over.
    const started=state.moves>0&&phase!=='celebrating'&&phase!=='finished';
    // After the bell `step` may already be the next one of the level; before it the two are the same.
    saveFifteen(student.id,{step,sample,locking,streak,round:started?{board,moves:state.moves,hinted}:null});
  },[playing,phase,board,hinted,state.moves,step,sample,locking,streak,student.id]);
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

  function enter() {
    onStart();
    setReward({settings,videos:[...(student.rewardVideos??[])]});setRewardClaimed(false);
    setPaused(false);setScreen('play');
  }
  function openBoard(id,solved=false) {
    const {columns:across,rows:down}=FIFTEEN_STEPS[id];
    dispatch({type:'new',game:createFifteen({step:id,locking,boardNumber,...(solved&&{board:fifteenGoal(across*down)})})});
    setBoardNumber(boardNumber+1);
  }
  function configure() {askPin(()=>{prize.renew();setScreen('configure');});}
  function chooseStep(id) {
    if(id===step)return;
    setStep(id);setStreak(0);
  }
  // A tap on another level and back returns to the same place.
  function chooseLevel(next) {
    if(next===level)return;
    setLeft({...left,[level.id]:{step,streak}});
    const place=left[next.id]??{step:next.from,streak:0};
    setStep(place.step);setStreak(place.streak);
  }
  function begin() {
    saveFifteen(student.id,{step,sample,locking,streak,round:null});
    // A full track without its bell (the game was closed): the prize is still waiting.
    openBoard(step,!playing&&hasVideo&&prize.due(step));
    prize.renew();
    enter();
  }
  function ring() {
    const sound=bellAudio.current;
    if(sound){sound.currentTime=0;sound.play().catch(()=>{});}
    if(hasVideo)prize.claim(state.step);
    chooseStep(fifteenNextStep(step,streak));
    dispatch({type:'bell'});
  }

  // A tile follows the finger only towards the empty space; a plain tap moves it as well.
  function press(event,index) {
    if(covered||drag.current||!fifteenCanMove(state,index))return;
    const tile=event.currentTarget;
    drag.current={tile,index,pointer:event.pointerId,x:event.clientX,y:event.clientY,size:tile.offsetWidth,part:0,pulled:false,
      dx:blank%columns-index%columns,dy:Math.floor(blank/columns)-Math.floor(index/columns)};
    tile.setPointerCapture?.(event.pointerId);
  }
  function pull(event) {
    const held=drag.current;
    if(!held||held.pointer!==event.pointerId)return;
    const along=(event.clientX-held.x)*held.dx+(event.clientY-held.y)*held.dy;
    if(Math.abs(along)>DRAG_START){held.pulled=true;held.tile.dataset.drag='true';}
    held.part=Math.max(0,Math.min(1,along/held.size));
    if(!held.pulled)return;
    held.tile.style.setProperty('--dx',`${held.part*held.size*held.dx}px`);
    held.tile.style.setProperty('--dy',`${held.part*held.size*held.dy}px`);
  }
  function release(event,accepted) {
    const held=drag.current;
    if(!held||held.pointer!==event.pointerId)return;
    drag.current=null;
    delete held.tile.dataset.drag;
    held.tile.style.removeProperty('--dx');held.tile.style.removeProperty('--dy');
    if(accepted&&!covered&&(!held.pulled||held.part>DRAG_ENOUGH))dispatch({type:'move',index:held.index});
  }

  const place=index=>({'--x':index%columns,'--y':Math.floor(index/columns)});
  const level=fifteenLevel(step),nextLevel=FIFTEEN_LEVELS[FIFTEEN_LEVELS.indexOf(level)+1];
  // Tracks belong to the steps, but the adult sets one number for the whole level.
  const levelPrize={...prize,setGoal:(_,goal)=>STEP_IDS.filter(id=>fifteenLevel(id)===level).forEach(id=>prize.setGoal(id,goal))};
  const levelName=item=>t(`fifteen.level.${item.id}`);
  return <main className="games-home fifteen-game" data-phase={phase} data-step={state.step} data-moves={state.moves}>
    <audio ref={bellAudio} src="/game-art/parking-v1/bell.mp3" preload="auto" />
    <div className="fifteen-content" inert={covered} aria-hidden={covered||undefined} style={{'--ratio':columns/rows}}>
      <button className="games-icon fifteen-back" aria-label={t('fifteen.back')} onClick={()=>setPaused(true)}><BackArrowIcon /></button>
      <div className="fifteen-side">
        {sample&&<div className="fifteen-sample" role="img" aria-label={t('fifteen.sample')} style={{'--columns':columns}}>
          {fifteenGoal(board.length).map(value=><i key={value}>{value||''}</i>)}
        </div>}
      </div>
      <div className="fifteen-stage">
        <div className="fifteen-board" style={{'--columns':columns,'--rows':rows}}>
          <div key={boardNumber} className="fifteen-well" data-aim={aim.length>0||undefined} role="group" aria-label={t('fifteen.board')}>
            {fifteenGoal(board.length).filter(Boolean).map(value=>{
              const index=board.indexOf(value),nudge=hint?.kind==='move'&&hint.tile===value;
              return <button key={value} type="button" className="fifteen-tile" data-tile={value} data-index={index}
                data-fixed={index<state.fixed*columns||undefined} data-goal={aim.includes(value)||undefined} data-nudge={nudge||undefined}
                aria-disabled={!fifteenCanMove(state,index)} aria-label={t('fifteen.tile',{number:value})}
                style={{...place(index),...(nudge&&{'--nx':blank%columns-index%columns,'--ny':Math.floor(blank/columns)-Math.floor(index/columns)})}}
                onPointerDown={event=>press(event,index)} onPointerMove={pull}
                onPointerUp={event=>release(event,true)} onPointerCancel={event=>release(event,false)}
                onClick={event=>{if(event.detail===0&&!covered)dispatch({type:'move',index});}}>
                <span className="fifteen-face"><span className="fifteen-number">{value}</span></span>
              </button>;
            })}
            {aim.filter(value=>board.indexOf(value)!==value-1).map(value=>{
              const from=board.indexOf(value);
              return <span key={`ghost-${value}`} className="fifteen-ghost" aria-hidden="true"
                style={{...place(value-1),'--from-x':from%columns,'--from-y':Math.floor(from/columns)}}><span className="fifteen-face">{value}</span></span>;
            })}
          </div>
        </div>
      </div>
      <div className="fifteen-action">
        {playing&&hasVideo&&<PrizeTrack track={track} skipped={hinted&&!prize.countHinted} />}
        {!solved?<button className="fifteen-hint" onClick={()=>dispatch({type:'hint'})}>{t('fifteen.hint')}</button>
          :!last?<button className="games-primary fifteen-next" onClick={()=>openBoard(state.step)}>{t('gamesPrize.next')}</button>
          :<button className="fifteen-bell" aria-label={t('fifteen.bell')} disabled={phase!=='ready'} onClick={ring}><ParkingBell /></button>}
      </div>
      <span className="fifteen-announcement" role="status">
        {solved?t('fifteen.ready'):aim.length?t('fifteen.goalHint',{numbers:aim.join(', ')}):hint?t('fifteen.moveHint',{number:hint.tile}):''}
      </span>
    </div>

    {screen==='resume'&&<div className="games-overlay"><section className="games-dialog fifteen-dialog" role="dialog" aria-modal="true" aria-labelledby="fifteen-resume-title">
      <div className="fifteen-dialog-body">
        <h2 id="fifteen-resume-title">{t('fifteen.resumeTitle')}</h2>
        <div className="fifteen-resume"><FifteenMini board={board} columns={columns} lock={state.fixed} /><p>{t('fifteen.resumeText',{level:levelName(fifteenLevel(state.step))})}</p></div>
      </div>
      <div className="games-dialog-actions">
        <button className="games-secondary" onClick={()=>setScreen('start')}>{t('fifteen.restart')}</button>
        <button className="games-primary" autoFocus onClick={enter}>{t('fifteen.continue')}</button>
      </div>
    </section></div>}
    {screen==='start'&&<PuzzleStart title={t('fifteen.title')} level={`${levelName(level)}. ${t(`fifteen.step${step}`)}`} track={hasVideo?prize.track(step):null} onPlay={begin} onSettings={configure} onBack={onBack}>
      <FifteenMini board={examples[STEP_IDS.indexOf(step)]} columns={FIFTEEN_STEPS[step].columns} lock={FIFTEEN_STEPS[step].lock} />
    </PuzzleStart>}
    {screen==='configure'&&<div className="games-overlay"><section className="games-dialog fifteen-dialog fifteen-dialog--start" role="dialog" aria-modal="true" aria-labelledby="fifteen-start-title">
      <div className="fifteen-dialog-body">
        <h2 id="fifteen-start-title">{t('fifteen.title')}</h2>
        <div className="fifteen-steps" role="radiogroup" aria-label={t('fifteen.levels')}>
          {FIFTEEN_LEVELS.map(item=><button key={item.id} type="button" role="radio" aria-checked={level===item} onClick={()=>chooseLevel(item)}>
            <span className="fifteen-mini-slot" aria-hidden="true"><FifteenMini board={examples[item.from-1]} columns={FIFTEEN_STEPS[item.from].columns} lock={FIFTEEN_STEPS[item.from].lock} /></span>
            <strong>{levelName(item)}</strong><span className="fifteen-level-text">{t(`fifteen.levelText.${item.id}`)}</span>
          </button>)}
        </div>
        <div className="fifteen-detail">
          <span>{t(level.from<level.to?'fifteen.grows':`fifteen.step${step}`)}</span>
          {step===level.to&&nextLevel&&streak>=FIFTEEN_STREAK&&<strong>{t('fifteen.mastered',{level:levelName(nextLevel)})}</strong>}
          {step>level.from&&<button type="button" className="games-secondary" onClick={()=>chooseStep(level.from)}>{t('fifteen.restartLevel')}</button>}
        </div>
        <PrizeSettings prize={levelPrize} level={step} hasVideo={hasVideo} />
        <button type="button" className="fifteen-toggle" role="switch" aria-checked={sample} onClick={()=>setSample(!sample)}>{t('fifteen.showSample')}</button>
        {step===7&&<button type="button" className="fifteen-toggle" role="switch" aria-checked={locking} onClick={()=>setLocking(!locking)}>{t('fifteen.lockRows')}</button>}
      </div>
      <div className="games-dialog-actions">
        <button className="games-secondary" onClick={onBack}>{t('fifteen.back')}</button>
        <button className="games-primary" autoFocus onClick={begin}>{t('fifteen.start')}</button>
      </div>
    </section></div>}
    {playing&&paused&&<div className="games-overlay"><section className="games-dialog fifteen-dialog" role="dialog" aria-modal="true" aria-labelledby="fifteen-pause-title">
      <div className="fifteen-dialog-body"><h2 id="fifteen-pause-title">{t('fifteen.pause')}</h2><p>{t('fifteen.pauseText')}</p></div>
      <div className="games-dialog-actions">
        <button className="games-secondary" onClick={onBack}>{t('fifteen.back')}</button>
        <button className="games-primary" autoFocus onClick={()=>setPaused(false)}>{t('fifteen.continue')}</button>
      </div>
    </section></div>}
    {finished&&!rewardOpen&&<div className="games-overlay"><section className="games-dialog fifteen-dialog" role="dialog" aria-modal="true" aria-labelledby="fifteen-result-title">
      <div className="fifteen-dialog-body"><h2 id="fifteen-result-title">{t('fifteen.result')}</h2><p>{t('fifteen.resultText')}</p></div>
      <div className="games-dialog-actions">
        <button className="games-secondary" onClick={onBack}>{t('fifteen.back')}</button>
        <button className="games-secondary" onClick={configure}>{t('fifteen.configure')}</button>
        <button className="games-primary" autoFocus onClick={begin}>{t('fifteen.replay')}</button>
      </div>
    </section></div>}
    {rewardOpen&&<RewardVideoModal studentId={student.id} rewardVideos={reward.videos} settingsOverride={reward.settings} title={t('fifteen.result')} continueLabel={t('fifteen.return')} onDismiss={()=>setRewardClaimed(true)} />}
    {pinModal}
  </main>;
}
