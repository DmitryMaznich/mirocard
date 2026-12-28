import FifteenGame from "./FifteenGame";
import ParkingGame from "./ParkingGame";
import { useAdultPin } from "@/topics/renderers/math_tests/adultPin";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation";
import { useCallback, useEffect, useReducer, useState } from "react";
import { useAppStore } from "@/core/store";
import { useRewardSettings } from "@/features/rewards/useRewardSettings";
import { saveTopicVisit } from "@/features/topics/topicUiPreviewModel";
import { useAudio } from "@/shared/hooks/useAudio";
import { normalizeRewardVideoIds } from "@/shared/utils/rewardVideoPicker";
import RewardVideoModal from "@/shared/components/RewardVideoModal";
import { BackArrowIcon } from "@/shared/components/ArrowIcons";
import { setBackInterceptor } from "@/shared/navigation/backInterceptor";
import { FINISH, comparisonAnswer, createRace, createTugOfWar, raceReducer } from "./raceEngine";
import { DiceFace, RaceCar } from "./RaceArt";
import RollingDice from "./RollingDice";
import TowerScene from "./TowerScene";
import { MAX_FLOORS } from "./towerGeometry";
import WaterScene from "./WaterScene";
import WaterCharacters from "./WaterCharacters";
import TugScene from "./TugScene";
import TugControls from "./TugControls";
import { TUG_TRIUMPH_MS } from "./tugArt";
import { WATER_CAPACITY,WATER_WIN } from "./waterGeometry";
import "./games.css";
import "./landscape.css";
import { GameSettings, GameStart, LosingMemo, PrizeRule, SecondPlayer, VideoPrizeSection } from "./GameShell";
import ScenePrize from "./ScenePrize";
import { prizeOn, switchPrize, useGameSettings } from "./gameSettings";
import "./gameShell.css";

function RaceLane({ name, player, position }) {
  return <div className={`race-lane race-player--${player}`}>
    <div className="race-player-label"><span className="race-avatar" aria-hidden="true">{name.slice(0,1)}</span><strong>{name}</strong></div>
    <div className="race-track-wrap" role="img" aria-label={`${name}: ${position} из ${FINISH}`}>
      <div className="race-track"><div className="race-car" style={{ left: `${position / FINISH * 100}%` }}><RaceCar /><span>{position}</span></div><span className="race-finish" aria-hidden="true"><b>ФИНИШ</b></span></div>
      <div className="race-ticks" aria-hidden="true">{Array.from({ length: FINISH + 1 }, (_, n) => <span key={n} className={[0,5,10,15,FINISH].includes(n) ? "race-tick--major" : ""}><i />{[0,5,10,15,FINISH].includes(n) && <b>{n}</b>}</span>)}</div>
    </div>
  </div>;
}

function PlayerCard({ name, player, value, disabled, onDice }) {
  return <section className={`race-card race-player--${player}`} aria-label={`Кубик: ${name}`}>
    <h2>{name}</h2>
    <div className="race-numbers" role="group" aria-label={`Выпало у игрока ${name}`}>
      {[1,2,3,4,5,6].map(n => <button key={n} disabled={disabled} aria-label={`${name}: выпало ${n}`} aria-pressed={value === n} onClick={() => onDice(n)}>{n}</button>)}
    </div>
    <div className="race-dice-value"><span>{value ?? "—"}</span><DiceFace value={value} /></div>
  </section>;
}

const RESULT_DELAY = {dice_race:900,skyscrapers:1000,water_fill:1800,tug_of_war:TUG_TRIUMPH_MS+300};

export default function GamesScreen() {
  const student = useAppStore(s => s.students.find(item => item.id === s.activeStudentId));
  const setScreen = useAppStore(s => s.setScreen);
  if (!student) return <main className="games-home"><h1>Выберите ученика</h1><button className="games-primary" onClick={() => setScreen("home")}>На главный экран</button></main>;
  return <StudentGame key={student.id} student={student} onBack={() => setScreen("modes")} />;
}

