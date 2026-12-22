import { useRef, useState } from "react";
import { api } from "@/core/api";
import AuthenticatedImage from "@/shared/components/AuthenticatedImage";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";
import { localeFor } from "@/shared/i18n/uiLanguage.js";
import { accountKv } from "@/topics/accountKv";
import { addCalendarDays, getLocalDateKey } from "@/topics/renderers/daily_orientation/timeUtils";
import { useSharedPlanChanges } from "@/topics/renderers/daily_orientation/planChanges.js";
import { PHOTO_ACCEPT, PhotoPrepareError, squarePhotoDataUrl } from "@/shared/utils/squarePhoto";
import {
  FREQUENT_EMOJI,
  PLAN_DAYPARTS,
  PLAN_WEEK_ORDER,
  collectPlanItems,
  firstEmoji,
  moveItem,
  parsePlanPhotos,
  parseWeekItems,
  planItemKey,
  serializePlanPhotos,
  serializeWeekItems,
  setItemIconEverywhere,
  sortByDaypart,
  setAddedOnce,
  setOff,
  suggestEmoji,
  upcomingWeekdayDates,
} from "@/topics/renderers/daily_orientation/weekPlan.js";

// The weekly plan as rows of the day's big events (owner, 2026-11-23): what
// the wall screen's «План на день» shows. Tap «+» to add an event (one of the
// adult's own, or a new one with a picture they pick), tap an event to move it,
// change its picture (in every day at once) or remove it. An empty day can be
// filled «Как в …» from the nearest filled day before it.
//
// A picture is an emoji, a photo or nothing -- the adult chooses (owner,
// 2026-11-23). A photo belongs to the item like its emoji does, and the emoji
// is kept underneath as the picture wherever the photo can't be shown.
//
// Once or every week, like an alarm clock (owner, 2026-12-21): «Убрать» asks
// «Только 22 декабря / Другие дни… / Из всех недель», and «+» adds «Каждую
// неделю / Только 24 декабря / Другие дни…». A one-off change lives in the
// shared per-date changes (planChanges.js, the same the wall's pencil and
// «Изменения на сегодня и завтра» use), shows on the event itself («не будет
// 29 дек», «только 24 дек») and goes away by itself once its date has passed.
// Mockup: docs/mockups/daily-orientation-2026-12-21/plan-once-or-series.html.

const WEEKEND = new Set([6, 0]);
const PHOTO_MAX_SIZE = 768;
const PHOTO_JPEG_QUALITY = 0.85;

// Unlike My People, no offline data-URL fallback: the plan travels in the
// topic's settings, and a whole photo inside them would bloat every sync.
async function uploadPhoto(file) {
  const dataUrl = await squarePhotoDataUrl(file, { maxSize: PHOTO_MAX_SIZE, quality: PHOTO_JPEG_QUALITY });
  const { url } = await api.post("/photos", { dataUrl });
  if (typeof url !== "string" || !url.startsWith("/api/photos/")) throw new Error("upload failed");
  return url;
}

function ItemPicture({ item, photo }) {
  if (photo) return <AuthenticatedImage className="dos-plan__chip-photo" src={photo} alt="" />;
  return item.icon ? <span className="dos-plan__chip-icon" aria-hidden="true">{item.icon}</span> : null;
}

