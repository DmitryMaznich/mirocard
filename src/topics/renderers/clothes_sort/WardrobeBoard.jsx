import { useLayoutEffect, useRef, useState } from "react";
import Button from "@/shared/components/Button";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation";
import { useTopicFile } from "@/shared/hooks/useTopicFile";
import { prefersReducedMotion, sortZones } from "./mode";
import { getWardrobeLocation, WARDROBE_LOCAL_GROUPS } from "./photos";
import "./wardrobe.css";

// The wardrobe room — the kitchen's layout (docs/products-design-brief.md, 9.2): the wardrobe stands the
// whole height of the screen on the right with its doors open, a dresser on the left. The garment card
// stands on the dresser; the dresser's open top drawer is «Бельё». Places the current step does not use
// stay visible under a light veil, so the closet always looks like a closet. Landscape only; in portrait
// the screen asks to turn the tablet (the settings preview is drawn in any orientation).

const photos = import.meta.glob("./media/*.webp", { eager: true, import: "default" });
// The same garments with the photo background removed (transparent), for the wardrobe room: on the wood
// a white or grey photo square would show. White underwear and socks have a soft oval fade instead —
// they disappear into the closed drawer anyway.
const cutouts = import.meta.glob("./media/cut/*.webp", { eager: true, import: "default" });

// `stored`: the garment as it lies put away, if it has such a picture (`<id>-stored.webp`) — a long scarf is
// folded in the box, else it shrinks to a thin stripe there. The card keeps it unrolled, so it is recognised.
export function GarmentPhoto({ photo, topicId, decorative = false, cut = false, stored = false }) {
  const localSource = (stored && cutouts[`./media/cut/${photo.id}-stored.webp`])
    || (cut && cutouts[`./media/cut/${photo.id}.webp`]) || photos[`./media/${photo.id}.webp`];
  const topicSource = useTopicFile(localSource ? null : topicId, photo.image);
  const source = localSource ?? topicSource;
  return source
    ? <img src={source} alt={decorative ? "" : photo.label} draggable={false} />
    : <span role="img" aria-label={decorative ? undefined : photo.label} aria-hidden={decorative} />;
}

// Places in % of their piece of furniture.
const PLACES = {
  hats: { x: 7, y: 4.5, w: 86, h: 15.5 },
  scarves: { x: 7, y: 24, w: 40, h: 15.5 },
  shelves: { x: 7, y: 41.5, w: 40, h: 31.5 },
  rail: { x: 51, y: 24, w: 42, h: 49 },
  shoes: { x: 7, y: 78, w: 86, h: 15 },
  drawer: { x: 6, y: 5, w: 88, h: 30 },
};
const LABELS = Object.fromEntries(sortZones.wardrobe.map(zone => [zone.id, zone.label]));

// Picture on the box front for children who don't read: a scarf and a mitten.
function BoxSign() {
  return (
    <svg className="cw-box__sign" viewBox="0 0 92 32" aria-hidden="true">
      <path d="M6 9c6-4 16-4 22 0v6c-6-3-16-3-22 0z" fill="#3f7fb5" />
      <path d="M20 13h7v15h-7z" fill="#3f7fb5" /><path d="M20 26h7M20 22h7" stroke="#e9eef4" strokeWidth="1.6" />
      <path d="M43 28V14a6 6 0 0 1 12 0v14zM43 18l-3-3a3 3 0 0 1 4-4l2 2" fill="#c0504d" />
      <path d="M43 25h12" stroke="#f3d7d6" strokeWidth="1.6" />
      {/* A glove: five fingers, so the box also says «перчатки» to a child who reads the sign literally. */}
      <g fill="#7d8792"><path d="M71 28V17h12v11z" /><rect x="71" y="7" width="2.6" height="12" rx="1.3" />
        <rect x="74.2" y="5" width="2.6" height="13" rx="1.3" /><rect x="77.4" y="5.5" width="2.6" height="13" rx="1.3" />
        <rect x="80.6" y="8" width="2.4" height="11" rx="1.2" /><path d="M71 21l-3.5-4a1.6 1.6 0 0 1 2.4-2l3 3z" /></g>
      <path d="M71 25h12" stroke="#dfe3e8" strokeWidth="1.6" />
    </svg>
  );
}

function Rail({ picked, topicId, arriving }) {
  return (
    <span className="clothes-rail" style={{ "--hanger-gaps": Math.max(1, picked.length - 1) }} aria-hidden="true">
      {picked.length ? picked.map(photo => (
        <span key={photo.id} className="clothes-rail__slot" data-garment={photo.id}
          data-arriving={photo.id === arriving || undefined}>
          <i className="clothes-rail__hook" />
          <GarmentPhoto photo={photo} topicId={topicId} decorative cut />
        </span>
      )) : (
        <span className="clothes-rail__empty"><i className="clothes-rail__hanger" /><i className="clothes-rail__hanger" /></span>
      )}
    </span>
  );
}

