import { useCallback, useEffect, useLayoutEffect, useReducer, useState } from "react";
import { createRoot } from "react-dom/client";
import { FINISH, comparisonAnswer, createRace, createTugOfWar, raceReducer } from "@/features/games/raceEngine";
import { DiceFace, RaceCar } from "@/features/games/RaceArt";
import TowerScene from "@/features/games/TowerScene";
import WaterScene from "@/features/games/WaterScene";
import WaterCharacters, { CharacterFace } from "@/features/games/WaterCharacters";
import TugScene from "@/features/games/TugScene";
import TugControls from "@/features/games/TugControls";
import { ParkingSprite } from "@/features/games/ParkingArt";
import { FifteenMini } from "@/features/games/FifteenArt";
import { FIFTEEN_STEPS, fifteenStart } from "@/features/games/fifteenEngine";
import { PrizeSettings, PrizeTrack } from "@/features/games/PuzzlePrize";
import { addPrizeCell, prizeTrack, setPrizeGoal } from "@/features/games/puzzlePrize";
import { MAX_FLOORS } from "@/features/games/towerGeometry";
import { WATER_CAPACITY, WATER_WIN } from "@/features/games/waterGeometry";
import { TUG_TRIUMPH_MS } from "@/features/games/tugArt";
import { BackArrowIcon } from "@/shared/components/ArrowIcons";
import PinGateModal from "@/shared/components/PinGateModal";
import "@/features/games/games.css";
import "@/features/games/landscape.css";
import "@/features/games/fifteen.css";
import "@/features/games/puzzlePrize.css";
import "./mock.css";

const CHILD = "Мирон", PIN_1234 = "03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4";
const GAMES = {
  race: { title: "Гонки", again: 900 }, tower: { title: "Дом до облаков", again: 1200 },
  water: { title: "Наливаем до краёв", again: 1800 }, tug: { title: "Перетягивание каната", again: TUG_TRIUMPH_MS + 300 },
  parking: { title: "Парковка", puzzle: true }, fifteen: { title: "Пятнашки", puzzle: true },
};
const PARKING = [["first", "2 × 2"], ["practice", "2 × 3"], ["big", "3 × 3"], ["expert", "4 × 4"]];
// Где стоит экран: координаты сцены (x, низ), ширина; у гонки — справа от финиша дорожки ребёнка.
const SPOT = {
  tower: { view: [0, 0, 1200, 540], x: 512, y: 142, w: 78, stretch: true },
  water: { view: [120, 130, 960, 410], x: 462, y: 384, w: 84 },
  tug: { view: [0, 0, 960, 540], x: 74, y: 452, w: 92 },
};

function Screen({ state }) {
  return <svg className="gp-screen" data-state={state} viewBox="0 0 48 40" aria-hidden="true">
    <path className="gp-stand" d="M15 38h18M24 33v5" /><rect className="gp-case" x="2" y="2" width="44" height="31" rx="6" /><path className="gp-play" d="M19.5 10.5v14l12-7z" />
  </svg>;
}

function useSpot(kind, box) {
  const [spot, setSpot] = useState(null);
  useLayoutEffect(() => {
    const el = box;
    const update = () => {
      const all = el.getBoundingClientRect();
      if (kind === "race") {
        const lane = el.querySelector(".race-track").getBoundingClientRect(), w = Math.max(38, Math.min(84, all.right - lane.right - 26));
        return setSpot({ x: lane.right - all.left + 24 + w / 2, bottom: lane.bottom - all.top + 2, w, box: all });
      }
      const { view: [vx, vy, vw, vh], x, y, w, stretch } = SPOT[kind];
      const picture = el.querySelector(kind === "tug" ? ".tug-picture" : "svg");
      if (!picture) return undefined; // картинка каната ещё грузится
      const pic = picture.getBoundingClientRect();
      let sx = pic.width / vw, sy = pic.height / vh;
      if (!(stretch && innerWidth > innerHeight)) sx = sy = Math.min(sx, sy);
      const left = pic.left - all.left + (pic.width - vw * sx) / 2, top = pic.top - all.top + (pic.height - vh * sy) / 2;
      return setSpot({ x: left + (x - vx) * sx, bottom: top + (y - vy) * sy, w: w * Math.min(sx, sy), box: all });
    };
    const observer = new ResizeObserver(update);
    observer.observe(el);
    const pic = el.querySelector(".tug-stage"); const late = pic && new MutationObserver(update); late?.observe(pic, { childList: true });
    update();
    return () => { observer.disconnect(); late?.disconnect(); };
  }, [kind, box]);
  return spot;
}