function PicturePicker({ word, value, photo, onChange, onPhoto }) {
  const { t } = useUiTranslation();
  const [showAll, setShowAll] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef(null);
  const suggested = suggestEmoji(word);
  const choice = (emoji) => {
    const on = !photo && emoji === value;
    return (
      <button
        key={emoji}
        type="button"
        className={`dos-plan__emoji${on ? " dos-plan__emoji--on" : ""}`}
        aria-pressed={on}
        onClick={() => onChange(on ? null : emoji)}
      >
        {emoji}
      </button>
    );
  };

  async function pickPhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      onPhoto(await uploadPhoto(file));
    } catch (failure) {
      setError(failure instanceof PhotoPrepareError ? failure.message : t("dailyPlan.photoFailed"));
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="dos-plan__picker">
      {photo && (
        <div className="dos-plan__photo-row">
          <AuthenticatedImage className="dos-plan__photo" src={photo} alt="" />
          <button type="button" className="dos-plan__link" onClick={() => onPhoto(null)}>{t("dailyPlan.removePhoto")}</button>
        </div>
      )}
      {suggested.length > 0 && (
        <div className="dos-plan__emoji-row" role="group" aria-label={t("dailyPlan.suggested")}>
          {suggested.map(choice)}
        </div>
      )}
      <div className="dos-plan__picker-actions">
        <button type="button" className="dos-plan__link" disabled={uploading} onClick={() => fileRef.current?.click()}>
          {uploading ? t("dailyPlan.uploading") : `📷 ${t("dailyPlan.photo")}`}
        </button>
        <button type="button" className="dos-plan__link" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
          {t("dailyPlan.morePictures")}
        </button>
        <button
          type="button"
          className={`dos-plan__link${value || photo ? "" : " dos-plan__link--on"}`}
          aria-pressed={!value && !photo}
          onClick={() => onChange(null)}
        >
          {t("dailyPlan.noPicture")}
        </button>
        <input ref={fileRef} type="file" accept={PHOTO_ACCEPT} hidden onChange={pickPhoto} />
      </div>
      {error && <p className="dos-plan__error" role="alert">{error}</p>}
      {showAll && (
        <>
          <div className="dos-plan__emoji-grid" role="group" aria-label={t("dailyPlan.morePictures")}>
            {FREQUENT_EMOJI.map(choice)}
          </div>
          <input
            className="dos-plan__any"
            type="text"
            aria-label={t("dailyPlan.anyEmoji")}
            placeholder={t("dailyPlan.anyEmoji")}
            value=""
            onChange={(event) => {
              const emoji = firstEmoji(event.target.value);
              if (emoji) onChange(emoji);
            }}
          />
        </>
      )}
    </div>
  );
}

// Утро / день / вечер / ночь: which part of the day an event belongs to
// (owner, 2026-11-24) -- the wall screen lays the day out by it.
function DaypartPicker({ value, onChange, label }) {
  const { t } = useUiTranslation();
  return (
    <div className="dos-plan__dayparts" role="radiogroup" aria-label={label}>
      {PLAN_DAYPARTS.map((part) => (
        <button
          key={part}
          type="button"
          role="radio"
          aria-checked={value === part}
          className={`dos-plan__daypart dos-plan__daypart--${part}${value === part ? " dos-plan__daypart--on" : ""}`}
          onClick={() => onChange(part)}
        >
          {t(`dailyDay.part.${part}`)}
        </button>
      ))}
    </div>
  );
}

// The next few such weekdays to pick from: «Другие дни…».
function DateToggles({ dates, isOn, onToggle, onMark, label }) {
  const { t, language } = useUiTranslation();
  const long = new Intl.DateTimeFormat(localeFor(language), { day: "numeric", month: "long" });
  return (
    <div className="dos-plan__dates" role="group" aria-label={label}>
      {dates.map((date) => {
        const on = isOn(date);
        return (
          <button
            key={getLocalDateKey(date)}
            type="button"
            aria-pressed={on}
            className={`dos-plan__date${on ? " dos-plan__date--on" : ""}`}
            onClick={() => onToggle(date, !on)}
          >
            {long.format(date)}
            <small>{on ? onMark : relativeDay(date, t)}</small>
          </button>
        );
      })}
    </div>
  );
}

function relativeDay(date, t) {
  const today = new Date();
  const key = getLocalDateKey(date);
  if (key === getLocalDateKey(today)) return t("dailyToday.today").toLowerCase();
  if (key === getLocalDateKey(addCalendarDays(today, 1))) return t("dailyToday.tomorrow").toLowerCase();
  return "";
}

