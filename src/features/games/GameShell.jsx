import {useAppStore} from '@/core/store';
import {getDb,kv} from '@/core/db';
import {pushOp} from '@/core/syncApi';
import {useRewardSettings} from '@/features/rewards/useRewardSettings';
import {useUiTranslation} from '@/shared/i18n/useUiTranslation';
import {normalizeRewardVideoIds} from '@/shared/utils/rewardVideoPicker';
import {BackArrowIcon} from '@/shared/components/ArrowIcons';
import {normalizeRewardSettings} from '../../../shared/reward-policy.mjs';
import {RaceCar} from './RaceArt';
import {CharacterFace} from './WaterCharacters';
import PrizeScreen from './PrizeScreen';
import './games.css';
import './gameShell.css';

// Two screens around every game: the child's start (nothing to read) and the adult's settings behind the PIN.
export function GameStart({title,onBack,onSettings,onPlay,playLabel,onRestart,children}) {
  const {t}=useUiTranslation();
  return <main className="games-home game-start">
    <header className="games-header">
      <button className="games-icon" aria-label={t('games.back')} onClick={onBack}><BackArrowIcon /></button><h1>{title}</h1>
      <button className="games-icon game-gear" aria-label={t('games.settings')} onClick={onSettings}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3" /><circle cx="12" cy="12" r="6.6" />
          <path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M18.5 5.5l-1.8 1.8M7.3 16.7l-1.8 1.8" /></svg>
      </button>
    </header>
    <div className="game-start__body">
      {children}
      <div className="game-start__actions">
        {onRestart&&<button className="games-secondary" onClick={onRestart}>{t('games.restart')}</button>}
        <button className="games-primary game-start__play" autoFocus onClick={onPlay}>{playLabel??t('games.play')}</button>
      </div>
    </div>
  </main>;
}

export function GameSettings({title,onDone,children}) {
  const {t}=useUiTranslation();
  return <main className="games-home game-settings">
    <header className="games-header"><div><span className="games-eyebrow">{t('games.forAdult')}</span><h1>{title}</h1></div><button className="games-primary" onClick={onDone}>{t('games.done')}</button></header>
    <div className="game-settings__columns">{children}</div>
  </main>;
}

export function SecondPlayer({value,onChange}) {
  const {t}=useUiTranslation();
  return <label className="race-adult-name">{t('parking.partner')}
    <input maxLength={24} value={value??t('parking.defaultPartner')} onChange={event=>onChange(event.target.value)} />
  </label>;
}

// The same rule and the same sync operation as the student card.
async function saveDuration(studentId,duration) {
  const updatedAt=new Date().toISOString(),{students,setStudents}=useAppStore.getState();
  const settings=normalizeRewardSettings({...students.find(item=>item.id===studentId)?.rewardSettings,duration});
  const next=students.map(item=>item.id===studentId?{...item,rewardSettings:settings,rewardSettingsUpdatedAt:updatedAt}:item);
  setStudents(next);
  try{await kv.set(await getDb(),'students',next);}catch{ /* the store has it */ }
  pushOp('student.reward_settings.upsert',{studentId,settings,updatedAt});
}
function editVideos(studentId) {
  const store=useAppStore.getState();
  store.setEditingStudentId(studentId);store.setStudentEditReturnScreen('params');store.setScreen('student_edit');
}

export function VideoPrizeSection({student,label,on,onChange,note,children}) {
  const {t}=useUiTranslation();
  const {duration}=useRewardSettings(student.id),count=normalizeRewardVideoIds(student.rewardVideos??[]).length;
  return <section aria-labelledby="game-prize-title">
    <h2 id="game-prize-title">{t('gamesPrize.title')}</h2>
    <button type="button" className="prize-settings__toggle" role="switch" aria-checked={on} onClick={()=>onChange(!on)}>{label}</button>
    {on&&count===0&&<div className="game-settings__videos"><span>{t('gamesPrize.noVideo')}</span><button className="games-primary" onClick={()=>editVideos(student.id)}>{t('games.addVideos')}</button></div>}
    {on&&count>0&&<>
      {children}
      <div className="game-choice" role="radiogroup" aria-label={t('games.duration')}>
        {[['60','games.minute'],['120','games.twoMinutes'],['180','games.threeMinutes']].map(([id,key])=>
          <button key={id} type="button" role="radio" aria-checked={duration===id} onClick={()=>saveDuration(student.id,id)}>{t(key)}</button>)}
      </div>
      <div className="game-settings__videos"><span>{t('games.videoCount',{number:count})}</span><button className="games-secondary" onClick={()=>editVideos(student.id)}>{t('games.editVideos')}</button></div>
      <p className="game-settings__note">{t('games.sharedVideos')}</p>
      {note&&<p className="game-settings__note">{note}</p>}
    </>}
  </section>;
}

