import {useUiTranslation} from '@/shared/i18n/useUiTranslation';
import {MAX_BOARDS} from './puzzlePrize';
import './puzzlePrize.css';

// words — where the puzzle keeps its own "goal", "fewer", "more", "progress" and "countHinted" (boards or patterns).
// skipped — the current board will not fill a cell (a move was shown and the adult does not count such boards).
export function PrizeTrack({track,skipped=false,words='gamesPrize'}) {
  const {t}=useUiTranslation();
  const {done,total,full}=track;
  return <div className="prize-track" role="img" aria-label={t(`${words}.progress`,{done,total})}>
    <span className="prize-track__cells" style={{'--in-row':Math.min(5,total)}}>
      {Array.from({length:total},(_,i)=><i key={i} data-state={i<done?'done':i===done&&!skipped?'now':'later'} />)}
    </span>
    <svg className="prize-track__screen" data-full={full} viewBox="0 0 48 40" aria-hidden="true">
      <rect className="prize-track__case" x="2" y="2" width="44" height="31" rx="6" /><path className="prize-track__stand" d="M15 38h18" />
      <path className="prize-track__play" d="M19.5 10.5v14l12-7z" />
    </svg>
  </div>;
}

export function PrizeSettings({prize,level,hasVideo,words='gamesPrize'}) {
  const {t}=useUiTranslation();
  if(!hasVideo)return <p className="prize-settings__none">{t('gamesPrize.noVideo')}</p>;
  const track=prize.track(level),{goal,done,total}=track;
  return <section className="prize-settings" aria-label={t('gamesPrize.title')}>
    <div className="prize-settings__row">
      <strong id="prize-goal-label">{t(`${words}.goal`)}</strong>
      <span className="prize-settings__stepper" role="group" aria-labelledby="prize-goal-label">
        <button type="button" aria-label={t(`${words}.fewer`)} disabled={goal<=1} onClick={()=>prize.setGoal(level,goal-1)}>−</button>
        <output aria-live="polite">{goal}</output>
        <button type="button" aria-label={t(`${words}.more`)} disabled={goal>=MAX_BOARDS} onClick={()=>prize.setGoal(level,goal+1)}>+</button>
      </span>
    </div>
    <div className="prize-settings__row prize-settings__row--track">
      <PrizeTrack track={track} words={words} />
      {done>0&&<span>{t(goal===total?'gamesPrize.started':'gamesPrize.startedOther',{done,total,goal})}</span>}
    </div>
    <button type="button" className="prize-settings__toggle" role="switch" aria-checked={prize.countHinted} onClick={()=>prize.setCountHinted(!prize.countHinted)}>{t(`${words}.countHinted`)}</button>
  </section>;
}
