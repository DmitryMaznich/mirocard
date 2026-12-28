import {useEffect,useReducer,useRef,useState} from 'react';
import {useUiTranslation} from '@/shared/i18n/useUiTranslation';
import {useRewardSettings} from '@/features/rewards/useRewardSettings';
import {normalizeRewardVideoIds} from '@/shared/utils/rewardVideoPicker';
import {setBackInterceptor} from '@/shared/navigation/backInterceptor';
import {BackArrowIcon} from '@/shared/components/ArrowIcons';
import RewardVideoModal from '@/shared/components/RewardVideoModal';
import {FIFTEEN_MOVE_MS,FIFTEEN_STEPS,createFifteen,fifteenCanMove,fifteenGoal,fifteenReducer,fifteenSolved,fifteenStart,loadFifteen,saveFifteen} from './fifteenEngine';
import {useAdultPin} from '@/topics/renderers/math_tests/adultPin';
import {FifteenMini} from './FifteenArt';
import {PrizeSettings,PrizeTrack} from './PuzzlePrize';
import {usePuzzlePrize} from './usePuzzlePrize';
import {GameSettings,GameStart,VideoPrizeSection} from './GameShell';
import {prizeOn,switchPrize} from './gameSettings';
import {ParkingBell} from './ParkingArt';
import './games.css';
import './fifteen.css';

const STEP_IDS=Object.keys(FIFTEEN_STEPS).map(Number);
const RING_MS=700,DRAG_START=6,DRAG_ENOUGH=.3;