export function LosingMemo() {
  const {t}=useUiTranslation();
  return <section><h2>{t('games.losingTitle')}</h2><p>{t('games.losingSay')}</p><blockquote>{t('games.losingWords')}</blockquote><p>{t('games.losingRule')}</p></section>;
}

const TOKENS={
  dice_race:()=><><path d="M4 92h152" stroke="#bcbdbb" strokeWidth="10" strokeLinecap="round" /><svg x="26" y="20" width="117" height="69" viewBox="0 0 150 88"><RaceCar /></svg>
    <path d="M146 88V22" stroke="#25334a" strokeWidth="4" /><path d="M146 22h-34v24h34z" fill="#fff" stroke="#25334a" strokeWidth="2" /><path d="M112 22h11v8h-11zM134 22h12v8h-12zM123 30h11v8h-11zM112 38h11v8h-11zM134 38h12v8h-12z" fill="#25334a" /></>,
  skyscrapers:()=><><path d="M22 34q0-15 18-14 10-18 28-7 19-13 32 4 24-7 34 17z" fill="#cbe7f3" />
    {[26,41,56,71,86].map(y=><g key={y}><rect x="56" y={y} width="48" height="15" fill="currentColor" stroke="#ffe1b1" strokeWidth="2" /><path d={`M65 ${y+4}h10v7h-10zM85 ${y+4}h10v7h-10z`} fill="#fff1b7" /></g>)}
    <path d="M80 26V8" stroke="#6f786c" strokeWidth="2.5" /><path d="M81 8h20l-5 6 5 6h-20z" fill="currentColor" /><path d="M20 101h120" stroke="#91b76e" strokeWidth="5" strokeLinecap="round" /></>,
  water_fill:()=><><path d="M52 24v68q28 10 56 0V24" fill="#eefafd" stroke="#8baab2" strokeWidth="3" /><path d="M54 24v66q26 9 52 0V24z" fill="#6fcbe9" />
    <path d="M50 24q30-12 62 0 8 6 8 22v38" fill="none" stroke="#6fcbe9" strokeWidth="8" strokeLinecap="round" /><ellipse cx="120" cy="96" rx="20" ry="5" fill="#6fcbe9" />
    <path d="M54 93q26 9 52 0" stroke="currentColor" strokeWidth="7" fill="none" strokeLinecap="round" /></>,
  tug_of_war:player=><><path d="M10 62h140" stroke="#c49a5f" strokeWidth="9" strokeLinecap="round" /><path d="M12 62h138" stroke="#9f7843" strokeWidth="9" strokeDasharray="3 9" />
    <path d="M80 20v78" stroke="#25334a" strokeWidth="3" strokeDasharray="6 6" /><path d={player?'M112 52h14v36l-7-7-7 7z':'M34 52h14v36l-7-7-7 7z'} fill="#df4b45" />
    <path d={player?'M92 32h34m-9-9 9 9-9 9':'M68 32H34m9-9-9 9 9 9'} stroke="currentColor" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" /></>,
};
function Token({game,player}) {
  return <svg className={`game-token race-player--${player?'adult':'child'}`} viewBox="0 0 160 108" aria-hidden="true">{TOKENS[game](player)}</svg>;
}

// The rule of the prize as two pictures: who wins and what happens to the screen.
export function PrizeRule({game,names,characters,prize}) {
  const {t}=useUiTranslation();
  if(!prize)return <div className="game-tokens"><Token game={game} player={0} /><Token game={game} player={1} /></div>;
  return <div className="game-rules">{names.map((name,player)=><div key={player} className={`game-rule race-player--${player?'adult':'child'}`} role="img" aria-label={t(player?'games.ruleLose':'games.ruleWin',{name})}>
    <span className="game-rule__who">{characters?<CharacterFace type={characters[player]} color={player?'#55a9a5':'#e88373'} />:<span className="race-avatar">{name.slice(0,1)}</span>}<b>{name}</b></span>
    <Token game={game} player={player} />
    <svg className="game-rule__arrow" viewBox="0 0 40 24" aria-hidden="true"><path d="M3 12h32m-9-9 9 9-9 9" /></svg>
    <PrizeScreen state={player?'off':'lit'} />
  </div>)}</div>;
}