function PrizeInScene({ kind, box, state, onWatch }) {
  const spot = useSpot(kind, box);
  if (!spot) return null;
  const lit = state === "lit", big = Math.min(spot.box.height * .52, spot.box.width * .5, 300);
  const style = lit ? { left: spot.box.width / 2, top: (spot.box.height + big * .83) / 2, width: big } : { left: spot.x, top: spot.bottom, width: spot.w };
  return <button className="gp-prize" data-state={state} style={style} disabled={!lit} aria-label={lit ? "Смотреть видео" : "Экран с видео — за победу"} onClick={onWatch}><span className="gp-rays" aria-hidden="true" /><Screen state={state} /></button>;
}

function Lane({ name, player, position }) {
  return <div className={`race-lane race-player--${player}`}>
    <div className="race-player-label"><span className="race-avatar" aria-hidden="true">{name.slice(0, 1)}</span><strong>{name}</strong></div>
    <div className="race-track-wrap"><div className="race-track"><div className="race-car" style={{ left: `${position / FINISH * 100}%` }}><RaceCar /><span>{position}</span></div><span className="race-finish" aria-hidden="true"><b>ФИНИШ</b></span></div>
      <div className="race-ticks" aria-hidden="true">{Array.from({ length: FINISH + 1 }, (_, n) => <span key={n} className={[0, 5, 10, 15, FINISH].includes(n) ? "race-tick--major" : ""}><i />{[0, 5, 10, 15, FINISH].includes(n) && <b>{n}</b>}</span>)}</div></div>
  </div>;
}

function dealt(kind, outcome) {
  const tug = kind === "tug", goal = { race: FINISH, tower: MAX_FLOORS, water: WATER_WIN }[kind];
  const base = tug ? createTugOfWar(false) : createRace(goal, kind === "water" ? WATER_CAPACITY : goal, kind === "water", kind === "water");
  if (outcome === "play") return { ...base, round: 4, phase: "input", ...(tug ? { ropePosition: -3 } : { positions: [goal - 5, goal - 6] }) };
  const childWins = outcome === "win";
  if (tug) return { ...base, round: 5, ropePosition: childWins ? -4 : 4, dice: childWins ? [5, 3] : [2, 4], answer: childWins ? "child" : "adult", phase: "moving" };
  const tie = outcome === "tie", ahead = [goal - 2, 2], behind = [goal - 4, 1], pair = tie ? [ahead, ahead] : childWins ? [ahead, behind] : [behind, ahead];
  return { ...base, round: 5, positions: pair.map(p => p[0]), dice: pair.map(p => p[1]), answer: tie ? "equal" : childWins ? "child" : "adult", phase: "moving" };
}