function Place({ id, zones, placed, topicId, getMark, hoverZone, disabled, onChoose, arriving }) {
  const p = PLACES[id];
  const style = { left: `${p.x}%`, top: `${p.y}%`, width: `${p.w}%`, height: `${p.h}%` };
  if (zones && !zones.includes(id)) return <span className="cw-place cw-place--veiled" style={style} aria-hidden="true" />;
  const picked = placed.filter(photo => getWardrobeLocation(photo) === id);
  const keptItems = (
    <span className="cw-kept" aria-hidden="true">
      {picked.map(photo => (
        <span className="cw-kept__item" key={photo.id} data-arriving={photo.id === arriving || undefined}>
          <GarmentPhoto photo={photo} topicId={topicId} decorative cut stored />
        </span>
      ))}
    </span>
  );
  const content = (
    <>
      {id === "rail" ? <Rail picked={picked} topicId={topicId} arriving={arriving} />
        : id === "scarves" ? (
          // A box on the top left shelf; what is put in sticks out over its front.
          <span className="cw-box" aria-hidden="true">
            <span className="cw-box__inside">{keptItems}</span>
            <span className="cw-box__front"><BoxSign /></span>
          </span>
        ) : id === "drawer" ? (
          // A real drawer: closed, the underwear goes inside and is not seen. It slides out to take a thing
          // and slides back (the garment flies into the cavity while it is open).
          <span className="cw-drawer" aria-hidden="true">
            <span className="cw-drawer__cavity">{keptItems}</span>
            <span className="cw-drawer__front" />
          </span>
        ) : keptItems}
      <span className="cw-tag">{LABELS[id]}</span>
    </>
  );
  const attributes = {
    className: "cw-place", style, "data-location": id,
    "data-mark": getMark?.(id),
    "data-hover": hoverZone === id || undefined,
    "data-receiving": picked.some(photo => photo.id === arriving) || undefined,
  };
  return onChoose
    ? <button type="button" {...attributes} aria-label={LABELS[id]} disabled={disabled} onClick={() => onChoose(id)}>{content}</button>
    : <span {...attributes}>{content}</span>;
}

function Room({ zones, placed = [], topicId, getMark, hoverZone, disabled, onChoose, arriving, onTop, hint, preview, boardRef }) {
  const place = id => <Place key={id} id={id} zones={zones} placed={placed} topicId={topicId} getMark={getMark}
    hoverZone={hoverZone} disabled={disabled} onChoose={onChoose} arriving={arriving} />;
  return (
    <div className={`cw-room${preview ? " cw-room--preview" : ""}`} ref={boardRef}>
      <div className="cw-stage">
        <div className="cw-dresser">
          <div className="cw-dresser__top" />
          <div className="cw-dresser__body">
            <i className="cw-dresser__front" style={{ top: "42%" }} />
            <i className="cw-dresser__front" style={{ top: "70%" }} />
            <i className="cw-plinth" />
            {place("drawer")}
          </div>
          <div className="cw-dresser__on-top">{onTop}</div>
        </div>
        <div className="cw-wardrobe">
          <div className="cw-wardrobe__inside">
            <i className="cw-shelf" style={{ top: "21.5%" }} />
            <i className="cw-shelf" style={{ top: "75.5%" }} />
            <i className="cw-shelf cw-shelf--half" style={{ top: "40%" }} />
            <i className="cw-shelf cw-shelf--half" style={{ top: "57%" }} />
            <i className="cw-wall" />
          </div>
          <i className="cw-door cw-door--left" />
          <i className="cw-door cw-door--right" />
          <i className="cw-plinth" />
          {["hats", "scarves", "shelves", "rail", "shoes"].map(place)}
        </div>
      </div>
      {hint && <div className="cw-hint">{hint}</div>}
    </div>
  );
}

function Turn() {
  return (
    <div className="cw-turn" role="status">
      <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="20" y="6" width="24" height="40" rx="4" /><path d="M10 40a24 24 0 0 0 26 18m0 0-6-5m6 5-5 6" />
      </svg>
      <b>Поверните планшет</b><span>Раскладка по шкафу — на горизонтальном экране</span>
    </div>
  );
}

export function WardrobePreview({ zones }) {
  const placed = Object.entries(WARDROBE_LOCAL_GROUPS)
    .filter(([zone]) => !zones || zones.includes(zone))
    .flatMap(([zone, list]) => list.slice(0, zone === "drawer" ? 2 : 1));
  return <div className="clothes-wardrobe-preview"><Room zones={zones} placed={placed} preview /></div>;
}

export function WardrobeCompleted({ task, topicId, disabled, onFinish }) {
  const { t } = useUiTranslation();
  const done = (
    <div className="cw-done">
      <span className="cw-done__check" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5 9-10" /></svg>
      </span>
      <strong role="status">{t("session.wardrobeDone")}</strong>
      <Button disabled={disabled} onClick={onFinish}>{t("common.done")}</Button>
    </div>
  );
  return (
    <div className="cw-layout">
      <Room zones={task.zones} placed={[...task.placed, task.photo]} topicId={topicId} onTop={done} />
      <Turn />
    </div>
  );
}