export default function FifteenGame({student,prefs,onPrefs,onStart,onBack}) {
  const {t}=useUiTranslation();
  const settings=useRewardSettings(student.id);
  const prize=usePuzzlePrize(student.id,'fifteen');
  const [saved]=useState(()=>loadFifteen(student.id));
  const [step,setStep]=useState(saved.step),[sample,setSample]=useState(saved.sample),[locking,setLocking]=useState(saved.locking);
  const [state,dispatch]=useReducer(fifteenReducer,undefined,()=>createFifteen({...saved,...saved.round}));
  const [screen,setScreen]=useState('start');
  const {ask,modal:pin}=useAdultPin();
  const [paused,setPaused]=useState(false);
  const [reward,setReward]=useState(null),[rewardClaimed,setRewardClaimed]=useState(false);
  const [examples]=useState(()=>STEP_IDS.map(id=>fifteenStart(id,2)));
  const bellAudio=useRef(null),drag=useRef(null);

  const {columns,rows,board,phase,hint,hinted}=state;
  const [boardNumber,setBoardNumber]=useState(0);
  const playing=screen==='play',finished=playing&&phase==='finished';
  const promised=prizeOn(prefs,'fifteen')?student.rewardVideos:[];
  const hasVideo=normalizeRewardVideoIds((playing?reward?.videos:promised)??[]).length>0;
  const track=prize.track(state.step),last=!hasVideo||track.full;
  const rewardOpen=finished&&hasVideo&&!rewardClaimed;
  // The board left last time, if the adult has not moved to another step since.
  const waiting=!playing&&phase!=='finished'&&state.moves>0&&state.step===step;
  const covered=!playing||paused||finished;
  const solved=phase==='ready'||phase==='celebrating'||phase==='finished';
  const blank=board.indexOf(0),aim=hint?.kind==='goal'?hint.tiles:[];

  useEffect(()=>{
    if(paused||(phase!=='moving'&&phase!=='celebrating'))return undefined;
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer=phase==='moving'?setTimeout(()=>{
      if(hasVideo&&fifteenSolved(board))prize.add(state.step,hinted);
      dispatch({type:'settled'});
    },reduced?30:FIFTEEN_MOVE_MS)
      :setTimeout(()=>dispatch({type:'celebrated'}),RING_MS);
    return()=>clearTimeout(timer);
    // The board and the counters do not change while a tile travels.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[phase,paused]);
  useEffect(()=>{
    // A tile on its way is not saved: a solved board must be saved together with its prize cell.
    if(phase==='moving')return;
    // An untouched board is not worth asking about next time; after the bell the round is over.
    const started=state.moves>0&&phase!=='celebrating'&&phase!=='finished'&&state.step===step;
    saveFifteen(student.id,{step,sample,locking,round:started?{board,moves:state.moves,hinted}:null});
  },[phase,board,hinted,state.moves,state.step,step,sample,locking,student.id]);
  useEffect(()=>{
    setBackInterceptor(()=>{
      if(rewardOpen)setRewardClaimed(true);
      else if(screen==='settings')setScreen('start');
      else if(!playing||finished)onBack();
      else setPaused(value=>!value);
      return true;
    });
    return()=>setBackInterceptor(null);
  },[rewardOpen,screen,playing,finished,onBack]);

  function enter() {
    onStart();
    setReward({settings,videos:[...(promised??[])]});setRewardClaimed(false);
    setPaused(false);setScreen('play');
  }
  function openBoard(id,solved=false) {
    const {columns:across,rows:down}=FIFTEEN_STEPS[id];
    dispatch({type:'new',game:createFifteen({step:id,locking,boardNumber,...(solved&&{board:fifteenGoal(across*down)})})});
    setBoardNumber(boardNumber+1);
  }
  const openSettings=()=>ask(()=>{prize.renew();setScreen('settings');});
  function resume() {
    dispatch({type:'new',game:createFifteen({step,locking,board,moves:state.moves,hinted})});
    enter();
  }
  function begin() {
    saveFifteen(student.id,{step,sample,locking,round:null});
    // A full track without its bell (the game was closed): the prize is still waiting.
    openBoard(step,!playing&&hasVideo&&prize.due(step));
    prize.renew();
    enter();
  }
  function ring() {
    const sound=bellAudio.current;
    if(sound){sound.currentTime=0;sound.play().catch(()=>{});}
    if(hasVideo)prize.claim(state.step);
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
  const stepText=id=>t(`fifteen.step${id}`);
  if(screen==='settings')return <GameSettings title={t('fifteen.title')} onDone={()=>setScreen('start')}>
    <section>
      <h2>{t('fifteen.steps')}</h2>
      <div className="fifteen-steps" role="radiogroup" aria-label={t('fifteen.steps')}>
        {STEP_IDS.map((id,i)=><button key={id} type="button" role="radio" aria-checked={step===id} aria-label={t('fifteen.stepLabel',{step:id,text:stepText(id)})} onClick={()=>setStep(id)}>
          <span className="fifteen-mini-slot"><FifteenMini board={examples[i]} columns={FIFTEEN_STEPS[id].columns} lock={FIFTEEN_STEPS[id].lock} /></span>{id}
        </button>)}
      </div>
      <p className="fifteen-detail">{stepText(step)}</p>
      <button type="button" className="fifteen-toggle" role="switch" aria-checked={sample} onClick={()=>setSample(!sample)}>{t('fifteen.showSample')}</button>
      {step===7&&<button type="button" className="fifteen-toggle" role="switch" aria-checked={locking} onClick={()=>setLocking(!locking)}>{t('fifteen.lockRows')}</button>}
    </section>
    <VideoPrizeSection student={student} label={t('games.prizeBoards')} on={prizeOn(prefs,'fifteen')} onChange={on=>onPrefs(switchPrize(prefs,'fifteen',on))}>
      <PrizeSettings prize={prize} level={step} />
    </VideoPrizeSection>
  </GameSettings>;
  if(screen==='start')return <>
    <GameStart title={t('fifteen.title')} onBack={onBack} onSettings={openSettings} onPlay={waiting?resume:begin} playLabel={waiting?t('games.continue'):undefined} onRestart={waiting?begin:undefined}>
      <div className="game-puzzle"><FifteenMini board={waiting?board:examples[step-1]} columns={FIFTEEN_STEPS[step].columns} lock={waiting?state.fixed:FIFTEEN_STEPS[step].lock} />{hasVideo&&<PrizeTrack track={prize.track(step)} />}</div>
    </GameStart>{pin}
  </>;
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
        {hasVideo&&<PrizeTrack track={track} skipped={hinted&&!prize.countHinted} />}
        {!solved?<button className="fifteen-hint" onClick={()=>dispatch({type:'hint'})}>{t('fifteen.hint')}</button>
          :!last?<button className="games-primary fifteen-next" onClick={()=>openBoard(state.step)}>{t('gamesPrize.next')}</button>
          :<button className="fifteen-bell" aria-label={t('fifteen.bell')} disabled={phase!=='ready'} onClick={ring}><ParkingBell /></button>}
      </div>
      <span className="fifteen-announcement" role="status">
        {solved?t('fifteen.ready'):aim.length?t('fifteen.goalHint',{numbers:aim.join(', ')}):hint?t('fifteen.moveHint',{number:hint.tile}):''}
      </span>
    </div>

    {paused&&<div className="games-overlay"><section className="games-dialog fifteen-dialog" role="dialog" aria-modal="true" aria-labelledby="fifteen-pause-title">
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
        <button className="games-secondary" onClick={openSettings}>{t('fifteen.configure')}</button>
        <button className="games-primary" autoFocus onClick={begin}>{t('fifteen.replay')}</button>
      </div>
    </section></div>}
    {rewardOpen&&<RewardVideoModal studentId={student.id} rewardVideos={reward.videos} settingsOverride={reward.settings} title={t('fifteen.result')} continueLabel={t('fifteen.return')} onDismiss={()=>setRewardClaimed(true)} />}
    {pin}
  </main>;
}