function Play({ kind, outcome, adult, characters, prize, onAgain, onBack }) {
  const [race, dispatch] = useReducer(raceReducer, null, () => dealt(kind, outcome));
  const [settled, setSettled] = useState(false), [watching, setWatching] = useState(false), [watched, setWatched] = useState(false);
  const [box, setBox] = useState(null), names = [CHILD, adult], { phase } = race;
  const step = useCallback(() => dispatch({ type: "tick" }), []);
  useEffect(() => {
    const [action, wait] = phase === "moving" && kind === "race" ? ["tick", 320] : phase === "arriving" ? ["arrived", 320] : phase === "pairing" ? ["paired", 650] : phase === "rolling" ? ["ready", 30] : phase === "settling" ? ["settled", 30] : [];
    if (!action) return undefined;
    const timer = setTimeout(() => dispatch({ type: action }), wait);
    return () => clearTimeout(timer);
  }, [kind, phase, race.step]);
  useEffect(() => {
    if (phase !== "finished") return undefined;
    const timer = setTimeout(() => setSettled(true), GAMES[kind].again);
    return () => clearTimeout(timer);
  }, [kind, phase]);
  const won = race.result === "child" || race.result === "tie";
  const screen = watched || (settled && !won) ? "off" : settled ? "lit" : "wait";
  const title = race.result === "tie" ? "Ничья. Победили оба!" : race.result === "child" ? `${CHILD} победил!` : `Победил ${adult}`;
  const canCompare = phase === "input" && comparisonAnswer(race.dice) !== null;
  const moving = phase === "moving" || phase === "arriving";
  const question = { water: "Кто нальёт больше воды?", tower: "Кто построит больше этажей?", race: "Кто едет дальше?" }[kind];
  const cls = { tower: " dice-race--tower dice-race--compact", water: " dice-race--water dice-race--compact", tug: " dice-race--tug", race: "" }[kind];
  return <main className={`dice-race gp-play${cls}`} data-phase={phase} data-result={race.result ?? undefined}>
    <header className="games-header race-header"><button className="games-icon" aria-label="К старту" onClick={onBack}><BackArrowIcon /></button><h1>{GAMES[kind].title}</h1><span className="race-round">Раунд {race.round}</span></header>
    <div className="gp-scene" ref={setBox} data-prize={prize}>
      {kind === "tug" ? <TugScene race={race} names={names} characters={characters} onStep={step} /> : kind === "water" ? <WaterScene race={race} names={names} characters={characters} onPortion={step} />
        : kind === "tower" ? <TowerScene race={race} names={names} onPlaced={step} /> : <div className="race-course"><Lane name={CHILD} player="child" position={race.positions[0]} /><Lane name={adult} player="adult" position={race.positions[1]} /></div>}
      {prize && box && <PrizeInScene kind={kind} box={box} state={screen} onWatch={() => setWatching(true)} />}
    </div>
    <div className="race-controls">{names.map((name, i) => <section key={i} className={`race-card race-player--${i ? "adult" : "child"}`}><h2>{name}</h2>
      <div className="race-numbers">{[1, 2, 3, 4, 5, 6].map(n => <button key={n} disabled={phase !== "input"} aria-label={`${name}: выпало ${n}`} aria-pressed={race.dice[i] === n} onClick={() => dispatch({ type: "dice", player: i, value: n })}>{n}</button>)}</div>
      <div className="race-dice-value"><span>{race.dice[i] ?? "—"}</span><DiceFace value={race.dice[i]} /></div></section>)}</div>
    <footer className="race-footer">{phase === "finished" ? settled && <div className="gp-result"><strong role="status">{title}</strong>
        {(!won || !prize || watched) && <div className="gp-actions"><button className="games-secondary" onClick={onBack}>К играм</button><button className="games-primary" onClick={onAgain}>Сыграем ещё</button></div>}</div>
      : kind === "tug" ? <TugControls race={race} names={names} onAnswer={dispatch} onNext={() => dispatch({ type: "nextThrow" })} />
        : phase === "between" ? <button className="games-primary race-next-throw" onClick={() => dispatch({ type: "nextThrow" })}>Бросить кубики</button>
          : <><div className="race-prompt"><strong role="status">{moving ? { water: "Наливаем!", tower: "Строим!", race: "Поехали!" }[kind] : race.mistake ? "Посмотри на кубики ещё раз" : question}</strong></div>
            <div className="race-options">{[["child", CHILD], ["adult", adult], ["equal", "Одинаково"]].map(([answer, label]) => <button key={answer} className={`race-option${race.answer === answer ? race.mistake ? " race-option--wrong" : " race-option--correct" : ""}`} disabled={!canCompare} onClick={() => dispatch({ type: "compare", answer })}>{label}</button>)}</div></>}</footer>
    {watching && <div className="gp-video"><Screen state="lit" /><p>Здесь идёт любимое видео</p><button className="games-secondary" onClick={() => { setWatching(false); setWatched(true); }}>Видео закончилось</button></div>}
  </main>;
}

function Gear({ onClick }) {
  return <button className="games-icon gp-gear" aria-label="Настройки для взрослого" onClick={onClick}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3.2" /><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M18.5 5.5l-1.8 1.8M7.3 16.7l-1.8 1.8" /><circle cx="12" cy="12" r="6.6" /></svg></button>;
}