function AddPanel({ dayItems, ownItems, photos, dates, canOnce, onAdd, onClose }) {
  const { t } = useUiTranslation();
  const [text, setText] = useState("");
  const [icon, setIcon] = useState(null);
  const [iconTouched, setIconTouched] = useState(false);
  const [photo, setPhoto] = useState(null);
  // «Каждую неделю» by default: this is the weekly plan; a one-off is a
  // deliberate switch (owner, 2026-12-21).
  const [often, setOften] = useState("week");
  const [picked, setPicked] = useState(() => (dates[0] ? [getLocalDateKey(dates[0])] : []));
  // New events go after the day's last waking part by default.
  const [daypart, setDaypart] = useState(() => [...dayItems].reverse().find((item) => item.daypart !== "night")?.daypart ?? "morning");
  const used = new Set(dayItems.map(planItemKey));
  const available = ownItems.filter((item) => !used.has(planItemKey(item)));
  // Until the adult picks, the first suggestion for the word is pre-selected:
  // most words then need no extra tap.
  const shownIcon = iconTouched ? icon : suggestEmoji(text)[0] ?? null;
  const known = ownItems.find((item) => planItemKey(item) === planItemKey({ text }));
  const onceDates = often === "once" ? dates.slice(0, 1) : often === "dates" ? dates.filter((date) => picked.includes(getLocalDateKey(date))) : null;
  const short = useShortDate();

  function add(item, itemPhoto) {
    if (onceDates && !onceDates.length) return;
    onAdd(item, itemPhoto, onceDates);
  }

  function submit(event) {
    event.preventDefault();
    if (!text.trim()) return;
    add(known ? { ...known, daypart } : { icon: shownIcon, text: text.trim(), daypart }, known ? null : photo);
    setText("");
    setIcon(null);
    setIconTouched(false);
    setPhoto(null);
  }

  const previewPhoto = known ? photos[planItemKey(known)] : photo;
  return (
    <div className="dos-plan__panel">
      {canOnce && dates.length > 0 && (
        <div className="dos-plan__group">
          <div className="dos-plan__often" role="radiogroup" aria-label={t("dailyPlan.howOften")}>
            {[
              ["week", t("dailyPlan.everyWeek")],
              ["once", t("dailyPlan.onlyOn", { date: short(dates[0]) })],
              ["dates", t("dailyPlan.otherDays")],
            ].map(([id, label]) => (
              <button key={id} type="button" role="radio" aria-checked={often === id} className={often === id ? "is-on" : ""} onClick={() => setOften(id)}>
                {label}
              </button>
            ))}
          </div>
          {often === "dates" ? (
            <DateToggles
              dates={dates}
              label={t("dailyPlan.otherDays")}
              onMark={t("dailyPlan.onceMark")}
              isOn={(date) => picked.includes(getLocalDateKey(date))}
              onToggle={(date, on) => {
                const key = getLocalDateKey(date);
                setPicked((list) => (on ? [...list, key] : list.filter((other) => other !== key)));
              }}
            />
          ) : (
            <p className="dos-plan__often-hint">
              {onceDates ? t("dailyPlan.onceHint", { date: short(onceDates[0]) }) : t("dailyPlan.weekHint")}
            </p>
          )}
        </div>
      )}
      <div className="dos-plan__group">
        <p className="dos-plan__label">{t("dailyPlan.when")}</p>
        <DaypartPicker value={daypart} onChange={setDaypart} label={t("dailyPlan.when")} />
      </div>
      {available.length > 0 && (
        <div className="dos-plan__group">
          <p className="dos-plan__label">{t("dailyPlan.yours")}</p>
          <div className="dos-plan__chips">
            {available.map((item) => (
              <button key={planItemKey(item)} type="button" className="dos-plan__chip dos-plan__chip--own" onClick={() => add({ ...item, daypart }, null)}>
                <ItemPicture item={item} photo={photos[planItemKey(item)]} />
                {item.text}
              </button>
            ))}
          </div>
        </div>
      )}
      <form className="dos-plan__group" onSubmit={submit}>
        <label className="dos-plan__label" htmlFor="dos-plan-new">{t("dailyPlan.newItem")}</label>
        <div className="dos-plan__new">
          <span className="dos-plan__preview" aria-hidden="true">
            {previewPhoto ? <AuthenticatedImage src={previewPhoto} alt="" /> : (known?.icon ?? shownIcon) || "·"}
          </span>
          <input
            id="dos-plan-new"
            className="dos-plan__input"
            type="text"
            value={text}
            maxLength={30}
            placeholder={t("dailyPlan.newPlaceholder")}
            onChange={(event) => setText(event.target.value.replaceAll(",", " "))}
          />
          <button type="submit" className="dos-plan__add-btn" disabled={!text.trim()}>{t("dailyPlan.addButton")}</button>
        </div>
        {text.trim() && !known && (
          <PicturePicker
            word={text}
            value={shownIcon}
            photo={photo}
            onChange={(next) => { setIcon(next); setIconTouched(true); setPhoto(null); }}
            onPhoto={setPhoto}
          />
        )}
      </form>
      <button type="button" className="dos-plan__done" onClick={onClose}>{t("dailyPlan.done")}</button>
    </div>
  );
}