function StudentGame({ student, onBack }) {
  const topicId = useAppStore(s => s.activeTopicId);
  const game = useAppStore(s => s.activeModeId) ?? "dice_race";
  const [gameNumber, setGameNumber] = useState(0);
  const [prefs, setPrefs] = useGameSettings(student);
  const rememberGame = () => saveTopicVisit(student.id, { topicId, modeId: game });
  const shared = { student, prefs, onPrefs: setPrefs, onStart: rememberGame, onBack };
  if (game === "parking") return <ParkingGame {...shared} />;
  if (game === "fifteen") return <FifteenGame {...shared} />;
  return <DiceRace key={`${game}-${gameNumber}`} game={game} replay={gameNumber > 0} onReplay={() => { rememberGame(); setGameNumber(n => n + 1); }} {...shared} />;
}

function DiceRace({ game, student, prefs, onPrefs, replay, onStart, onBack, onReplay }) {
  const { t } = useUiTranslation();
  const isTower = game === "skyscrapers", isWater = game === "water_fill", isTug = game === "tug_of_war";
  const { characters, countMoves } = prefs;
  const [race, dispatch] = useReducer(raceReducer, undefined, () => isTug ? createTugOfWar(countMoves) : createRace(isWater ? WATER_WIN : isTower ? MAX_FLOORS : FINISH, isWater ? WATER_CAPACITY : isTower ? MAX_FLOORS : FINISH, isWater, isWater));
  const [screen, setScreen] = useState(replay ? "play" : "start");
  const started = screen === "play";
  const { ask, modal: pin } = useAdultPin();
  const [paused, setPaused] = useState(false);
  const { soundEnabled, toggleSound, playFeedback } = useAudio(false);
  const settings = useRewardSettings(student.id);
  const promise = () => ({ settings, videos: prizeOn(prefs, game) ? student.rewardVideos ?? [] : [] });
  // The prize promised at the start of this game stays the same until its end.
  const [reward, setReward] = useState(() => replay ? promise() : null);
  const [watching, setWatching] = useState(false);
  const [rewardClaimed, setRewardClaimed] = useState(false);
  const [celebrated, setCelebrated] = useState(false);
  const [scene, setScene] = useState(null);
  const childName = student.name || "Игрок";
  const adult = prefs.adultName?.trim() || t("parking.defaultPartner");
  const canCompare = race.phase === "input" && comparisonAnswer(race.dice) !== null;
  const hasVideo = normalizeRewardVideoIds((reward ?? promise()).videos).length > 0;
  const childWon = race.result === "child" || race.result === "tie";
  const showResult = race.phase === "finished" && celebrated;
  const prizeWaiting = showResult && childWon && hasVideo && !rewardClaimed;
  const resultTitle = race.result === "tie" ? t("games.tie") : t("games.winner", { name: race.result === "child" ? childName : adult });
  const gameTitle = isTug ? "Перетягивание каната" : isWater ? "Наливаем до краёв" : isTower ? "Дом до облаков" : "Гонки";
  const onSceneStep = useCallback(() => dispatch({type:"tick"}), []);
  const answerQuestion = action => {
    if (isTug) {
      const next = raceReducer(race, action);
      if (next === race) return;
      playFeedback(next.mistake ? "incorrect" : "correct");
    }
    dispatch(action);
  };

  useEffect(() => {
    if (race.phase !== "finished" || paused) return undefined;
    const timer = setTimeout(() => setCelebrated(true), RESULT_DELAY[game]);
    return () => clearTimeout(timer);
  }, [game, race.phase, paused]);

  useEffect(() => {
    if (isTower || isWater || isTug || race.phase !== "moving" || paused) return undefined;
    const timer = setTimeout(() => dispatch({ type: "tick" }), 320);
    return () => clearTimeout(timer);
  }, [isTower, isWater, isTug, race.phase, race.step, paused]);

  useEffect(() => {
    if (paused) return undefined;
    const action = race.phase === "settling" ? "settled" : race.phase === "arriving" ? "arrived" : null;
    if (!action) return undefined;
    const duration = race.phase === "settling" ? 360 : 320;
    const timer = setTimeout(() => dispatch({ type: action }), duration);
    return () => clearTimeout(timer);
  }, [race.phase, paused]);

  useEffect(() => {
    if (paused || race.phase !== "pairing") return undefined;
    const timer = setTimeout(() => dispatch({ type: "paired" }), 650);
    return () => clearTimeout(timer);
  }, [paused, race.phase]);

  function finishVideo() { setWatching(false); setRewardClaimed(true); }
  // An earned video that is still waiting is not lost by one tap on the arrow.
  const leave = useCallback(() => {
    if (started && (!showResult || prizeWaiting)) setPaused(true);
    else onBack();
  }, [started, showResult, prizeWaiting, onBack]);

  useEffect(() => {
    setBackInterceptor(() => {
      if (watching) finishVideo();
      else if (screen === "settings") setScreen("start");
      else if (paused) setPaused(false);
      else leave();
      return true;
    });
    return () => setBackInterceptor(null);
  }, [watching, screen, paused, leave]);

  function begin() {
    if (isTug) dispatch({ type: "configureTug", countMoves });
    onStart(); setReward(promise()); setScreen("play");
  }
  if (screen === "settings") return <GameSettings title={gameTitle} onDone={() => setScreen("start")}>
    <section><h2>{t("games.players")}</h2>
      <SecondPlayer value={prefs.adultName} onChange={name => onPrefs({ adultName: name })} />
      {(isWater || isTug) && <WaterCharacters values={characters} onChange={values => onPrefs({ characters: values })} />}
      {isTug && <><div className="game-choice" role="radiogroup" aria-label="Как играем">{[[false,"Сравниваем"],[true,"Считаем ходы"]].map(([value,label]) => <button key={label} type="button" role="radio" aria-checked={countMoves === value} onClick={() => onPrefs({ countMoves: value })}>{label}</button>)}</div>
        <p className="game-settings__note">{countMoves ? "После сравнения посчитаем точки без пары — столько ходов сделает канат." : "Сравниваем кубики и смотрим, как двигается канат."}</p></>}
      <p>{isTug ? "Бросьте настоящие кубики и сравните числа. У кого больше — тот тянет канат на разницу. Побеждает тот, кто перетянет красную ленточку за свою линию." : isWater ? "Бросайте настоящие кубики и сравнивайте числа. Одна точка на кубике — одна порция воды. Выигрывает тот, у кого первым вода польётся через край." : isTower ? "Бросайте настоящие кубики и сравнивайте числа. Краны построят столько этажей, сколько выпало. Кто первым построит 20 этажей, тот победит." : "Бросайте настоящие кубики, сравнивайте числа и передвигайте машинки. Побеждает тот, кто первым доберётся до финиша."}</p>
    </section>
    <VideoPrizeSection student={student} label={t("games.prizeWin")} on={prizeOn(prefs, game)} onChange={on => onPrefs(switchPrize(prefs, game, on))} note={t(isTug ? "games.loseRule" : "games.loseTieRule")} />
    <LosingMemo />
  </GameSettings>;
  if (screen === "start") return <>
    <GameStart title={gameTitle} onBack={onBack} onSettings={() => ask(() => setScreen("settings"))} onPlay={begin}>
      <PrizeRule game={game} names={[childName, adult]} characters={isWater || isTug ? characters : undefined} prize={hasVideo} />
    </GameStart>{pin}
  </>;

  const rolling = race.phase === "rolling" || race.phase === "settling";
  const question = isWater ? "Кто нальёт больше воды?" : isTower ? "Кто построит больше этажей?" : "Кто едет дальше?";
  const moving = race.phase === "moving" || race.phase === "arriving";
  const status = moving ? isWater ? "Наливаем!" : isTower ? "Строим!" : "Поехали!" : race.mistake ? "Посмотри на кубики ещё раз" : question;
  const answers = [["child", childName], ["adult", adult], ["equal", "Одинаково"]];

  return <main className={`dice-race${isTower ? " dice-race--tower" : ""}${isWater ? " dice-race--water" : ""}${isTug ? " dice-race--tug" : ""}${isTower || isWater ? " dice-race--compact" : ""}`} data-phase={race.phase}>
    <div className="race-board" inert={paused || rolling || watching} aria-hidden={paused || rolling || watching || undefined}>
    <header className="games-header race-header">
      <button className="games-icon" aria-label="К списку игр" onClick={leave}><BackArrowIcon /></button>
      <h1>{gameTitle}</h1><span className="race-round">{isTug ? `Бросок ${race.round}` : `Раунд ${race.round}`}</span>
      {isTug && <button className="tug-sound" type="button" aria-pressed={soundEnabled} onClick={toggleSound}>Звук</button>}
    </header>
    <div className="game-scene" ref={setScene} data-prize={hasVideo}>
    {isTug ? <TugScene race={race} names={[childName, adult]} characters={characters} paused={paused} onStep={onSceneStep} /> : isWater ? <WaterScene race={race} names={[childName,adult]} characters={characters} paused={paused} onPortion={onSceneStep} /> : isTower ? <TowerScene race={race} names={[childName,adult]} paused={paused} onPlaced={onSceneStep} /> : <div className="race-course">
      <RaceLane name={childName} player="child" position={race.positions[0]} />
      <RaceLane name={adult} player="adult" position={race.positions[1]} />
    </div>}
      {hasVideo && scene && <ScenePrize scene={scene} game={game} state={prizeWaiting ? "lit" : showResult ? "off" : "wait"} onWatch={() => setWatching(true)} />}
    </div>
    <div className="race-controls">
      {[childName, adult].map((name, i) => <PlayerCard key={i} name={name} player={i === 0 ? "child" : "adult"} value={race.dice[i]} disabled={race.phase !== "input" || paused} onDice={value => dispatch({ type: "dice", player: i, value })} />)}
    </div>
    <footer className="race-footer">
      {race.phase === "finished" ? showResult && <div className="game-result" role="status"><h2>{resultTitle}</h2>
        {!prizeWaiting && <div className="game-result__actions"><button className="games-secondary" onClick={onBack}>{t("games.back")}</button><button className="games-primary" onClick={onReplay}>{t("games.again")}</button></div>}</div>
        : isTug ? <TugControls race={race} names={[childName,adult]} paused={paused} onAnswer={answerQuestion} onNext={()=>dispatch({type:"nextThrow"})} /> : <>
      {race.phase !== "between" && <div className="race-prompt"><strong id="race-question" role="status" aria-live="polite">{status}</strong></div>}
      {race.phase === "between"
        ? <button className="games-primary race-next-throw" disabled={paused} onClick={() => dispatch({type:"nextThrow"})}>Бросить кубики</button>
        : <div className="race-options" role="group" aria-label={question}>
          {answers.map(([answer,label])=><button key={answer} className={`race-option${race.answer===answer ? race.mistake ? " race-option--wrong" : " race-option--correct" : ""}`} disabled={!canCompare || paused} aria-pressed={race.answer===answer} onClick={()=>answerQuestion({type:"compare",answer})}>{label}</button>)}
        </div>}
      </>}

    </footer>
    </div>

    {rolling && <RollingDice key={race.round} childName={childName} adultName={adult} round={race.round} settling={race.phase === "settling"} paused={paused} onReady={() => dispatch({ type: "ready" })} onPause={() => setPaused(true)} />}

    {paused && <div className="games-overlay"><section className="games-dialog" role="dialog" aria-modal="true" aria-labelledby="race-pause-title"><h2 id="race-pause-title">Пауза</h2><p>{isTug ? "Канат подождёт." : isWater ? "Вода подождёт." : isTower ? "Краны подождут." : "Машинки подождут."}</p><div className="games-dialog-actions"><button className="games-secondary" onClick={onBack}>Закончить игру</button><button className="games-primary" autoFocus onClick={() => setPaused(false)}>Продолжить</button></div></section></div>}

    {watching && <RewardVideoModal studentId={student.id} rewardVideos={reward.videos} settingsOverride={reward.settings} title={resultTitle} continueLabel={isTug ? "Вернуться к канату" : isWater ? "Вернуться к воде" : isTower ? "Вернуться к стройке" : "Вернуться к гонке"} onDismiss={finishVideo} />}
  </main>;
}