function Token({ kind, player }) {
  const color = player ? "var(--race-teal)" : "var(--race-coral)";
  const art = {
    race: <><path d="M4 92h152" stroke="#bcbdbb" strokeWidth="10" strokeLinecap="round" /><g transform="translate(26 20) scale(.78)"><RaceCar /></g><path d="M146 88V22" stroke="#25334a" strokeWidth="4" /><path d="M146 22h-34v24h34z" fill="#fff" stroke="#25334a" strokeWidth="2" /><path d="M112 22h11v8h-11zM134 22h12v8h-12zM123 30h11v8h-11zM112 38h11v8h-11zM134 38h12v8h-12z" fill="#25334a" /></>,
    tower: <><path d="M22 34q0-15 18-14 10-18 28-7 19-13 32 4 24-7 34 17z" fill="#cbe7f3" />{[0, 1, 2, 3, 4].map(n => <g key={n}><rect x="56" y={26 + n * 15} width="48" height="15" fill="currentColor" stroke="#ffe1b1" strokeWidth="2" /><path d={`M65 ${30 + n * 15}h10v7h-10zM85 ${30 + n * 15}h10v7h-10z`} fill="#fff1b7" /></g>)}<path d="M80 26V8" stroke="#6f786c" strokeWidth="2.5" /><path d="M81 8h20l-5 6 5 6h-20z" fill="currentColor" /><path d="M20 101h120" stroke="#91b76e" strokeWidth="5" strokeLinecap="round" /></>,
    water: <><path d="M52 24v68q28 10 56 0V24" fill="#eefafd" stroke="#8baab2" strokeWidth="3" /><path d="M54 24v66q26 9 52 0V24z" fill="#6fcbe9" /><path d="M50 24q30-12 62 0 8 6 8 22v38" fill="none" stroke="#6fcbe9" strokeWidth="8" strokeLinecap="round" /><ellipse cx="120" cy="96" rx="20" ry="5" fill="#6fcbe9" /><path d="M54 93q26 9 52 0" stroke="currentColor" strokeWidth="7" fill="none" strokeLinecap="round" /></>,
    tug: <><path d="M10 62h140" stroke="#c49a5f" strokeWidth="9" strokeLinecap="round" /><path d="M12 62h138" stroke="#9f7843" strokeWidth="9" strokeDasharray="3 9" /><path d="M80 20v78" stroke="#25334a" strokeWidth="3" strokeDasharray="6 6" /><path d={player ? "M112 52h14v36l-7-7-7 7z" : "M34 52h14v36l-7-7-7 7z"} fill="#df4b45" /><path d={player ? "M92 32h34m-9-9 9 9-9 9" : "M68 32H34m9-9-9 9 9 9"} stroke="currentColor" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" /></>,
  }[kind];
  return <svg className="gp-token" style={{ color }} viewBox="0 0 160 108" aria-hidden="true">{art}</svg>;
}

function RuleCard({ kind, player, name, type }) {
  const faces = kind === "water" || kind === "tug";
  return <div className={`gp-rule race-player--${player ? "adult" : "child"}`} role="img" aria-label={player ? `Победил ${name} — видео нет` : `Победил ${name} — видео`}>
    <span className="gp-who">{faces ? <CharacterFace type={type} color={player ? "#55a9a5" : "#e88373"} /> : <span className="race-avatar">{name.slice(0, 1)}</span>}<b>{name}</b></span>
    <Token kind={kind} player={player} />
    <svg className="gp-arrow" viewBox="0 0 40 24" aria-hidden="true"><path d="M3 12h32m-9-9 9 9-9 9" /></svg>
    <Screen state={player ? "off" : "lit"} />
  </div>;
}

function Start({ kind, adult, characters, prize, puzzle, onPlay, onGear }) {
  const game = GAMES[kind], level = puzzle.level[kind];
  return <main className="games-home gp-start">
    <header className="games-header"><button className="games-icon" aria-label="К списку игр"><BackArrowIcon /></button><h1>{game.title}</h1><Gear onClick={onGear} /></header>
    <div className="gp-start-body">
      {game.puzzle ? <div className="gp-puzzle"><span className="gp-puzzle-art">{kind === "parking" ? <ParkingMini level={level} /> : <FifteenMini board={fifteenStart(level, 2)} columns={FIFTEEN_STEPS[level].columns} />}</span>{prize && <PrizeTrack track={puzzle.api(kind).track(level)} />}</div>
        : prize ? <div className="gp-rules"><RuleCard kind={kind} player={0} name={CHILD} type={characters[0]} /><RuleCard kind={kind} player={1} name={adult} type={characters[1]} /></div>
          : <div className="gp-plain"><Token kind={kind} player={0} /><Token kind={kind} player={1} /></div>}
      <button className="games-primary gp-go" onClick={onPlay}>Играть</button>
    </div>
  </main>;
}

