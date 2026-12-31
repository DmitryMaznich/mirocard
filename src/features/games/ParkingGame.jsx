import {useEffect,useReducer,useRef,useState} from 'react';
import {useUiTranslation} from '@/shared/i18n/useUiTranslation';
import {useRewardSettings} from '@/features/rewards/useRewardSettings';
import {normalizeRewardVideoIds} from '@/shared/utils/rewardVideoPicker';
import {setBackInterceptor} from '@/shared/navigation/backInterceptor';
import {BackArrowIcon} from '@/shared/components/ArrowIcons';
import RewardVideoModal from '@/shared/components/RewardVideoModal';
import {loadParkingSetup,saveParkingSetup} from './parkingSetup';
import {createParking,parkingReducer,parkingCanMove,parkingHint,parkingSolved,PARKING_LEVELS,PARKING_MOVE_MS} from './parkingEngine';
import {ParkingSprite,ParkingBell,ParkingBuilding} from './ParkingArt';
import {PrizeSettings,PrizeTrack} from './PuzzlePrize';
import {usePuzzlePrize} from './usePuzzlePrize';
import {useAdultPin} from '@/features/settings/useAdultPin';
import PuzzleStart from './PuzzleStart';
import './games.css';
import './parking.css';

const CAR_KEYS=['parking.yellowCar','parking.blueCar','parking.redCar','parking.greenCar'];
const GARAGE_KEYS=['parking.yellowGarage','parking.blueGarage','parking.redGarage','parking.greenGarage'];
const PALETTES=['yellow','blue','coral','green'];
const SYMBOLS=['●','▲','■','◆'];

