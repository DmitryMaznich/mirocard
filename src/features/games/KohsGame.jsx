import {useEffect,useRef,useState} from 'react';
import {useUiTranslation} from '@/shared/i18n/useUiTranslation';
import {useRewardSettings} from '@/features/rewards/useRewardSettings';
import {normalizeRewardVideoIds} from '@/shared/utils/rewardVideoPicker';
import {setBackInterceptor} from '@/shared/navigation/backInterceptor';
import {BackArrowIcon} from '@/shared/components/ArrowIcons';
import RewardVideoModal from '@/shared/components/RewardVideoModal';
import {useAdultPin} from '@/features/settings/useAdultPin';
import {KOHS_LEVELS,KOHS_STEPS,clearKohsSummary,createKohs,cubeOf,kohsItem,kohsLevel,kohsLevelStarted,kohsMastered,kohsRecorded,kohsReducer,kohsSolved,kohsStep,kohsTarget,loadKohs,restartKohsLevel,saveKohs} from './kohsEngine';
import {KohsCube,KohsPicture} from './KohsArt';
import KohsSummary from './KohsSummary';
import {PrizeSettings,PrizeTrack} from './PuzzlePrize';
import {usePuzzlePrize} from './usePuzzlePrize';
import PuzzleStart from './PuzzleStart';
import {ParkingBell} from './ParkingArt';
import './games.css';
// The dialogs are the ones of «Пятнашки».
import './fifteen.css';
import './kohs.css';

const TRAY=['1','0','t'];
const CARD_PICTURES={beginner:[3,3],amateur:[7,3],expert:[11,3],master:[14,3],grandmaster:[17,5]};
const RING_MS=700,DRAG_START=10;
// The child may have walked away: a longer break counts as a minute.
const LONGEST_PAUSE=60000;
const PRIZE_WORDS='kohs.prize';

