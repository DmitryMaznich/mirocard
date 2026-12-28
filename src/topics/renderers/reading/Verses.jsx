import {useState,useRef,useEffect} from "react";
import {shuffle} from "../../../shared/utils/shuffle";
import texts from "./verses.json";
import "./microReader.css";
import "../../../features/reading/MicroStoryShelf.css";
import "./verses.css";

const Icon = {
  back: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>,
  next: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>,
  speaker: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 10v4h4l5 4V6L8 10H4z" /><path d="M16.5 8.5a5 5 0 0 1 0 7" /></svg>,
  stop: <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2" /></svg>,
  lock: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>,
  picture: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="2.5" /><circle cx="9" cy="10" r="1.6" /><path d="M20.5 16l-5-5-8 8" /></svg>,
  book: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M12 6v14M12 6C9 4 6 3.5 3 4v14c3-.5 6 0 9 2 3-2 6-2.5 9-2V4c-3-.5-6 0-9 2Z" /></svg>,
  check: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>,
  again: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.5-5.8" /><path d="M4 4v5h5" /></svg>,
  close: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>,
};

function Arrange({lines}) {
  const [picked, setPicked] = useState([]);
  const [hint, setHint] = useState("");
  const [choices] = useState(() => {
    const list = shuffle(lines);
    if (list.every((l,i) => l.text === lines[i].text)) list.push(list.shift());
    return list;
  });
  const next = lines[picked.length];
  function choose(line) {
    if (line.text !== next.text) return setHint("Попробуй другую строку");
    setPicked([...picked, line.id]);
    setHint("");
  }
  return <div>
    {lines.slice(0,picked.length).map(l => <div key={l.id}>{l.text}</div>)}
    <small role="status">{next ? hint : "Все строки на месте!"}</small>
    {choices.filter(l => !picked.includes(l.id)).map(l =>
      <button className="verse-choice" key={l.id} onClick={() => choose(l)}>{l.text}</button>)}
    {next ? <button onClick={() => setHint(next.text)}>Подсказка</button>
      : <button onClick={() => setPicked([])}>Ещё раз</button>}
  </div>;
}

function Cue({text, stage}) {
  const [shown, show] = useState(false);
  const words = [...text.matchAll(/[а-яё]+(?:-[а-яё]+)*/gi)];
  if (!words.length) return text;
  const cut = stage === 2 && words.length > 1 ? words[1].index : words.at(-1).index;
  return <>{text.slice(0,cut)}<button className="verse-gap" aria-label={shown ? "Скрыть подсказку" : "Показать подсказку"}
    onClick={() => show(!shown)}>{shown ? text.slice(cut) : "…"}</button></>;
}


export function VerseShelf({Picture,onPick,onBack}){
  return <div className="mss vp-shelf">
    <header><button aria-label="Назад" onClick={onBack}>{Icon.back} Чтение</button><h1>Стихи</h1></header>
    <div className="vp-grid">{texts.map((t,i)=>
      <button key={t.id} className="mss-cover" onClick={()=>onPick(i)}>
        <span className="mss-cover__img"><Picture text={t}/></span>
        <span className="mss-cover__title">{t.title.ru.replace(" (отрывок)","")}</span>
        <small>{t.author.ru}</small>
      </button>)}</div>
  </div>
}
const names=["Читаем стихотворение","Доскажи словечко","Собери стихотворение","Учим наизусть","Расскажи стихотворение"];
const steps=["Весь текст","Без последних слов","Первые слова","По картинке"];