export default function ParkingGame({student,initialAdultName,onNameChange,onStart,onBack}) {
  const {t}=useUiTranslation();
  const settings=useRewardSettings(student.id);
  const prize=usePuzzlePrize(student.id,'parking');
  const {ask:askPin,cancel:cancelPin,open:pinOpen,modal:pinModal}=useAdultPin();
  const [setup]=useState(()=>loadParkingSetup(student.id));
  const [hinted,setHinted]=useState(false);
  const [state,dispatch]=useReducer(parkingReducer,undefined,()=>createParking());
  const [configure,setConfigure]=useState(true),[level,setLevel]=useState(setup.level);
  const [settingsOpen,setSettingsOpen]=useState(false);
  const [puzzleNumber,setPuzzleNumber]=useState(0);
  const [playMode,setPlayMode]=useState(setup.playMode);
  const [adultName,setAdultName]=useState(setup.adultName||initialAdultName||t('parking.defaultPartner'));
  const [paused,setPaused]=useState(false),[hint,setHint]=useState(null);
  const [reward,setReward]=useState(null),[rewardClaimed,setRewardClaimed]=useState(false);
  const [soundEnabled,setSoundEnabled]=useState(true);
  const bellAudio=useRef(null);
  const names=[student.name||t('parking.child'),adultName.trim()||t('parking.defaultPartner')];
  const finished=state.phase==='finished',celebrating=state.phase==='celebrating';
  const ready=state.phase==='ready',locked=configure||paused||state.phase!=='playing';
  const hasVideo=normalizeRewardVideoIds(configure?student.rewardVideos??[]:reward?.videos??[]).length>0;
  const rewardOpen=finished&&!configure&&hasVideo&&!rewardClaimed;
  const track=prize.track(state.level),last=!hasVideo||track.full;
  const together=state.playMode==='together';
  const celebrationText=t(together?'parking.celebrating':'parking.soloCelebrating');

  useEffect(()=>{
    if(paused||state.phase!=='moving')return undefined;
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer=setTimeout(()=>{
      if(hasVideo&&parkingSolved(state.board,state.columns))prize.add(state.level,hinted);
      dispatch({type:'settled'});
    },reduced?60:PARKING_MOVE_MS);
    return()=>clearTimeout(timer);
    // The board and the counters do not change while a car moves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[state.phase,paused]);
  useEffect(()=>{
    setBackInterceptor(()=>{
      if(pinOpen)cancelPin();
      else if(rewardOpen)setRewardClaimed(true);
      else if(configure||finished)onBack();
      else setPaused(value=>!value);
      return true;
    });
    return()=>setBackInterceptor(null);
  },[pinOpen,cancelPin,rewardOpen,configure,finished,onBack]);

  function openPuzzle(puzzle) {
    setPuzzleNumber(number=>number+1);dispatch({type:'new',puzzle});setHint(null);setHinted(false);
  }
  function openSettings() {
    askPin(()=>{prize.renew();setConfigure(true);setSettingsOpen(true);});
  }
  function begin() {
    onStart();
    const name=adultName.trim()||t('parking.defaultPartner');
    if(playMode==='together'){setAdultName(name);onNameChange(name);}
    // The adult's choice stays for the next lesson: the child starts the game without the PIN.
    saveParkingSetup(student.id,{level,playMode,adultName:playMode==='together'?name:setup.adultName});
    // A full track without its bell (the game was closed): the prize is still waiting.
    openPuzzle(createParking(level,Math.random,playMode,configure&&hasVideo&&prize.due(level)));
    prize.renew();setPaused(false);
    setReward({settings,videos:[...(student.rewardVideos??[])]});setRewardClaimed(false);setConfigure(false);setSettingsOpen(false);
  }
  function move(index) {
    if(locked||!parkingCanMove(state,index))return;
    setHint(null);
    dispatch({type:'move',index});
  }
  function ring() {
    if(!ready||paused||configure)return;
    const sound=bellAudio.current;
    if(soundEnabled&&sound){
      sound.currentTime=0;
      sound.play().catch(()=>{});
    }
    if(hasVideo)prize.claim(state.level);
    dispatch({type:'bell'});
  }
  function toggleSound() {
    if(soundEnabled)bellAudio.current?.pause();
    setSoundEnabled(!soundEnabled);
  }
  function showHint() {
    const index=parkingHint(state);
    setHint(index===null?null:state.board[index].id);
    if(index!==null)setHinted(true);
  }

  const vacancy=state.board.indexOf(null);
  const lanes=state.palette.map(color=>({color:PALETTES[color],label:t(GARAGE_KEYS[color]),symbol:SYMBOLS[color]}));
  return <main className="games-home parking-game" data-paused={paused}>
    <audio ref={bellAudio} src="/game-art/parking-v1/bell.mp3" preload="auto" />
    <div className="parking-content" inert={configure||paused||rewardOpen||finished} aria-hidden={configure||paused||rewardOpen||finished||undefined}>
      <header className="parking-header">
        <button className="games-icon" aria-label={t('parking.back')} onClick={()=>setPaused(true)}><BackArrowIcon /></button>
      </header>
      <div className="parking-turn" role="status">
        {together&&!ready&&!celebrating&&!finished&&<span className="parking-player" data-active="true">{t('parking.turn',{name:names[state.turn]})}</span>}
      </div>
      <span className="parking-announcement" role="status">
        {ready?t(last?'parking.ready':'parking.result'):celebrating?celebrationText:''}
      </span>
      <div className="parking-play-area">
        <div className="parking-play-layout">
          <section key={puzzleNumber} className="parking-lot" data-phase={state.phase}
            style={{'--columns':state.columns,'--rows':state.rows}} aria-label={t('parking.board')}>
            <ParkingBuilding title={t('parking.title')} lanes={lanes} onClosed={()=>dispatch({type:'celebrated'})} />
            <div className="parking-grid" data-phase={state.phase} data-play-mode={state.playMode} data-turn={state.turn} data-moves={state.moves}>
              <div className="parking-lanes" aria-hidden="true">
                {lanes.map(({color})=><div key={color} data-color={color} />)}
              </div>
              <div className="parking-traffic">
                {!celebrating&&!finished&&<div className="parking-empty" role="img" aria-label={t('parking.empty')}
                  style={{'--column':vacancy%state.columns,'--row':Math.floor(vacancy/state.columns)}}><span /></div>}
                {state.board.map((car,index)=>{
                  if(!car)return null;
                  const movable=parkingCanMove(state,index);
                  const color=state.palette[car.color];
                  return <button key={car.id} className="parking-piece" data-car={car.id} data-index={index}
                    data-color={car.color} data-movable={movable} data-hint={hint===car.id}
                    disabled={locked} aria-disabled={locked||!movable} aria-label={t(CAR_KEYS[color])}
                    onClick={()=>move(index)} style={{'--column':index%state.columns,'--row':Math.floor(index/state.columns)}}>
                    <span className="parking-piece-surface">
                      <ParkingSprite color={color} /><span className="parking-shape" aria-hidden="true">{SYMBOLS[color]}</span>
                    </span>
                  </button>;
                })}
              </div>
            </div>
          </section>
          <div className="parking-actions">
            {!configure&&hasVideo&&<PrizeTrack track={track} skipped={hinted&&!prize.countHinted} />}
            {ready&&!last&&<button type="button" className="games-primary parking-next" onClick={()=>openPuzzle(createParking(state.level,Math.random,state.playMode))}>{t('gamesPrize.next')}</button>}
            <button type="button" className="parking-bell" hidden={!last||(!ready&&!celebrating)} disabled={celebrating}
              data-ringing={celebrating} aria-hidden={celebrating||undefined} aria-label={t('parking.bellLabel')} onClick={ring}>
              <ParkingBell />
            </button>
            {(state.phase==='playing'||state.phase==='moving')&&<button className="parking-hint" disabled={locked} onClick={showHint}>{t('parking.hint')}</button>}
          </div>
        </div>
      </div>
    </div>
    {configure&&!settingsOpen&&<PuzzleStart title={t(playMode==='solo'?'parking.soloIntroTitle':'parking.introTitle')} level={`${t('parking.'+level)}. ${t('parking.'+level+'Detail')}`} track={hasVideo?prize.track(level):null} onPlay={begin} onSettings={openSettings} onBack={onBack}>
      <span className="parking-start-lot" style={{'--columns':PARKING_LEVELS[level].columns}}>{Array.from({length:PARKING_LEVELS[level].columns*PARKING_LEVELS[level].rows},(_,i)=><i key={i}>{i>0&&<ParkingSprite color={i%PARKING_LEVELS[level].columns} />}</i>)}</span>
    </PuzzleStart>}
    {configure&&settingsOpen&&<div className="games-overlay"><section className="games-dialog parking-dialog" role="dialog" aria-modal="true" aria-labelledby="parking-start-title"><h2 id="parking-start-title">{t(playMode==='solo'?'parking.soloIntroTitle':'parking.introTitle')}</h2><p>{t('parking.intro')}</p><p>{t(playMode==='solo'?'parking.soloRule':'parking.turnRule')}</p><fieldset className="parking-levels parking-mode-picker"><legend>{t('parking.playMode')}</legend><div role="radiogroup" aria-label={t('parking.playMode')}>{['solo','together'].map(mode=><button type="button" key={mode} role="radio" aria-checked={playMode===mode} onClick={()=>setPlayMode(mode)}><strong>{t('parking.'+mode)}</strong><span>{t('parking.'+mode+'Detail')}</span></button>)}</div></fieldset>{playMode==='together'&&<label className="race-adult-name">{t('parking.partner')}<input maxLength={24} value={adultName} onChange={event=>setAdultName(event.target.value)} /></label>}<fieldset className="parking-levels"><legend>{t('parking.level')}</legend><div role="radiogroup" aria-label={t('parking.level')}>{Object.keys(PARKING_LEVELS).map(id=><button type="button" key={id} role="radio" aria-checked={level===id} onClick={()=>setLevel(id)}><strong>{t('parking.'+id)}</strong><span>{t('parking.'+id+'Detail')}</span></button>)}</div></fieldset><PrizeSettings prize={prize} level={level} hasVideo={hasVideo} /><div className="games-dialog-actions"><button className="games-secondary" onClick={onBack}>{t('parking.back')}</button><button className="games-primary" autoFocus onClick={begin}>{t('parking.start')}</button></div></section></div>}
    {paused&&<div className="games-overlay">
      <section className="games-dialog" role="dialog" aria-modal="true" aria-labelledby="parking-pause-title">
        <h2 id="parking-pause-title">{t('parking.pause')}</h2>
        <p>{t('parking.pauseText')}</p>
        <div className="games-dialog-actions">
          <button className="games-secondary" onClick={onBack}>{t('parking.end')}</button>
          <button className="parking-sound" aria-pressed={soundEnabled} onClick={toggleSound}>{t('parking.sound')}</button>
          <button className="games-primary" autoFocus onClick={()=>setPaused(false)}>{t('parking.continue')}</button>
        </div>
      </section>
    </div>}
    {finished&&!rewardOpen&&!configure&&<div className="games-overlay"><section className="games-dialog" role="dialog" aria-modal="true" aria-labelledby="parking-result-title"><h2 id="parking-result-title">{t('parking.result')}</h2><p>{celebrationText}</p><div className="games-dialog-actions"><button className="games-secondary" onClick={onBack}>{t('parking.back')}</button><button className="games-primary" autoFocus onClick={begin}>{t('parking.replay')}</button><button className="games-secondary" onClick={openSettings}>{t('parking.configure')}</button></div></section></div>}
    {rewardOpen&&<RewardVideoModal studentId={student.id} rewardVideos={reward.videos} settingsOverride={reward.settings} title={t('parking.result')} continueLabel={t('parking.return')} onDismiss={()=>setRewardClaimed(true)} />}
    {pinModal}
  </main>;
}
