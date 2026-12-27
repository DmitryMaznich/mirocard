import {useEffect,useReducer,useRef,useState} from 'react';
import {useUiTranslation} from '@/shared/i18n/useUiTranslation';
import {useRewardSettings} from '@/features/rewards/useRewardSettings';
import {normalizeRewardVideoIds} from '@/shared/utils/rewardVideoPicker';
import {setBackInterceptor} from '@/shared/navigation/backInterceptor';
import {BackArrowIcon} from '@/shared/components/ArrowIcons';
import RewardVideoModal from '@/shared/components/RewardVideoModal';
import {FIFTEEN_MOVE_MS,FIFTEEN_STEPS,createFifteen,fifteenCanMove,fifteenGoal,fifteenReducer,fifteenStart,loadFifteen,saveFifteen} from './fifteenEngine';
import {FifteenMini} from './FifteenArt';
import {ParkingBell} from './ParkingArt';
import './games.css';
import './fifteen.css';

const STEP_IDS=Object.keys(FIFTEEN_STEPS).map(Number);
const PRIZE_KEYS=['fifteen.prizeOne','fifteen.prizeTwo','fifteen.prizeThree'];
const RING_MS=700,DRAG_START=6,DRAG_ENOUGH=.3;

export default function FifteenGame({student,onStart,onBack}) {
  const {t}=useUiTranslation();
  const settings=useRewardSettings(student.id);
  const [saved]=useState(()=>loadFifteen(student.id));
  const [step,setStep]=useState(saved.step),[sample,setSample]=useState(saved.sample),[locking,setLocking]=useState(saved.locking);
  const [state,dispatch]=useReducer(fifteenReducer,undefined,()=>createFifteen({...saved,...saved.round}));
  const [screen,setScreen]=useState(saved.round?'resume':'configure');
  const [paused,setPaused]=useState(false);
  const [reward,setReward]=useState(null),[rewardClaimed,setRewardClaimed]=useState(false);
  const [examples]=useState(()=>STEP_IDS.map(id=>fifteenStart(id,FIFTEEN_STEPS[id].boards-1)));
  const bellAudio=useRef(null),drag=useRef(null);

  const {columns,rows,board,phase,hint,boards,boardNumber}=state;
  const playing=screen==='play',finished=playing&&phase==='finished';
  const hasVideo=normalizeRewardVideoIds(reward?.videos??[]).length>0;
  const rewardOpen=finished&&hasVideo&&!rewardClaimed;
  const covered=!playing||paused||finished;
  const solved=phase==='ready'||phase==='celebrating'||phase==='finished';
  const blank=board.indexOf(0),aim=hint?.kind==='goal'?hint.tiles:[];

  useEffect(()=>{
    if(paused||(phase!=='moving'&&phase!=='celebrating'))return undefined;
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer=phase==='moving'?setTimeout(()=>dispatch({type:'settled'}),reduced?30:FIFTEEN_MOVE_MS)
      :setTimeout(()=>dispatch({type:'celebrated'}),RING_MS);
    return()=>clearTimeout(timer);
  },[phase,paused]);
  useEffect(()=>{
    if(!playing)return;
    // An untouched first board is not worth asking about next time; after the bell the round is over.
    const started=(state.moves>0||boardNumber>0||phase==='ready')&&phase!=='celebrating'&&phase!=='finished';
    if(started||phase!=='playing')saveFifteen(student.id,{step:state.step,sample,locking,round:started?{board,boardNumber}:null});
  },[playing,phase,board,boardNumber,state.moves,state.step,sample,locking,student.id]);
  useEffect(()=>{
    setBackInterceptor(()=>{
      if(rewardOpen)setRewardClaimed(true);
      else if(!playing||finished)onBack();
      else setPaused(value=>!value);
      return true;
    });
    return()=>setBackInterceptor(null);
  },[rewardOpen,playing,finished,onBack]);

  function enter() {
    onStart();
    setReward({settings,videos:[...(student.rewardVideos??[])]});setRewardClaimed(false);
    setPaused(false);setScreen('play');
  }
  function begin() {
    saveFifteen(student.id,{step,sample,locking,round:null});
    dispatch({type:'new',game:createFifteen({step,locking})});
    enter();
  }
  const nextBoard=()=>dispatch({type:'new',game:createFifteen({step:state.step,locking,boardNumber:boardNumber+1})});
  function ring() {
    const sound=bellAudio.current;
    if(sound){sound.currentTime=0;sound.play().catch(()=>{});}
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
  const prizeText=id=>t(PRIZE_KEYS[FIFTEEN_STEPS[id].boards-1]);
  const done=boardNumber+(solved?1:0);
  return <main className="games-home fifteen-game" data-phase={phase} data-step={state.step} data-moves={state.moves}>
    <audio ref={bellAudio} src="/game-art/parking-v1/bell.mp3" preload="auto" />
    <div className="fifteen-content" inert={covered} aria-hidden={covered||undefined} style={{'--ratio':columns/rows}}>
      <button className="games-icon fifteen-back" aria-label={t('fifteen.back')} onClick={()=>setPaused(true)}><BackArrowIcon /></button>
      <div className="fifteen-side">
        {sample&&<div className="fifteen-sample" role="img" aria-label={t('fifteen.sample')} style={{'--columns':columns}}>
          {fifteenGoal(board.length).map(value=><i key={value}>{value||''}</i>)}
        </div>}
        {boards>1&&<div className="fifteen-progress" role="img" aria-label={t('fifteen.progress',{done,total:boards})}>
          {Array.from({length:boards},(_,i)=><i key={i} data-state={i<done?'done':i===done?'now':'later'} />)}
        </div>}
      </div>
      <div className="fifteen-stage">
        <div className="fifteen-board" style={{'--columns':columns,'--rows':rows}}>
          <div key={`${state.step}-${boardNumber}`} className="fifteen-well" data-aim={aim.length>0||undefined} role="group" aria-label={t('fifteen.board')}>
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
        {!solved?<button className="fifteen-hint" onClick={()=>dispatch({type:'hint'})}>{t('fifteen.hint')}</button>
          :boardNumber<boards-1?<button className="games-primary fifteen-next" onClick={nextBoard}>{t('fifteen.next')}</button>
          :<button className="fifteen-bell" aria-label={t('fifteen.bell')} disabled={phase!=='ready'} onClick={ring}><ParkingBell /></button>}
      </div>
      <span className="fifteen-announcement" role="status">
        {solved?t('fifteen.ready'):aim.length?t('fifteen.goalHint',{numbers:aim.join(', ')}):hint?t('fifteen.moveHint',{number:hint.tile}):''}
      </span>
    </div>

    {screen==='resume'&&<div className="games-overlay"><section className="games-dialog fifteen-dialog" role="dialog" aria-modal="true" aria-labelledby="fifteen-resume-title">
      <div className="fifteen-dialog-body">
        <h2 id="fifteen-resume-title">{t('fifteen.resumeTitle')}</h2>
        <div className="fifteen-resume"><FifteenMini board={board} columns={columns} lock={state.fixed} /><p>{t('fifteen.resumeText',{step:state.step})}</p></div>
      </div>
      <div className="games-dialog-actions">
        <button className="games-secondary" onClick={()=>setScreen('configure')}>{t('fifteen.restart')}</button>
        <button className="games-primary" autoFocus onClick={enter}>{t('fifteen.continue')}</button>
      </div>
    </section></div>}
    {screen==='configure'&&<div className="games-overlay"><section className="games-dialog fifteen-dialog fifteen-dialog--start" role="dialog" aria-modal="true" aria-labelledby="fifteen-start-title">
      <div className="fifteen-dialog-body">
        <h2 id="fifteen-start-title">{t('fifteen.title')}</h2>
        <div className="fifteen-steps" role="radiogroup" aria-label={t('fifteen.steps')}>
          {STEP_IDS.map((id,i)=><button key={id} type="button" role="radio" aria-checked={step===id} aria-label={t('fifteen.stepLabel',{step:id,text:stepText(id)})} onClick={()=>setStep(id)}>
            <span className="fifteen-mini-slot"><FifteenMini board={examples[i]} columns={FIFTEEN_STEPS[id].columns} lock={FIFTEEN_STEPS[id].lock} /></span>{id}
          </button>)}
        </div>
        <p className="fifteen-detail">{stepText(step)} {prizeText(step)}</p>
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
        <button className="games-secondary" onClick={()=>setScreen('configure')}>{t('fifteen.configure')}</button>
        <button className="games-primary" autoFocus onClick={begin}>{t('fifteen.replay')}</button>
      </div>
    </section></div>}
    {rewardOpen&&<RewardVideoModal studentId={student.id} rewardVideos={reward.videos} settingsOverride={reward.settings} title={t('fifteen.result')} continueLabel={t('fifteen.return')} onDismiss={()=>setRewardClaimed(true)} />}
  </main>;
}
