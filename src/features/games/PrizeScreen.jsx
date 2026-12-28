import './puzzlePrize.css';

// The one sign of the prize in all games: 'wait' — grey, 'lit' — earned, 'off' — an empty outline.
export default function PrizeScreen({state,className=''}) {
  return <svg className={`prize-screen ${className}`} data-state={state} viewBox="0 0 48 40" aria-hidden="true">
    <path className="prize-screen__stand" d="M15 38h18M24 33v5" /><rect className="prize-screen__case" x="2" y="2" width="44" height="31" rx="6" />
    <path className="prize-screen__play" d="M19.5 10.5v14l12-7z" />
  </svg>;
}