// «22 дек.» -- the short form on an event and in the switch.
function useShortDate() {
  const { language } = useUiTranslation();
  const format = new Intl.DateTimeFormat(localeFor(language), { day: "numeric", month: "short" });
  return (date) => format.format(date);
}

// «Убрать» -- only the nearest time, some of the next ones, or every week.
function RemovePanel({ item, dates, offOn, onOnly, onToggleDate, onAllWeeks, onClose }) {
  const { t, language } = useUiTranslation();
  const [other, setOther] = useState(false);
  const long = new Intl.DateTimeFormat(localeFor(language), { day: "numeric", month: "long" });
  const first = getLocalDateKey(dates[0]) === getLocalDateKey(new Date()) ? t("dailyToday.today").toLowerCase() : long.format(dates[0]);
  return (
    <div className="dos-plan__panel dos-plan__remove-panel">
      <p className="dos-plan__label">{t("dailyPlan.removeTitle", { text: item.text })}</p>
      <button type="button" className="dos-plan__choice dos-plan__choice--main" onClick={onOnly}>
        {t("dailyPlan.onlyOn", { date: first })}
        <small>{t("dailyPlan.onlyOnHint")}</small>
      </button>
      <button type="button" className="dos-plan__choice" aria-expanded={other} onClick={() => setOther(!other)}>
        {t("dailyPlan.otherDays")}
        <small>{t("dailyPlan.otherDaysHint")}</small>
      </button>
      {other && (
        <>
          <DateToggles dates={dates} label={t("dailyPlan.otherDays")} onMark={t("dailyPlan.offMark")} isOn={offOn} onToggle={onToggleDate} />
          <button type="button" className="dos-plan__done" onClick={onClose}>{t("dailyPlan.done")}</button>
        </>
      )}
      <button type="button" className="dos-plan__choice dos-plan__choice--danger" onClick={onAllWeeks}>
        {t("dailyPlan.allWeeks")}
        <small>{t("dailyPlan.allWeeksHint")}</small>
      </button>
      <button type="button" className="dos-plan__link dos-plan__panel-cancel" onClick={onClose}>{t("dailyPlan.cancel")}</button>
    </div>
  );
}

