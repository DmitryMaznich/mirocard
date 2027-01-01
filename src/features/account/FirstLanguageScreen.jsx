import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { mironiumLogoSvg } from "@/shared/brand/mironiumLogo.js";
import { readBrowserLanguages, setUiLanguage, translateUiMessage } from "@/shared/i18n/uiLanguage.js";
import { firstLaunchUiLanguages } from "../../../shared/ui-languages.mjs";
import "./firstLanguage.css";

// Asked once, before the sign-in form, when the browser's language is none of the app's own. It carries on the splash:
// the same night sky, and a wheel of languages with the likeliest one already in the middle — one tap for most, and it
// holds two dozen languages as well as three. The greeting, the note and the button speak the language in the middle.
const LOGO = mironiumLogoSvg({ ink: "#ffffff", gold: "#f2c45a" });
const LEAVE_MS = 260;

// A fixed sky (no randomness between renders): golden-ratio steps spread the stars evenly.
const STARS = Array.from({ length: 90 }, (_, i) => ({
  x: ((i * 0.618034) % 1) * 1600, y: ((i * 0.754878 + 0.13) % 1) * 1000,
  r: 0.8 + ((i * 7) % 5) * 0.4, gold: i % 9 === 0, opacity: 0.25 + ((i * 3) % 6) * 0.1, twinkle: i % 6 === 0,
}));

// A short list is laid around the likeliest language; a long one is alphabetical, so that a name can be found in it.
function wheelOrder(ranked) {
  if (ranked.length > 5) return [...ranked].sort((a, b) => a.nativeName.localeCompare(b.nativeName));
  return ranked.reduce((list, entry, i) => (i % 2 ? [entry, ...list] : [...list, entry]), []);
}

const calm = () => Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

const rowHeight = (wheel) => wheel?.firstElementChild?.offsetHeight ?? 0;

// Rows shrink and fade away from the middle; written straight to the DOM, it runs on every scroll frame.
function paint(wheel) {
  const height = rowHeight(wheel);
  if (!height) return;
  const middle = wheel.scrollTop / height;
  [...wheel.children].forEach((row, i) => {
    const away = Math.min(Math.abs(i - middle), 3);
    row.style.opacity = String(Math.max(0.12, 1 - away * 0.42));
    row.style.transform = `perspective(500px) rotateX(${(middle - i) * 16}deg) scale(${1 - Math.min(away, 2) * 0.16})`;
  });
}

function place(wheel, index) {
  wheel.scrollTop = index * rowHeight(wheel);
  paint(wheel);
}

export default function FirstLanguageScreen({ onDone, languages }) {
  const [{ list, start }] = useState(() => {
    const ranked = languages ?? firstLaunchUiLanguages(readBrowserLanguages());
    const ordered = wheelOrder(ranked);
    return { list: ordered, start: ordered.indexOf(ranked[0]) };
  });
  const [index, setIndex] = useState(start);
  const [leaving, setLeaving] = useState(false);
  const wheel = useRef(null);
  const target = useRef(null); // the row a tap or a key is scrolling to
  const typed = useRef({ text: "", at: 0 });
  const current = list[index];
  const say = (key) => translateUiMessage(current.code, key);

  useLayoutEffect(() => place(wheel.current, start), [start]);

  // Turning the phone changes the height of a row
  useEffect(() => {
    const resize = () => place(wheel.current, index);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [index]);

  function onScroll() {
    paint(wheel.current);
    const height = rowHeight(wheel.current);
    if (!height) return;
    const next = Math.max(0, Math.min(list.length - 1, Math.round(wheel.current.scrollTop / height)));
    if (target.current !== null && next !== target.current) return;
    target.current = null;
    setIndex(next);
  }

  function go(next) {
    const to = Math.max(0, Math.min(list.length - 1, next));
    if (to === index) return;
    target.current = to;
    setIndex(to);
    wheel.current.scrollTo?.({ top: to * rowHeight(wheel.current), behavior: calm() ? "auto" : "smooth" });
  }

  function onKeyDown(event) {
    const step = { ArrowDown: index + 1, ArrowUp: index - 1, PageDown: index + 4, PageUp: index - 4, Home: 0, End: list.length - 1 }[event.key];
    if (step !== undefined) { event.preventDefault(); go(step); return; }
    if (event.key === "Enter") { event.preventDefault(); choose(); return; }
    if (event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) return;
    const now = event.timeStamp;
    typed.current = { text: (now - typed.current.at < 900 ? typed.current.text : "") + event.key.toLowerCase(), at: now };
    const found = list.findIndex(({ nativeName }) => nativeName.toLowerCase().startsWith(typed.current.text));
    if (found >= 0) go(found);
  }

  function choose() {
    if (leaving) return;
    setLeaving(true);
    setUiLanguage(current.code);
    setTimeout(onDone, calm() ? 0 : LEAVE_MS);
  }

  return (
    <main className={`first-lang${leaving ? " first-lang--leaving" : ""}`}>
      <svg className="first-lang__sky" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        {STARS.map((s, i) => <circle key={i} className={s.twinkle ? "first-lang__twinkle" : undefined} cx={s.x} cy={s.y} r={s.r}
          fill={s.gold ? "#ffd98a" : "#e6f0ff"} opacity={s.opacity} style={s.twinkle ? { animationDelay: `${-(i % 7)}s` } : undefined} />)}
      </svg>
      <div className="first-lang__logo" dangerouslySetInnerHTML={{ __html: LOGO }} />
      <div className="first-lang__hello" lang={current.code} aria-live="polite">
        <h1 key={current.code}>{say("auth.firstLanguageHello")}</h1>
        <p>{say("auth.firstLanguage")}</p>
      </div>
      <div className="first-lang__picker">
        <svg className="first-lang__star" viewBox="-12 -12 24 24" aria-hidden="true">
          <path d="M0 -12 Q2.5 -2.5 10 0 Q2.5 2.5 0 12 Q-2.5 2.5 -10 0 Q-2.5 -2.5 0 -12Z" />
        </svg>
        <div ref={wheel} className="first-lang__wheel" role="listbox" tabIndex={0} aria-label={say("auth.firstLanguage")}
          aria-activedescendant={`first-lang-${current.code}`} onScroll={onScroll} onKeyDown={onKeyDown}
          onPointerDown={() => { target.current = null; }} onWheel={() => { target.current = null; }}>
          {list.map(({ code, nativeName }, i) => (
            <div key={code} id={`first-lang-${code}`} role="option" aria-selected={i === index} lang={code} className="first-lang__row" onClick={() => go(i)}>
              {nativeName}
            </div>
          ))}
        </div>
      </div>
      <div className="first-lang__done" lang={current.code}>
        <p className="first-lang__note">{current.status === "draft" ? say("auth.firstLanguageDraft") : ""}</p>
        <button type="button" onClick={choose}>{say("auth.firstLanguageContinue")}</button>
      </div>
    </main>
  );
}
