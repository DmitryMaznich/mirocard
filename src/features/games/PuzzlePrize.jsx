import {useUiTranslation} from '@/shared/i18n/useUiTranslation';
import {MAX_BOARDS} from './puzzlePrize';
import PrizeScreen from './PrizeScreen';
import './puzzlePrize.css';

// skipped — the current board will not fill a cell (a move was shown and the adult does not count such boards).
export function PrizeTrack({track,skipped=false}) {
  const {t}=useUiTranslation();
  const {done,total,full}=track;
  return <div className="prize-track" role="img" aria-label={t('gamesPrize.progress',{done,total})}>
    <span className="prize-track__cells" style={{'--in-row':Math.min(5,total)}}>
      {Array.from({length:total},(_,i)=><i key={i} data-state={i<done?'done':i===done&&!skipped?'now':'later'} />)}
    </span>
    <PrizeScreen state={full?'lit':'wait'} className="prize-track__screen" />
  </div>;
}

export function PrizeSettings({prize,level}) {
  const {t}=useUiTranslation();
  const track=prize.track(level),{goal,done,total}=track;
  return <section className="prize-settings" aria-label={t('gamesPrize.title')}>
    <div className="prize-settings__row">
      <strong id="prize-goal-label">{t('gamesPrize.goal')}</strong>
      <span className="prize-settings__stepper" role="group" aria-labelledby="prize-goal-label">
        <button type="button" aria-label={t('gamesPrize.fewer')} disabled={goal<=1} onClick={()=>prize.setGoal(level,goal-1)}>−</button>
        <output aria-live="polite">{goal}</output>
        <button type="button" aria-label={t('gamesPrize.more')} disabled={goal>=MAX_BOARDS} onClick={()=>prize.setGoal(level,goal+1)}>+</button>
      </span>
    </div>
    <div className="prize-settings__row prize-settings__row--track">
      <PrizeTrack track={track} />
      {done>0&&<span>{t(goal===total?'gamesPrize.started':'gamesPrize.startedOther',{done,total,goal})}</span>}
    </div>
    <button type="button" className="prize-settings__toggle" role="switch" aria-checked={prize.countHinted} onClick={()=>prize.setCountHinted(!prize.countHinted)}>{t('gamesPrize.countHinted')}</button>
  </section>;
}