export default function WeekPlanEditor({ weeklyPlan, planPhotos, onChange, student = null, kv = accountKv }) {
  const { t } = useUiTranslation();
  const short = useShortDate();
  const today = new Date();
  const { changesFor, updateChanges } = useSharedPlanChanges({
    accountKv: kv,
    studentId: student?.id,
    oldestKey: getLocalDateKey(addCalendarDays(today, -1)),
  });
  // One-off changes need the shared document, so a student.
  const canOnce = Boolean(student?.id);
  const week = parseWeekItems(weeklyPlan ?? "");
  const photos = parsePlanPhotos(planPhotos);
  const ownItems = collectPlanItems(week, PLAN_WEEK_ORDER);
  // The tapped event -- { day, index } for a weekly one, { day, onceKey } for
  // a one-off; the day whose «+» panel is open; the item whose picture is
  // being changed (by key); whether the «Убрать» question is open.
  const [selected, setSelected] = useState(null);
  const [addingDay, setAddingDay] = useState(null);
  const [pictureKey, setPictureKey] = useState(null);
  const [removing, setRemoving] = useState(false);

  function save(nextWeek, nextPhotos = photos) {
    onChange({ weeklyPlan: serializeWeekItems(nextWeek), planPhotos: serializePlanPhotos(nextPhotos, nextWeek) });
  }
  function setDay(day, items, nextPhotos) {
    save({ ...week, [day]: items }, nextPhotos);
  }
  function select(next) {
    setAddingDay(null);
    setPictureKey(null);
    setRemoving(false);
    setSelected(next);
  }
  const isOff = (date, key) => (changesFor(getLocalDateKey(date)).off ?? []).includes(key);
  const setOffOn = (date, key, off) => updateChanges(getLocalDateKey(date), (changes) => setOff(changes, key, off));
  const setOnceOn = (date, item, on) => updateChanges(getLocalDateKey(date), (changes) => setAddedOnce(changes, item, on));

  function copySource(day) {
    const start = PLAN_WEEK_ORDER.indexOf(day);
    for (let step = 1; step < PLAN_WEEK_ORDER.length; step++) {
      const other = PLAN_WEEK_ORDER[(start - step + PLAN_WEEK_ORDER.length) % PLAN_WEEK_ORDER.length];
      if (week[other].length) return other;
    }
    return null;
  }

  // The day's one-offs over its next dates, one chip per event.
  function onceItemsOf(day, items, dates) {
    if (!canOnce) return [];
    const weekly = new Set(items.map(planItemKey));
    const found = [];
    for (const date of dates) {
      const changes = changesFor(getLocalDateKey(date));
      for (const item of changes.added ?? []) {
        const key = planItemKey(item);
        if (weekly.has(key) || (changes.off ?? []).includes(key)) continue;
        let entry = found.find((other) => other.key === key);
        if (!entry) found.push(entry = { key, item, dates: [] });
        entry.dates.push(date);
      }
    }
    return found;
  }

  return (
    <section className="dos-section" aria-labelledby="dos-week-title">
      <header className="dos-section__head">
        <h2 className="dos-section__title" id="dos-week-title">{t("dailyPlan.title")}</h2>
        <p className="dos-section__hint">{t("dailyPlan.hint")}</p>
      </header>

      <div className="dos-card dos-plan">
        {PLAN_WEEK_ORDER.map((day) => {
          const items = week[day];
          const dates = upcomingWeekdayDates(today, day);
          const onceItems = onceItemsOf(day, items, dates);
          const source = items.length ? null : copySource(day);
          const sel = selected?.day === day && selected.index !== undefined ? selected.index : null;
          const selItem = sel !== null ? items[sel] : null;
          const selKey = selItem ? planItemKey(selItem) : null;
          const selOnce = selected?.day === day && selected.onceKey ? onceItems.find((entry) => entry.key === selected.onceKey) ?? null : null;
          const offDatesOf = (key) => (canOnce ? dates.filter((date) => isOff(date, key)) : []);
          const selOff = selKey ? offDatesOf(selKey) : [];
          return (
            <div key={day} className={`dos-plan__day${WEEKEND.has(day) ? " dos-plan__day--weekend" : ""}`}>
              <div className="dos-plan__head">
                <span className="dos-plan__name">{t(`dailyPlan.day.${day}`)}</span>
                {source !== null && (
                  <button type="button" className="dos-plan__copy" onClick={() => setDay(day, week[source].map((item) => ({ ...item })))}>
                    {t("dailyPlan.copyFrom", { day: t(`dailyPlan.dayAcc.${source}`) })}
                  </button>
                )}
              </div>
              <ol className="dos-plan__items">
                {items.map((item, index) => {
                  const off = offDatesOf(planItemKey(item));
                  return (
                    <li key={`${index}-${planItemKey(item)}`} className="dos-plan__slot">
                      <button
                        type="button"
                        className={`dos-plan__chip${sel === index ? " dos-plan__chip--on" : ""}${off.length ? " dos-plan__chip--off" : ""}`}
                        aria-pressed={sel === index}
                        aria-label={t("dailyPlan.edit", { text: item.text || item.icon })}
                        onClick={() => select(sel === index ? null : { day, index })}
                      >
                        <span className={`dos-plan__chip-part dos-plan__daypart--${item.daypart}`}>{t(`dailyDay.part.${item.daypart}`)}</span>
                        <ItemPicture item={item} photo={photos[planItemKey(item)]} />
                        <span className="dos-plan__chip-text">
                          <span className="dos-plan__chip-name">{item.text}</span>
                          {off.length > 0 && <span className="dos-plan__chip-note">{t("dailyPlan.offNote", { dates: off.map(short).join(", ") })}</span>}
                        </span>
                      </button>
                    </li>
                  );
                })}
                {onceItems.map((entry) => (
                  <li key={`once-${entry.key}`} className="dos-plan__slot">
                    <button
                      type="button"
                      className={`dos-plan__chip dos-plan__chip--once${selected?.onceKey === entry.key && selected.day === day ? " dos-plan__chip--on" : ""}`}
                      aria-pressed={selected?.onceKey === entry.key && selected.day === day}
                      aria-label={t("dailyPlan.edit", { text: entry.item.text || entry.item.icon })}
                      onClick={() => select(selOnce?.key === entry.key ? null : { day, onceKey: entry.key })}
                    >
                      <ItemPicture item={entry.item} photo={photos[entry.key] ?? entry.item.photo ?? null} />
                      <span className="dos-plan__chip-text">
                        <span className="dos-plan__chip-name">{entry.item.text}</span>
                        <span className="dos-plan__chip-note">{t("dailyPlan.onceNote", { dates: entry.dates.map(short).join(", ") })}</span>
                      </span>
                    </button>
                  </li>
                ))}
                <li className="dos-plan__slot dos-plan__slot--plus">
                  <button
                    type="button"
                    className={`dos-plan__plus${addingDay === day ? " dos-plan__plus--on" : ""}`}
                    aria-label={t("dailyPlan.addTo", { day: t(`dailyPlan.day.${day}`) })}
                    aria-expanded={addingDay === day}
                    onClick={() => { const open = addingDay === day; select(null); setAddingDay(open ? null : day); }}
                  >
                    +
                  </button>
                </li>
              </ol>
              {selItem && (
                <div className="dos-plan__actions">
                  <button type="button" disabled={sel === 0 || items[sel - 1].daypart !== selItem.daypart} onClick={() => { setDay(day, moveItem(items, sel, -1)); setSelected({ day, index: sel - 1 }); }}>
                    {t("dailyPlan.earlier")}
                  </button>
                  <button type="button" disabled={sel === items.length - 1 || items[sel + 1].daypart !== selItem.daypart} onClick={() => { setDay(day, moveItem(items, sel, 1)); setSelected({ day, index: sel + 1 }); }}>
                    {t("dailyPlan.later")}
                  </button>
                  <button type="button" aria-expanded={pictureKey === selKey} onClick={() => { setRemoving(false); setPictureKey(pictureKey === selKey ? null : selKey); }}>
                    {t("dailyPlan.picture")}
                  </button>
                  <button
                    type="button"
                    className="dos-plan__remove"
                    aria-expanded={canOnce ? removing : undefined}
                    onClick={() => {
                      if (!canOnce) { setDay(day, items.filter((_, i) => i !== sel)); select(null); return; }
                      setPictureKey(null);
                      setRemoving(!removing);
                    }}
                  >
                    {t("dailyPlan.remove")}
                  </button>
                </div>
              )}
              {selItem && selOff.length > 0 && !removing && (
                <div className="dos-plan__returns">
                  {selOff.map((date) => (
                    <button key={getLocalDateKey(date)} type="button" className="dos-plan__cancel dos-plan__cancel--on" onClick={() => setOffOn(date, selKey, false)}>
                      {t("dailyPlan.uncancelOn", { date: short(date) })}
                    </button>
                  ))}
                </div>
              )}
              {selItem && removing && (
                <RemovePanel
                  item={selItem}
                  dates={dates}
                  offOn={(date) => isOff(date, selKey)}
                  onOnly={() => { setOffOn(dates[0], selKey, true); select(null); }}
                  onToggleDate={(date, on) => setOffOn(date, selKey, on)}
                  onAllWeeks={() => { setDay(day, items.filter((_, i) => i !== sel)); select(null); }}
                  onClose={() => select(null)}
                />
              )}
              {selItem && !removing && (
                <DaypartPicker
                  value={selItem.daypart}
                  label={t("dailyPlan.when")}
                  onChange={(part) => {
                    const next = sortByDaypart(items.map((item, i) => (i === sel ? { ...item, daypart: part } : item)));
                    setDay(day, next);
                    setSelected({ day, index: next.findIndex((item) => planItemKey(item) === selKey) });
                  }}
                />
              )}
              {selItem && pictureKey === selKey && (
                <div className="dos-plan__panel">
                  <p className="dos-plan__label">{t("dailyPlan.pictureFor", { text: selItem.text })}</p>
                  <PicturePicker
                    word={selItem.text}
                    value={selItem.icon}
                    photo={photos[selKey] ?? null}
                    onChange={(icon) => {
                      const nextPhotos = { ...photos };
                      delete nextPhotos[selKey];
                      save(setItemIconEverywhere(week, selKey, icon), nextPhotos);
                    }}
                    onPhoto={(url) => {
                      const nextPhotos = { ...photos };
                      if (url) nextPhotos[selKey] = url;
                      else delete nextPhotos[selKey];
                      save(week, nextPhotos);
                    }}
                  />
                </div>
              )}
              {selOnce && (
                <div className="dos-plan__panel">
                  <p className="dos-plan__label">{t("dailyPlan.onceTitle", { text: selOnce.item.text })}</p>
                  <DateToggles
                    dates={dates}
                    label={t("dailyPlan.onceTitle", { text: selOnce.item.text })}
                    onMark={t("dailyPlan.onceMark")}
                    isOn={(date) => selOnce.dates.some((other) => getLocalDateKey(other) === getLocalDateKey(date))}
                    onToggle={(date, on) => setOnceOn(date, selOnce.item, on)}
                  />
                  <div className="dos-plan__actions">
                    <button
                      type="button"
                      onClick={() => {
                        const { photo, ...item } = selOnce.item;
                        for (const date of selOnce.dates) setOnceOn(date, selOnce.item, false);
                        setDay(day, sortByDaypart([...items, { icon: item.icon ?? null, text: item.text, daypart: item.daypart ?? "day" }]), photo ? { ...photos, [selOnce.key]: photo } : photos);
                        select(null);
                      }}
                    >
                      {t("dailyPlan.makeWeekly")}
                    </button>
                    <button
                      type="button"
                      className="dos-plan__remove"
                      onClick={() => { for (const date of selOnce.dates) setOnceOn(date, selOnce.item, false); select(null); }}
                    >
                      {t("dailyPlan.remove")}
                    </button>
                  </div>
                  <button type="button" className="dos-plan__done" onClick={() => select(null)}>{t("dailyPlan.done")}</button>
                </div>
              )}
              {addingDay === day && (
                <AddPanel
                  dayItems={items}
                  ownItems={ownItems}
                  photos={photos}
                  dates={dates}
                  canOnce={canOnce}
                  onAdd={(item, photo, onceDates) => {
                    if (onceDates) {
                      const once = { icon: item.icon ?? null, text: item.text, daypart: item.daypart, ...(photo ? { photo } : {}) };
                      for (const date of onceDates) setOnceOn(date, once, true);
                      return;
                    }
                    setDay(day, [...items, item], photo ? { ...photos, [planItemKey(item)]: photo } : photos);
                  }}
                  onClose={() => setAddingDay(null)}
                />
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