export default function KohsGame({student,onStart,onBack}) {
  const {t}=useUiTranslation();
  const settings=useRewardSettings(student.id);
  const prize=usePuzzlePrize(student.id,'kohs');
  const {ask:askPin,cancel:cancelPin,open:pinOpen,modal:pinModal}=useAdultPin();
  const [saved]=useState(()=>loadKohs(student.id));
  const [progress,setProgress]=useState(saved.progress);
  const [state,setState]=useState(()=>createKohs(saved.round??{step:kohsStep(saved.progress)}));
  const [screen,setScreen]=useState(saved.round?'resume':'start');
  const [paused,setPaused]=useState(false);
  const [reward,setReward]=useState(null),[rewardClaimed,setRewardClaimed]=useState(false);
  const [boardNumber,setBoardNumber]=useState(0),[lifted,setLifted]=useState(null);
  const bellAudio=useRef(null),drag=useRef(null),ghost=useRef(null),lastMove=useRef(0);

  const {step,size,cells,phase,hint,picked,pattern}=state;
  const {floor,lines}=KOHS_STEPS[step];
  const boardLevel=kohsLevel(step).id;
  const playing=screen==='play',finished=playing&&phase==='finished',solved=phase!=='playing';
  const hasVideo=normalizeRewardVideoIds((playing?reward?.videos:student.rewardVideos)??[]).length>0;
  const track=prize.track(boardLevel),last=!hasVideo||track.full;
  const rewardOpen=finished&&hasVideo&&!rewardClaimed;
  const covered=!playing||paused||finished;
  const target=hint&&!solved?kohsTarget(state):-1;

  // The clock of the adult's summary runs only while the child can play.
  useEffect(()=>{
    if(covered)return undefined;
    const restart=()=>{lastMove.current=performance.now();};
    restart();
    document.addEventListener('visibilitychange',restart);
    return()=>document.removeEventListener('visibilitychange',restart);
  },[covered,boardNumber]);
  useEffect(()=>{
    if(paused||phase!=='celebrating')return undefined;
    const timer=setTimeout(()=>setState(current=>kohsReducer(current,{type:'celebrated'})),RING_MS);
    return()=>clearTimeout(timer);
  },[phase,paused]);
  useEffect(()=>{
    if(!playing)return;
    // An empty board is not worth asking about next time; after the bell the round is over.
    const started=cells.some(Boolean)&&phase!=='celebrating'&&phase!=='finished';
    saveKohs(student.id,progress,started?{step,index:state.index,cells,lines:state.lines,shown:state.shown,helped:state.helped,moves:state.moves,ms:state.ms}:null);
  },[playing,phase,progress,step,cells,state.index,state.lines,state.shown,state.helped,state.moves,state.ms,student.id]);
  useEffect(()=>{
    setBackInterceptor(()=>{
      if(pinOpen)cancelPin();
      else if(rewardOpen)setRewardClaimed(true);
      else if(screen==='summary')setScreen('configure');
      else if(!playing||finished)onBack();
      else setPaused(value=>!value);
      return true;
    });
    return()=>setBackInterceptor(null);
  },[pinOpen,cancelPin,rewardOpen,screen,playing,finished,onBack]);

  function act(action) {
    let next=kohsReducer(state,action);
    if(next===state)return;
    if(state.phase==='playing'&&state.ms!==null) {
      const now=performance.now();
      next={...next,ms:state.ms+Math.round(Math.min(LONGEST_PAUSE,now-lastMove.current))};
      lastMove.current=now;
    }
    // The solved board, its prize cell and the step are saved together.
    if(state.phase==='playing'&&next.phase==='ready') {
      if(hasVideo)prize.add(boardLevel,next.shown);
      setProgress(current=>kohsRecorded(kohsSolved(current,next),next));
    }
    setState(next);
  }
  function enter() {
    onStart();
    setReward({settings,videos:[...(student.rewardVideos??[])]});setRewardClaimed(false);
    setPaused(false);setScreen('play');
  }
  function openBoard(waiting=false) {
    const id=kohsStep(progress),index=progress.next[id]??0;
    setState(createKohs(waiting?{step:id,index:Math.max(0,index-1),solved:true}:{step:id,index}));
    setBoardNumber(boardNumber+1);
  }
  function configure() {askPin(()=>{prize.renew();setScreen('configure');});}
  function begin() {
    saveKohs(student.id,progress,null);
    // A full track without its bell (the game was closed): the prize is still waiting.
    openBoard(!playing&&hasVideo&&prize.due(progress.level));
    prize.renew();
    enter();
  }
  function ring() {
    const sound=bellAudio.current;
    if(sound){sound.currentTime=0;sound.play().catch(()=>{});}
    if(hasVideo)prize.claim(boardLevel);
    act({type:'bell'});
  }

  // One finger either taps (pick, place, turn) or carries a cube.
  const cellAt=(x,y)=>document.elementsFromPoint(x,y).map(item=>item.closest('.kohs-cell')).find(Boolean)??null;
  function markOver(cell) {
    const held=drag.current;
    if(held.over===cell)return;
    if(held.over)delete held.over.dataset.over;
    if(cell)cell.dataset.over='true';
    held.over=cell;
  }
  function press(event) {
    const item=event.target.closest('.kohs-cell,.kohs-pick');
    if(!item||covered||solved||drag.current||event.button)return;
    const from=item.dataset.index===undefined?null:Number(item.dataset.index);
    drag.current={pointer:event.pointerId,from,cube:from===null?{kind:item.dataset.pick,turns:0}:cells[from],x:event.clientX,y:event.clientY,moved:false,over:null};
    item.setPointerCapture?.(event.pointerId);
  }
  function carry(event) {
    const held=drag.current;
    if(!held||held.pointer!==event.pointerId||!held.cube)return;
    if(!held.moved) {
      if(Math.hypot(event.clientX-held.x,event.clientY-held.y)<DRAG_START)return;
      held.moved=true;
      act({type:'lift'});setLifted({cube:held.cube,from:held.from,x:event.clientX,y:event.clientY});
    }
    if(ghost.current){ghost.current.style.left=`${event.clientX}px`;ghost.current.style.top=`${event.clientY}px`;}
    markOver(cellAt(event.clientX,event.clientY));
  }
  function release(event,accepted) {
    const held=drag.current;
    if(!held||held.pointer!==event.pointerId)return;
    markOver(null);drag.current=null;setLifted(null);
    if(!accepted||covered)return;
    if(held.moved) {
      const cell=cellAt(event.clientX,event.clientY);
      act({type:'drop',cube:held.cube,from:held.from,to:cell?Number(cell.dataset.index):null});
    } else act(held.from===null?{type:'pick',kind:held.cube.kind}:{type:'tap',index:held.from});
  }
  const byKey=action=>event=>{if(event.detail===0&&!covered)act(action);};

  const level=KOHS_LEVELS.find(item=>item.id===progress.level),chosen=kohsStep(progress),nextLevel=KOHS_LEVELS[KOHS_LEVELS.indexOf(level)+1];
  const levelName=item=>t(`fifteen.level.${item.id}`);
  const stepText=id=>t(`kohs.step${id}`);
  const cubeName=cube=>t(`kohs.cube.${!cube?'empty':cube.kind==='t'?'two':cube.kind==='1'?'blue':'white'}`);
  const spot={left:`${target%size*100/size}%`,top:`${Math.floor(target/size)*100/size}%`,width:`${100/size}%`,height:`${100/size}%`};
  const startItem=kohsItem(chosen,progress.next[chosen]??0);
  const status=solved?t('kohs.ready'):hint?t(hint===2?'kohs.cubeHint':'kohs.cellHint',{number:target+1,cube:cubeName(cubeOf(pattern[target]))}):state.lines?t('kohs.linesHint'):'';
  return <main className="games-home fifteen-game kohs-game" data-phase={phase} data-step={step} data-pattern={pattern}>
    <audio ref={bellAudio} src="/game-art/exit-v1/bell.mp3" preload="auto" />
    <div className="kohs-content" inert={covered} aria-hidden={covered||undefined} style={{'--n':size,'--track-rows':playing&&hasVideo?Math.ceil(track.total/5):0}}
      onPointerDown={press} onPointerMove={carry} onPointerUp={event=>release(event,true)} onPointerCancel={event=>release(event,false)}>
      <button className="games-icon fifteen-back" aria-label={t('gamesPrize.back')} onClick={()=>setPaused(true)}><BackArrowIcon /></button>
      <div className="kohs-side">
        <div className="kohs-sample" role="img" aria-label={t('kohs.sample')}>
          <KohsPicture pattern={pattern} lines={solved?0:state.lines?2:lines} />
          {target>=0&&<span className="kohs-mark" style={spot} />}
        </div>
        {playing&&hasVideo&&<PrizeTrack track={track} words={PRIZE_WORDS} skipped={state.shown&&!prize.countHinted} />}
      </div>
      <div className="kohs-stage">
        <div className="kohs-board">
          <div key={boardNumber} className="kohs-well" role="group" aria-label={t('kohs.board')}>
            {floor&&<span className="kohs-floor"><KohsPicture pattern={pattern} lines={2} /></span>}
            {cells.map((cube,index)=><button key={index} type="button" className="kohs-cell" data-index={index} data-lifted={lifted?.from===index||undefined}
              aria-label={t('kohs.cell',{number:index+1,cube:cubeName(cube)})} onClick={byKey({type:'tap',index})}>
              {cube&&<KohsCube key={cube.kind} cube={cube} />}
            </button>)}
            {target>=0&&<span className="kohs-mark" style={spot}>{hint===2&&<KohsCube cube={cubeOf(pattern[target])} />}</span>}
          </div>
        </div>
      </div>
      <div className="kohs-tools">
        {!solved?<>
          <div className="kohs-tray" role="group" aria-label={t('kohs.tray')}>{TRAY.map(kind=><button key={kind} type="button" className="kohs-pick" data-pick={kind} aria-pressed={picked===kind}
            aria-label={t(`kohs.cube.${kind==='t'?'two':kind==='1'?'blue':'white'}`)} onClick={byKey({type:'pick',kind})}><KohsCube cube={{kind,turns:0}} /></button>)}</div>
          <button className="fifteen-hint" onClick={()=>act({type:'hint'})}>{t('fifteen.hint')}</button>
        </>:<>
          {state.name&&<strong className="kohs-name">{t(`kohs.name.${state.name}`)}</strong>}
          {!last?<button className="games-primary fifteen-next" onClick={()=>openBoard()}>{t('gamesPrize.next')}</button>
            :<button className="fifteen-bell" aria-label={t('kohs.bell')} disabled={phase!=='ready'} onClick={ring}><ParkingBell /></button>}
        </>}
      </div>
      {lifted&&<span ref={ghost} className="kohs-ghost" style={{left:lifted.x,top:lifted.y}}><KohsCube cube={lifted.cube} /></span>}
      <span className="fifteen-announcement" role="status">{status}</span>
    </div>

    {screen==='resume'&&<div className="games-overlay"><section className="games-dialog fifteen-dialog" role="dialog" aria-modal="true" aria-labelledby="kohs-resume-title">
      <div className="fifteen-dialog-body">
        <h2 id="kohs-resume-title">{t('fifteen.resumeTitle')}</h2>
        <div className="fifteen-resume"><KohsPicture className="kohs-picture--resume" pattern={pattern} lines={lines} /><p>{t('kohs.resumeText',{level:levelName(kohsLevel(step))})}</p></div>
      </div>
      <div className="games-dialog-actions">
        <button className="games-secondary" onClick={()=>setScreen('start')}>{t('fifteen.restart')}</button>
        <button className="games-primary" autoFocus onClick={enter}>{t('fifteen.continue')}</button>
      </div>
    </section></div>}
    {screen==='start'&&<PuzzleStart title={t('kohs.title')} level={`${levelName(level)}. ${stepText(chosen)}`} track={hasVideo?prize.track(level.id):null} words={PRIZE_WORDS} onPlay={begin} onSettings={configure} onBack={onBack}>
      <KohsPicture className="kohs-picture--start" pattern={startItem.pattern} lines={KOHS_STEPS[chosen].lines} />
    </PuzzleStart>}
    {screen==='configure'&&<div className="games-overlay"><section className="games-dialog fifteen-dialog fifteen-dialog--start" role="dialog" aria-modal="true" aria-labelledby="kohs-start-title">
      <div className="fifteen-dialog-body">
        <h2 id="kohs-start-title">{t('kohs.title')}</h2>
        <div className="fifteen-steps" role="radiogroup" aria-label={t('fifteen.levels')}>
          {KOHS_LEVELS.map(item=>{
            const [cardStep,index]=CARD_PICTURES[item.id];
            return <button key={item.id} type="button" role="radio" aria-checked={level===item} onClick={()=>setProgress({...progress,level:item.id})}>
              <span className="fifteen-mini-slot"><KohsPicture className="kohs-picture--card" pattern={kohsItem(cardStep,index).pattern} lines={KOHS_STEPS[cardStep].lines} /></span>
              <strong>{levelName(item)}</strong><span className="fifteen-level-text">{t(`kohs.levelText.${item.id}`)}</span>
            </button>;
          })}
        </div>
        <div className="fifteen-detail">
          <span>{t('kohs.grows')}</span>
          {kohsMastered(progress)&&nextLevel&&<strong>{t('fifteen.mastered',{level:levelName(nextLevel)})}</strong>}
          {kohsLevelStarted(progress)&&<button type="button" className="games-secondary" onClick={()=>setProgress(restartKohsLevel(progress))}>{t('fifteen.restartLevel')}</button>}
        </div>
        <button type="button" className="games-secondary kohs-summary-open" onClick={()=>setScreen('summary')}>{t('kohs.summary.open')}</button>
        <PrizeSettings prize={prize} level={level.id} hasVideo={hasVideo} words={PRIZE_WORDS} />
        <p className="kohs-note">{t('kohs.note')}</p>
      </div>
      <div className="games-dialog-actions">
        <button className="games-secondary" onClick={onBack}>{t('gamesPrize.back')}</button>
        <button className="games-primary" autoFocus onClick={begin}>{t('fifteen.start')}</button>
      </div>
    </section></div>}
    {screen==='summary'&&<KohsSummary progress={progress} onClear={()=>setProgress(clearKohsSummary(progress))} onBack={()=>setScreen('configure')} />}
    {playing&&paused&&<div className="games-overlay"><section className="games-dialog fifteen-dialog" role="dialog" aria-modal="true" aria-labelledby="kohs-pause-title">
      <div className="fifteen-dialog-body"><h2 id="kohs-pause-title">{t('fifteen.pause')}</h2><p>{t('kohs.pauseText')}</p></div>
      <div className="games-dialog-actions">
        <button className="games-secondary" onClick={onBack}>{t('gamesPrize.back')}</button>
        <button className="games-primary" autoFocus onClick={()=>setPaused(false)}>{t('fifteen.continue')}</button>
      </div>
    </section></div>}
    {finished&&!rewardOpen&&<div className="games-overlay"><section className="games-dialog fifteen-dialog" role="dialog" aria-modal="true" aria-labelledby="kohs-result-title">
      <div className="fifteen-dialog-body"><h2 id="kohs-result-title">{t('kohs.ready')}</h2><p>{t('fifteen.resultText')}</p></div>
      <div className="games-dialog-actions">
        <button className="games-secondary" onClick={onBack}>{t('gamesPrize.back')}</button>
        <button className="games-secondary" onClick={configure}>{t('fifteen.configure')}</button>
        <button className="games-primary" autoFocus onClick={begin}>{t('fifteen.replay')}</button>
      </div>
    </section></div>}
    {rewardOpen&&<RewardVideoModal studentId={student.id} rewardVideos={reward.videos} settingsOverride={reward.settings} title={t('kohs.ready')} continueLabel={t('kohs.return')} onDismiss={()=>setRewardClaimed(true)} />}
    {pinModal}
  </main>;
}
