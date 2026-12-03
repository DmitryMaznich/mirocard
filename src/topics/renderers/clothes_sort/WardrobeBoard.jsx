import { useLayoutEffect, useRef, useState } from "react";
import Button from "@/shared/components/Button";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation";
import { useTopicFile } from "@/shared/hooks/useTopicFile";
import { prefersReducedMotion, sortZones } from "./mode";
import { getWardrobeLocation, WARDROBE_LOCAL_GROUPS } from "./photos";
import "./wardrobe.css";

const photos = import.meta.glob("./media/*.webp", { eager: true, import: "default" });

export function GarmentPhoto({ photo, topicId, decorative = false }) {
  const localSource = photos[`./media/${photo.id}.webp`];
  const topicSource = useTopicFile(localSource ? null : topicId, photo.image);
  const source = localSource ?? topicSource;
  return source
    ? <img src={source} alt={decorative ? "" : photo.label} draggable={false} />
    : <span role="img" aria-label={decorative ? undefined : photo.label} aria-hidden={decorative} />;
}

function Rail({ picked, topicId, arriving }) {
  return (
    <span className="clothes-rail" style={{ "--hanger-gaps": Math.max(1, picked.length - 1) }} aria-hidden="true">
      {picked.length ? picked.map(photo => (
        <span key={photo.id} className="clothes-rail__slot" data-garment={photo.id}
          data-arriving={photo.id === arriving || undefined}>
          <i className="clothes-rail__hook" />
          <GarmentPhoto photo={photo} topicId={topicId} decorative />
        </span>
      )) : (
        <span className="clothes-rail__empty"><i className="clothes-rail__hanger" /><i className="clothes-rail__hanger" /></span>
      )}
    </span>
  );
}

// Places not yet in this step of the ladder stay behind closed doors and cannot be pressed.
function ClosedZone({ zone }) {
  return (
    <div className="clothes-wardrobe__zone" data-location={zone.id} data-closed="" aria-hidden="true">
      <i className="clothes-wardrobe__door-handle" />
    </div>
  );
}

function WardrobeBoard({ placed, topicId, getMark, hoverZone, disabled, onChoose, arriving, zones }) {
  return (
    <div className="clothes-wardrobe">
      {sortZones.wardrobe.map(zone => {
        if (zones && !zones.includes(zone.id)) return <ClosedZone key={zone.id} zone={zone} />;
        const picked = placed.filter(photo => getWardrobeLocation(photo) === zone.id);
        const items = (
          <span className="clothes-wardrobe__items" aria-hidden="true">
            {picked.map(photo => (
              <span className="clothes-wardrobe__stored" key={photo.id} data-arriving={photo.id === arriving || undefined}>
                <GarmentPhoto photo={photo} topicId={topicId} decorative />
              </span>
            ))}
          </span>
        );
        const contents = (
          <>
            <span className="clothes-wardrobe__label">{zone.label}</span>
            {zone.id === "rail"
              ? <Rail picked={picked} topicId={topicId} arriving={arriving} />
              : zone.id === "drawer" ? (
                <span className="clothes-drawer" aria-hidden="true">
                  <span className="clothes-drawer__cavity">{items}</span>
                  <span className="clothes-drawer__front" />
                </span>
              ) : items}
          </>
        );
        const attributes = {
          className: "clothes-wardrobe__zone",
          "data-location": zone.id,
          "data-mark": getMark?.(zone.id),
          "data-hover": hoverZone === zone.id || undefined,
          "data-receiving": picked.some(photo => photo.id === arriving) || undefined,
        };
        return onChoose
          ? <button key={zone.id} type="button" {...attributes} disabled={disabled} onClick={() => onChoose(zone.id)}>{contents}</button>
          : <div key={zone.id} {...attributes}>{contents}</div>;
      })}
    </div>
  );
}

export function WardrobePreview({ zones }) {
  return (
    <div className="clothes-wardrobe-preview">
      <WardrobeBoard zones={zones} placed={Object.entries(WARDROBE_LOCAL_GROUPS)
        .filter(([zone]) => !zones || zones.includes(zone))
        .flatMap(([zone, photos]) => photos.slice(0, zone === "drawer" ? 2 : 1))} />
    </div>
  );
}

export function WardrobeCompleted({ task, topicId, disabled, onFinish }) {
  const { t } = useUiTranslation();
  return (
    <div className="clothes-wardrobe-layout clothes-wardrobe-layout--completed">
      <div className="clothes-wardrobe-completion">
        <span className="clothes-wardrobe-completion__badge" aria-hidden="true">🏆</span>
        <strong role="status">{t("session.wardrobeDone")}</strong>
        <Button disabled={disabled} onClick={onFinish}>{t("common.done")}</Button>
      </div>
      <WardrobeBoard placed={[...task.placed, task.photo]} topicId={topicId} zones={task.zones} />
    </div>
  );
}

export function WardrobeItem({ task, topicId, chosen, disabled, getMark, onChoose, controls }) {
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
    const landing = receiver?.querySelector(intoDrawer ? ".clothes-drawer__cavity" : "[data-arriving]");
    if (!landing) return;
    const rect = landing.getBoundingClientRect();
    const dx = rect.x + rect.width / 2 - flight.x;
    const dy = rect.y + rect.height * (intoDrawer ? 0.72 : 0.5) - flight.y;
    const scale = Math.min(0.94, rect.width / flight.size, rect.height * (intoDrawer ? 0.62 : 1) / flight.size);
    const arc = Math.min(34, Math.hypot(dx, dy) * 0.14);
    const position = (x, y, size) => `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(${size})`;
    const animation = flyingItem.current.animate([
      { transform: position(0, 0, 1), opacity: 1 },
      { transform: position(dx * 0.52, dy * 0.52 - arc, (1 + scale) / 2), opacity: 1, offset: 0.55 },
      { transform: position(dx * 0.9, dy * 0.9 - arc * 0.2, scale * 1.12), opacity: 1, offset: 0.84 },
      { transform: position(dx, dy, scale), opacity: 0 },
    ], {
      delay: intoDrawer ? 145 : 0,
      duration: intoDrawer ? 505 : 420,
      easing: "cubic-bezier(.27,.58,.35,1)",
      fill: "both",
    });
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

  return (
    <div className="clothes-wardrobe-layout">
      <div className="clothes-wardrobe-tray">
        <div
          className="clothes-sort__photo clothes-wardrobe-tray__photo" ref={tray}
          onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag}
          onPointerCancel={() => setDrag(null)} onLostPointerCapture={() => setDrag(null)}
          data-dragging={!!drag || undefined} data-placed={chosen || undefined}
        >
          <GarmentPhoto photo={task.photo} topicId={topicId} />
        </div>
        {controls}
      </div>
      <div ref={board}>
        <WardrobeBoard
          placed={chosen ? [...task.placed, task.photo] : task.placed}
          topicId={topicId} getMark={getMark} disabled={disabled} zones={task.zones}
          hoverZone={drag?.zone} onChoose={chooseZone} arriving={arriving}
        />
      </div>
      {arriving && (
        <div ref={flyingItem} className="clothes-wardrobe-flight" data-garment={flight.zone === "rail" ? task.photo.id : undefined}
          style={{ left: flight.x, top: flight.y, width: flight.size }} aria-hidden="true">
          <img src={flight.source} alt="" draggable={false} />
        </div>
      )}
      {drag && !disabled && (
        <div className="clothes-wardrobe-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          <GarmentPhoto photo={task.photo} topicId={topicId} decorative />
        </div>
      )}
    </div>
  );
}
