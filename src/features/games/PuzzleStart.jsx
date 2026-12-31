import {useUiTranslation} from '@/shared/i18n/useUiTranslation';
import {PrizeTrack} from './PuzzlePrize';

// What the child sees before a puzzle: the board, the way to the video and one big button.
// The level and the prize are the adult's choice, behind the PIN — docs/games-rewards.md.
export default function PuzzleStart({title,level,track,words,children,onPlay,onSettings,onBack}) {
  const {t}=useUiTranslation();
  return <div className="games-overlay"><section className="games-dialog puzzle-start" role="dialog" aria-modal="true" aria-labelledby="puzzle-start-title">
    <h2 id="puzzle-start-title">{title}</h2>
    <div className="puzzle-start__picture" role="img" aria-label={level}>{children}</div>
    {track&&<PrizeTrack track={track} words={words} />}
    <button className="games-primary puzzle-start__play" autoFocus onClick={onPlay}>{t('gamesPrize.play')}</button>
    <div className="games-dialog-actions">
      <button className="games-secondary" onClick={onBack}>{t('gamesPrize.back')}</button>
      <button className="games-secondary" onClick={onSettings}>{t('gamesPrize.settings')}</button>
    </div>
  </section></div>;
}
