import "./NightSky.css";

// The splash's night sky (index.html, .spl-night) behind the screens before the sign-in. A fixed sky, no randomness
// between renders: golden-ratio steps spread the stars evenly.
const STARS = Array.from({ length: 90 }, (_, i) => ({
  x: ((i * 0.618034) % 1) * 1600, y: ((i * 0.754878 + 0.13) % 1) * 1000,
  r: 0.8 + ((i * 7) % 5) * 0.4, gold: i % 9 === 0, opacity: 0.25 + ((i * 3) % 6) * 0.1, twinkle: i % 6 === 0,
}));

export default function NightSky() {
  return (
    <div className="night-sky" aria-hidden="true">
      <svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">
        {STARS.map((s, i) => <circle key={i} className={s.twinkle ? "night-sky__twinkle" : undefined} cx={s.x} cy={s.y} r={s.r}
          fill={s.gold ? "#ffd98a" : "#e6f0ff"} opacity={s.opacity} style={s.twinkle ? { animationDelay: `${-(i % 7)}s` } : undefined} />)}
      </svg>
    </div>
  );
}