export default function Verses({Picture,initialIndex=0,onFinish}){
  const host = useRef(null);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (!expanded) return;
    const sync = () => setExpanded(document.fullscreenElement === host.current);
    const escape = (event) => {
      if (event.key === "Escape" && !document.fullscreenElement) setExpanded(false);
    };
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      document.removeEventListener("keydown", escape);
    };
  }, [expanded]);

  function toggleScreen() {
    if (expanded) {
      if (document.fullscreenElement === host.current) document.exitFullscreen().catch(() => {});
      setExpanded(false);
    } else {
      // The fixed layout also works in embedded browsers without Fullscreen API.
      setExpanded(true);
      host.current.requestFullscreen?.({ navigationUI: "hide" }).catch(() => {});
    }
  }

  const screenLabel = expanded ? "Выйти из полноэкранного режима" : "На весь экран";
  const screenButton = <button type="button" className="msr-icon-btn" title={screenLabel} aria-label={screenLabel} onClick={toggleScreen}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={expanded ? "M3 8h5V3m8 0v5h5m0 8h-5v5m-8 0v-5H3" : "M8 3H3v5m18 0V3h-5m0 18h5v-5M3 16v5h5"} />
    </svg>
  </button>;
  const [index,select]=useState(texts[initialIndex]?initialIndex:0);
  const [shelf,setShelf]=useState(false);
  const [mode,setMode]=useState(0);
  const [step,setStep]=useState(0);
  const [prompt,setPrompt]=useState(false);
  const [italic,setItalic]=useState(true);
  const [syllables,setSyllables]=useState(false);
  const [active,mark]=useState(-1);
  const menu=useRef(null);
  const text=texts[index];
  const order=mode===2, learn=mode===3;
  const picture=mode===4 || (learn && step===3);
  const cue=mode===1?1:learn&&!picture?step:0;
  const parts=[];
  for(const line of text.lines){
    if (!parts.length || line.breakBefore) parts.push([]);
    parts.at(-1).push(line);
  }
  const chunks=parts.flatMap(lines=>lines.length<=6?[lines]:
    Array.from({length:Math.ceil(lines.length/4)},(_,i)=>lines.slice(i*4,i*4+4)));
  const last=index===texts.length-1;
  const nextPart=order && step<chunks.length-1;
  const nextHint=learn && step<3;
  function stage(m,n=0){
    setMode(m);setStep(n);setPrompt(false);mark(-1);
  }
  function open(i){select(i);stage(0);setShelf(false)}
  function next(){
    if(nextPart||nextHint) stage(mode,step+1);
    else if(mode<4) stage(mode+1);
    else if(!last) open(index+1);
    else onFinish();
  }
  const label=nextPart||nextHint?"Дальше":["Доскажи","Собери","Учить","Расскажи",last?"Готово":"Дальше"][mode];
  const title=text.title.ru.replace(" (отрывок)","");
  const action=(caption,fn)=><button key={caption} onClick={()=>{menu.current.open=false;fn()}}>{caption}</button>;
  return <div ref={host} className={'msr-host vp'+(expanded?' is-expanded':'')} onPointerDown={e=>{
    if(menu.current && !menu.current.contains(e.target))menu.current.open=false;
  }}>
   {shelf ? <VerseShelf Picture={Picture} onPick={open} onBack={()=>setShelf(false)}/> :
    <div className="session-body msr msr--read">
      <div className={'msr-spread msr-spread--sentences'+(picture&&!prompt?' vp-solo':'')}>
        <div className="msr-frame"><div className="vp-art"><Picture key={text.id} text={text}/></div></div>
        {(!picture||prompt)&&<div className="msr-page" key={[index,mode,step].join('-')}>
          <h2 className="msr-title">{title}</h2>
          <div className="vp-author">{text.author.ru}{title!==text.title.ru?' · отрывок':''}</div>
          {mode!==0&&<div className="vp-note">{names[mode]}
            {order?' · '+(step+1)+' / '+chunks.length:learn?' · '+steps[step]:''}</div>}
          <div className={'vp-lines'+(italic?' vp-italic':'')}>
            {order?<Arrange lines={chunks[step]}/>:text.lines.map((l,i)=>
              <div key={l.id} style={{marginTop:l.breakBefore?'0.65em':0}}>
              {cue?<Cue text={l.text} stage={cue}/>:
                <button className="vp-line" aria-pressed={i===active} onClick={()=>mark(i===active?-1:i)}>
                  {mode===0&&syllables?l.syllableText:l.text}
                </button>}
              </div>)}
          </div>
        </div>}
      </div>
      <footer className="msr-controls">
        <button className="msr-icon-btn" aria-label="Предыдущий стих" disabled={!index} onClick={()=>open(index-1)}>{Icon.back}</button>
        <button className="msr-count" aria-label="Все стихи" onClick={()=>setShelf(true)}>{index+1} / {texts.length}</button>
        <button className="msr-icon-btn" aria-label="Следующий стих" disabled={last} onClick={()=>open(index+1)}>{Icon.next}</button>
        <div className="msr-options">
          <details ref={menu} onKeyDown={e=>{if(e.key==='Escape')menu.current.open=false}}>
            <summary className="msr-icon-btn" aria-label="Вид занятия"><svg viewBox="0 0 24 24" fill="currentColor">{[5,12,19].map(x=><circle key={x} cx={x} cy="12" r="2"/>)}</svg></summary>
            <div className="msr-menu">
              {names.map((n,i)=>action((mode===i?'✓ ':'')+n,()=>stage(i)))}
              <hr/>
              {picture&&action(prompt?'Скрыть текст':'Подсмотреть',()=>setPrompt(!prompt))}
              {(order||learn)&&step>0&&action('На шаг назад',()=>stage(mode,step-1))}
              {action(italic?'Печатный шрифт':'Курсив',()=>setItalic(!italic))}
              {mode===0&&action(syllables?'Обычный текст':'По слогам',()=>setSyllables(!syllables))}
              {action('Все стихи',()=>setShelf(true))}
            </div>
          </details>
          {picture&&<button className="msr-icon-btn vp-book" aria-label="Подсмотреть" onClick={()=>setPrompt(!prompt)}>{Icon.book}</button>}
          {screenButton}
        </div>
        <button className="msr-btn" onClick={next}>{label} {Icon.next}</button>
      </footer>
    </div>}
  </div>
}