const FIELD = { first: [2, "01_0"], practice: [2, "10_110"], big: [3, "12001_201"], expert: [4, "13022_3103123012"] };
function ParkingMini({ level }) {
  const [columns, cars] = FIELD[level];
  return <span className="gp-field" style={{ "--columns": columns }} aria-hidden="true">{[...cars].map((color, i) => <i key={i} data-column={i % columns}>{color !== "_" && <ParkingSprite color={Number(color)} />}</i>)}</span>;
}

function Toggle({ on, onChange, children }) {
  return <button type="button" className="prize-settings__toggle gp-toggle" role="switch" aria-checked={on} onClick={() => onChange(!on)}>{children}</button>;
}

function Settings({ kind, state, set, puzzle, onDone }) {
  const game = GAMES[kind], level = puzzle.level[kind], { adult, characters, prizeOn, videos, duration, countMoves } = state;
  return <main className="games-home gp-settings">
    <header className="games-header"><div><span className="games-eyebrow">ДЛЯ ВЗРОСЛОГО</span><h1>{game.title}</h1></div><button className="games-primary" onClick={onDone}>Готово</button></header>
    <div className="gp-columns">
      {game.puzzle ? <section><h2>Ступень</h2><div className={`gp-levels gp-levels--${kind}`} role="radiogroup" aria-label="Ступень">{(kind === "parking" ? PARKING : Object.keys(FIFTEEN_STEPS).map(n => [Number(n), n])).map(([id, label]) => <button key={id} role="radio" aria-checked={id === level} onClick={() => puzzle.setLevel(kind, id)}>{kind === "fifteen" && <FifteenMini board={fifteenStart(id, 2)} columns={FIFTEEN_STEPS[id].columns} />}{label}</button>)}</div></section>
        : <section><h2>Игроки</h2><label className="race-adult-name">Второй игрок<input maxLength={24} value={adult} onChange={e => set({ adult: e.target.value })} /></label>
          {(kind === "water" || kind === "tug") && <div className="dice-race gp-unbox"><WaterCharacters values={characters} onChange={value => set({ characters: value })} /></div>}
          {kind === "tug" && <div className="gp-choice" role="radiogroup" aria-label="Как играем">{[[false, "Сравниваем"], [true, "Считаем ходы"]].map(([value, label]) => <button key={label} role="radio" aria-checked={countMoves === value} onClick={() => set({ countMoves: value })}>{label}</button>)}</div>}</section>}
      <section><h2>Видеоприз</h2>
        <Toggle on={prizeOn} onChange={value => set({ prizeOn: value })}>{game.puzzle ? "Видео за собранные поля" : "Видео за победу"}</Toggle>
        {prizeOn && (videos ? <>
          {game.puzzle && <PrizeSettings prize={puzzle.api(kind)} level={level} hasVideo />}
          <div className="gp-choice" role="radiogroup" aria-label="Длительность">{["1 минута", "2 минуты", "3 минуты"].map(label => <button key={label} role="radio" aria-checked={duration === label} onClick={() => set({ duration: label })}>{label}</button>)}</div>
          <div className="gp-videos"><span>В списке 4 видео</span><button className="games-secondary">Изменить</button></div>
          <p className="gp-note">Длительность и список видео общие для всех тем.</p></>
          : <div className="gp-videos"><span>Видео не добавлены, поэтому приза в игре нет.</span><button className="games-primary" onClick={() => set({ videos: true })}>Добавить</button></div>)}
        {!game.puzzle && prizeOn && videos && <p className="gp-note">Проигрыш — без видео.{kind === "tug" ? "" : " Ничья — победили оба, видео есть."}</p>}
      </section>
      {!game.puzzle && <section className="gp-memo"><h2>Как проигрывать</h2><p>Проигрывая, скажите то, что потом скажет ребёнок:</p><blockquote>Я проиграл. Жалко. Сыграем ещё?</blockquote><p>Не поддавайтесь и не включайте видео «за старание»: иначе выигрывать незачем.</p></section>}
    </div>
  </main>;
}