export function WardrobeItem({ task, topicId, chosen, disabled, getMark, onChoose, hint, voice }) {
  const [drag, setDrag] = useState(null);
  const [flight, setFlight] = useState(null);
  const board = useRef(null);
  const tray = useRef(null);
  const flyingItem = useRef(null);
  const arriving = chosen && flight ? task.photo.id : undefined;

  useLayoutEffect(() => {
    if (!chosen || !flight || !flyingItem.current) return;
    const intoDrawer = flight.zone === "drawer";
    const receiver = board.current?.querySelector("[data-receiving]");
    const landing = receiver?.querySelector(intoDrawer ? ".cw-drawer__cavity" : "[data-arriving]") ?? receiver;
    if (!landing) return;
    const rect = landing.getBoundingClientRect();
    const dx = rect.x + rect.width / 2 - flight.x;
    const dy = rect.y + rect.height * (intoDrawer ? 0.6 : 0.5) - flight.y;
    const scale = Math.min(0.94, rect.width / flight.size, rect.height * (intoDrawer ? 0.7 : 1) / flight.size);
    const arc = Math.min(34, Math.hypot(dx, dy) * 0.14);
    const position = (x, y, size) => `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(${size})`;
    const animation = flyingItem.current.animate([
      { transform: position(0, 0, 1), opacity: 1 },
      { transform: position(dx * 0.52, dy * 0.52 - arc, (1 + scale) / 2), opacity: 1, offset: 0.55 },
      { transform: position(dx * 0.9, dy * 0.9 - arc * 0.2, scale * 1.12), opacity: 1, offset: 0.84 },
      { transform: position(dx, dy, scale), opacity: 0 },
    ], { delay: intoDrawer ? 145 : 0, duration: intoDrawer ? 505 : 420, easing: "cubic-bezier(.27,.58,.35,1)", fill: "both" });
    return () => animation.cancel();
  }, [chosen, flight]);

  function chooseZone(zone, point) {
    if (zone === getWardrobeLocation(task.photo) && !prefersReducedMotion()) {
      const photo = tray.current?.querySelector("img");
      if (photo) {
        const rect = photo.getBoundingClientRect();
        setFlight({
          zone, source: photo.currentSrc,
          x: point?.x ?? rect.x + rect.width / 2,
          y: point?.y ?? rect.y + rect.height / 2,
          size: point ? 76 : rect.width,
        });
      }
    }
    onChoose(zone);
  }

  function zoneAt(x, y) {
    const target = document.elementFromPoint(x, y)?.closest("button[data-location]");
    return target && board.current?.contains(target) ? target.dataset.location : null;
  }

  function startDrag(event) {
    if (disabled || !event.isPrimary || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({ x: event.clientX, y: event.clientY, zone: null });
  }

  function moveDrag(event) {
    if (!drag || !event.isPrimary) return;
    setDrag({ x: event.clientX, y: event.clientY, zone: zoneAt(event.clientX, event.clientY) });
  }

  function endDrag(event) {
    if (!drag || !event.isPrimary) return;
    setDrag(null);
    const zone = zoneAt(event.clientX, event.clientY);
    if (zone) chooseZone(zone, { x: event.clientX, y: event.clientY });
  }

  const card = (
    <div className="cw-card" data-dragging={!!drag || undefined} data-placed={chosen || undefined}>
      <div
        className="cw-card__photo" ref={tray}
        onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag}
        onPointerCancel={() => setDrag(null)} onLostPointerCapture={() => setDrag(null)}
      >
        <GarmentPhoto photo={task.photo} topicId={topicId} cut />
      </div>
      {(task.word || voice) && <div className="cw-card__word">{task.word && <b>{task.word}</b>}{voice}</div>}
    </div>
  );

  return (
    <div className="cw-layout">
      <Room zones={task.zones} placed={chosen ? [...task.placed, task.photo] : task.placed} topicId={topicId}
        getMark={getMark} disabled={disabled} hoverZone={drag?.zone} onChoose={chooseZone} arriving={arriving}
        onTop={card} hint={hint} boardRef={board} />
      <Turn />
      {arriving && (
        <div ref={flyingItem} className="clothes-wardrobe-flight" data-garment={flight.zone === "rail" ? task.photo.id : undefined}
          style={{ left: flight.x, top: flight.y, width: flight.size }} aria-hidden="true">
          <img src={flight.source} alt="" draggable={false} />
        </div>
      )}
      {drag && !disabled && (
        <div className="clothes-wardrobe-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          <GarmentPhoto photo={task.photo} topicId={topicId} decorative cut />
        </div>
      )}
    </div>
  );
}