function usePuzzle() {
  const [level, setLevel] = useState({ parking: "first", fifteen: 2 });
  const [prize, setPrize] = useState(() => { let p = { countHinted: true, tracks: {} }; for (let i = 0; i < 3; i++) p = addPrizeCell(addPrizeCell(p, "parking", "first"), "fifteen", 2); return p; });
  return { level, setLevel: (kind, id) => setLevel(all => ({ ...all, [kind]: id })), api: kind => ({ countHinted: prize.countHinted, track: id => prizeTrack(prize, kind, id), setGoal: (id, n) => setPrize(p => setPrizeGoal(p, kind, id, n)), setCountHinted: v => setPrize(p => ({ ...p, countHinted: v })) }) };
}

const SCREENS = [["start", "Старт"], ["play", "Игра"], ["win", "Победа"], ["lose", "Проигрыш"], ["tie", "Ничья"], ["settings", "Настройки"]];
function App() {
  const hash = location.hash.slice(1).split("-");
  const [kind, setKind] = useState(GAMES[hash[0]] ? hash[0] : "race"), [screen, setScreen] = useState(hash[1] ?? "start"), [run, setRun] = useState(0);
  const [panel, setPanel] = useState(!hash[1]), [pin, setPin] = useState(false);
  const [state, setState] = useState({ adult: "Папа", characters: ["boy", "man"], prizeOn: true, videos: hash[2] !== "novideo", duration: "2 минуты", countMoves: false });
  const puzzle = usePuzzle(), adult = state.adult.trim() || "Взрослый", prize = state.prizeOn && state.videos, isPuzzle = GAMES[kind].puzzle;
  const go = (next, nextKind = kind) => { setKind(nextKind); setScreen(next); setRun(n => n + 1); };
  const has = id => id === "start" || id === "settings" || (!isPuzzle && !(id === "tie" && kind === "tug"));
  return <>
    {screen === "start" ? <Start kind={kind} adult={adult} characters={state.characters} prize={prize} puzzle={puzzle} onPlay={() => isPuzzle ? setPanel(true) : go("play")} onGear={() => setPin(true)} />
      : screen === "settings" ? <Settings kind={kind} state={state} set={patch => setState(s => ({ ...s, ...patch }))} puzzle={puzzle} onDone={() => go("start")} />
        : <Play key={run} kind={kind} outcome={screen} adult={adult} characters={state.characters} prize={prize} onAgain={() => go("play")} onBack={() => go("start")} />}
    {pin && <PinGateModal pinHash={PIN_1234} onSuccess={() => { setPin(false); go("settings"); }} onCancel={() => setPin(false)} />}
    <button className="mk-open" aria-expanded={panel} onClick={() => setPanel(!panel)}>Макет</button>
    {panel && <aside className="mk-panel" aria-label="Управление макетом"><header><b>Что показать</b><button aria-label="Закрыть" onClick={() => setPanel(false)}>✕</button></header>
      <div>{Object.entries(GAMES).map(([id, { title }]) => <button key={id} aria-pressed={id === kind} onClick={() => go(GAMES[id].puzzle || (id === "tug" && screen === "tie") ? "start" : screen, id)}>{title}</button>)}</div>
      <div>{SCREENS.filter(([id]) => has(id)).map(([id, label]) => <button key={id} aria-pressed={id === screen} onClick={() => { go(id); setPanel(false); }}>{label}</button>)}</div>
      <div><button aria-pressed={state.videos} onClick={() => setState(s => ({ ...s, videos: !s.videos }))}>{state.videos ? "Видео добавлены" : "Видео не добавлены"}</button></div>
      <p>PIN в макете — 1234. «Игра» начинается почти у финиша: числа выбирайте сами. {isPuzzle && "Сама головоломка здесь не запускается: в приложении она уже работает с дорожкой."}</p></aside>}
  </>;
}
createRoot(document.getElementById("root")).render(<App />);
