import { VerseShelf } from "@/topics/renderers/reading/Verses";
import VersePicture from "@/topics/renderers/reading/VersePicture";
import { ProductsKitchenPreview } from "@/topics/renderers/products/ProductsTask";
import { isKitchenMode, productLanguage } from "@/topics/renderers/products/modes";
import { WardrobePreview } from "@/topics/renderers/clothes_sort/WardrobeBoard";
import { CLOTHES_SORT, getSortVariant, isWardrobeVariant, wardrobeZoneIds } from "@/topics/renderers/clothes_sort/mode";
import { loadTopicFileUrl } from '@/shared/hooks/useTopicFile';
import DrawingCover from '@/topics/renderers/drawing/DrawingCover';
import { FIGURE_GRID_ID, FIGURE_GRID_MODE, normalizeFigureGrid } from '@/topics/renderers/drawing/figureGrid.js';
import { effectiveRewardSettings } from "../../../shared/reward-policy.mjs";
import VideoPrizeCard from "@/features/rewards/VideoPrizeCard.jsx";
import { topicLanguageForStudent, requestTopicLanguage } from "@/features/topics/topicLanguageChoice.js";
import { availableContentLanguages, initialContentLanguage } from "../../../shared/topic-language-contract.mjs";
import { setupText, setupLabels, setupInfo } from "@/shared/i18n/setupText.js";
import { getInterfaceTopicTitle } from "@/shared/i18n/topicTitles.js";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";
import { translateUi as tr } from "@/shared/i18n/uiLanguage.js";
import { uiLanguageDefault } from "./computeDefaultParams";
import { useState, useEffect, useMemo, useRef } from "react";
import { myPeopleModeReadiness, openMyPeopleSettings } from "@/features/myPeople/myPeopleReadiness";
import { useTimer } from "@/features/timer/TimerContext";
import { useAppStore } from "@/core/store";
import { persistStudentTopicLink } from "@/core/linkUtils";
import Button from "@/shared/components/Button";
import Modal from "@/shared/components/Modal";
import PinGateModal from "@/shared/components/PinGateModal";
import { getDb, kv } from "@/core/db";
import { api } from "@/core/api";
import { getRecipeSettings, saveRecipeSettings, getRecipeOptionSelections, saveRecipeOptionSelections } from "@/core/groupStore";
import OptionsPicker from "@/shared/components/OptionsPicker";
import ModeMethodology from "@/shared/components/ModeMethodology";
import { getModeGoal } from "@/shared/utils/methodology";
import ConceptDot from "@/shared/components/ConceptDot";
import { isGridDrawingMode } from "./gridDrawingModes";
import { GRAPHIC_MATRIX_MODE } from "./graphicMatrix/model.js";
import { isFingerDrawingMode } from "./sessionEngine";
import { deriveConcepts, getConceptCards, getFigureFilter, readModeParams, readModeSelectedConceptIds, sessionEndsOnItsOwn, withFigureFilter, writeModeParams } from "@/shared/utils/topicUtils";
import { getTopicTitle, getInitials } from "@/shared/utils/format";
import { computeConceptLevel } from "@/features/session/useConceptProgress";
import { COMPARISON_LEVELS, DOT_LAYOUT_VIEWS, ENOUGH_OPTIONS, normalizeEnoughOption, PLACE_VALUE_MODE_IDS, REAL_LIFE_PHRASES, TEST_RANGES, VISUAL_MODES, visualModeLevel } from "@/topics/renderers/comparison/engine";
import { DOT_LAYOUTS } from "@/topics/renderers/comparison/dotLayout.js";
import { BackArrowIcon, ChevronRightIcon } from "@/shared/components/ArrowIcons";
import { useTopicUiPreview } from "@/core/topicUiPreview";
import LevelsParam from "./LevelsParam.jsx";
import TaskPreview, { hasTaskPreview } from "./TaskPreview.jsx";

// tablet layout (the left info column shows from 768px, styles.css) — where «Как выглядит задача» goes
function useWideSetup() {
  const query = "(min-width: 768px)";
  const [wide, setWide] = useState(() => typeof window !== "undefined" && window.matchMedia?.(query).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return undefined;
    const on = () => setWide(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return wide;
}
import { MIN_FIGURES_FOR_REWARD, hasMinimumFigureSelection, requiredFigureSelectionCount } from "./figureSelection";
import InstructionParamsContent from "@/features/reading/InstructionParamsContent";
import SafeCodeParamsContent from "@/features/reading/SafeCodeParamsContent";
import MicroReadingSetup, { FormsSetup } from "@/features/reading/MicroReadingSetup";
import MicroStoryShelf from "@/features/reading/MicroStoryShelf";
import StoveHeatModal from "@/shared/components/StoveHeatModal";
import { GLOBAL_MAX_PORTIONS, scalePortionQty } from "@/features/planner/recipeParser.js";
import { getBuiltinRecipeRawText } from "@/topics/builtinRecipesTopic.js";
import { extractAdjustableTemplates, computeAdjustableDefault, formatCompact, stepPortionsMultiplier, formatPortionsPhrase } from "@/topics/renderers/reading/parseRecipeTxt.js";
import LettersCaseParams from "@/handwriting/letters/LettersCaseParams";
import { LetterGlyphProvider } from "@/handwriting/letters/LetterGlyph";
import SymmetryDrawPrintParams from "@/features/session/SymmetryDrawPrintParams";
import { sessionSettingsChanged, clearActiveSessionSnapshot as clearPersistedActiveSessionSnapshot } from "@/features/session/activeSession";
import { shouldRequestSessionStartPin } from "@/features/session/sessionStartGate";
import { getFigureDifficultyRecommendation } from "@/features/session/figureDifficultyProgress";
import { getSelectedReadingStories, mergeStoryQuizText, validateStoryQuizText } from "@/topics/renderers/reading/storyQuiz";
import DrawingColoringSlider from "./DrawingColoringSlider.jsx";
import FigureGridSettings from "./FigureGridSettings.jsx";
import DailyOrientationSettings from "@/features/session/DailyOrientationSettings";
import { allowedEnumValues, applyParamLimits } from "@/topics/paramLimits";
import { normalizeNumberPathParams, numberPathBoardSizes, numberPathMinForBoard, numberPathRewardPerCard } from "@/topics/renderers/math_houses/numberPathConfig.js";
import ColumnOperandsParam from "./ColumnOperandsParam.jsx";
import DictationNumbersParam from "./DictationNumbersParam.jsx";
import DictationStoriesParam from "./DictationStoriesParam.jsx";
import TopicLinkScreen from "./TopicLinkScreen.jsx";
import { regroupActions, regroupAnyOn, resolveOperands, resolveRegroup, toggleRegroup } from "@/topics/renderers/column_addition/engine.js";
import { resolveDictationParams } from "@/topics/renderers/addition_subtraction/dictation.js";
import { selectByTags, toggleWord } from "@/shared/utils/tagFilter";

// `showWhen: { key: value }` — or a list of values, any of which shows the setting
// («Перенос» for «+» and «любой»: `{ operation: ["add", "mixed"] }`)
function showWhenMatches(actual, expected) {
  return Array.isArray(expected) ? expected.includes(actual) : actual === expected;
}

// ─── Recipe start (portions only — no group/chef/edit tooling) ───────────────

function RecipeStartParams({ topicId, activeText, student }) {
  const { t: tr } = useUiTranslation();
  const setScreen = useAppStore((s) => s.setScreen);
  const setSessionPortionsOverride = useAppStore((s) => s.setSessionPortionsOverride);
  const setSessionIngredientOverrides = useAppStore((s) => s.setSessionIngredientOverrides);
  const setSessionOptionsOverride = useAppStore((s) => s.setSessionOptionsOverride);
  const { markSessionStart } = useTimer();
  const fixedPortions = activeText.fixedPortions ?? null;
  // Defaults to 1, not the recipe file's "written for N people" portions —
  // that's a fact about the recipe, not a choice the cook has made yet (same
  // reasoning as the menu/catalog ingredient previews). getRecipeSettings
  // below still restores whatever the cook picked last time for this recipe.
  const basePortions = 1;
  const maxPortions = activeText.maxPortions ?? GLOBAL_MAX_PORTIONS;
  const [portions, setPortions] = useState(basePortions);
  const [ingredientOverrides, setIngredientOverrides] = useState({});
  const [stoveModalOpen, setStoveModalOpen] = useState(false);
  const [options, setOptions] = useState({}); // { groupId: string[] } — last cooked-with choice
  const optionGroups = Object.entries(activeText.options ?? {});
  const optionGroupsMeta = activeText.optionGroups ?? {}; // { groupId: { mode, label } }, see builtinRecipesTopic.js

  // A "single" group (exclusive swap, e.g. omelette filling) always needs
  // exactly one selection — default to the first choice when nothing was
  // saved yet, so a cook who never touches the picker still gets a valid,
  // persisted choice instead of an empty/undefined one at session start.
  const effectiveOptions = { ...options };
  for (const [groupId, choices] of optionGroups) {
    if (optionGroupsMeta[groupId]?.mode === "single" && !(effectiveOptions[groupId]?.length)) {
      effectiveOptions[groupId] = choices[0] ? [choices[0].product] : [];
    }
  }

  // Only keys BOTH declared in # adjustable: (for the label) AND actually
  // present as a {key:...} template in the steps (for the number/word
  // forms) get a stepper — adjusting a key with no visible effect on any
  // step would be a dead control. Memoized on the file path only (a stable
  // string) — filtering the small resulting array against the labels object
  // every render is cheap and avoids depending on a `?? {}` object literal
  // that would get a new identity on every render.
  //
  // A key whose adjustable entry names an optionGroup (e.g. omelette milk)
  // only gets a stepper once that group actually has a selection — showing
  // "Молоко" in the ingredient ledger before the cook has even turned milk
  // on would be adjusting something that isn't part of the dish yet.
  const adjustableLabels = activeText.adjustable ?? {};
  const allTemplates = useMemo(
    () => extractAdjustableTemplates(getBuiltinRecipeRawText(activeText.file) ?? ""),
    [activeText.file]
  );
  const adjustableTemplates = allTemplates.filter((t) => {
    const info = adjustableLabels[t.key];
    if (info == null) return false;
    if (info.optionGroup) return (effectiveOptions[info.optionGroup]?.length ?? 0) > 0;
    return true;
  });
  const factor = stepPortionsMultiplier(activeText.portions, fixedPortions, portions);

  useEffect(() => {
    let cancelled = false;
    getRecipeSettings(topicId, activeText.id).then((s) => {
      if (cancelled) return;
      setPortions(s.portions ?? basePortions);
      setIngredientOverrides(s.ingredientOverrides ?? {});
    }).catch(() => {});
    getRecipeOptionSelections(topicId, activeText.id).then((s) => { if (!cancelled) setOptions(s ?? {}); }).catch(() => {});
    return () => { cancelled = true; };
  }, [topicId, activeText.id, basePortions]);

  // Changing the batch size invalidates any manual per-ingredient tweak made
  // for the old size — silently carrying it over would quietly unbalance the
  // dish (e.g. an oil amount hand-tuned for 3 portions surviving a jump to 8).
  function changePortions(next) {
    setPortions(next);
    setIngredientOverrides({});
  }

  function startSession() {
    const finalPortions = fixedPortions || portions;
    setSessionPortionsOverride(finalPortions);
    setSessionIngredientOverrides(ingredientOverrides);
    saveRecipeSettings(topicId, activeText.id, { portions: finalPortions, ingredientOverrides }).catch(() => {});
    setSessionOptionsOverride(effectiveOptions);
    saveRecipeOptionSelections(topicId, activeText.id, effectiveOptions).catch(() => {});
    markSessionStart();
    setScreen("session");
  }

  function renderLedgerRow(t) {
    const info = adjustableLabels[t.key];
    const defaultValue = computeAdjustableDefault(t, factor);
    const value = ingredientOverrides[t.key] ?? defaultValue;
    const increment = t.kind === "additive" ? t.step : 1;
    // Coverage templates have no `base` (they're driven by `divisor` instead) —
    // a whole unit is never optional, so the floor is always 1, not 0.
    const min = t.kind === "coverage" ? 1 : Math.max(0, t.base - increment);
    const isOverridden = ingredientOverrides[t.key] != null;
    return (
      <li className="rp-row" key={t.key}>
        <span className="rp-row-main">
          <span className="rp-row-label">{info.label}</span>
          {isOverridden && (
            <span className="rp-row-note">
              <button
                type="button"
                className="rp-reset-link"
                onClick={() => setIngredientOverrides((prev) => {
                  const next = { ...prev };
                  delete next[t.key];
                  return next;
                })}
              >{tr("setup.revert")}</button>
            </span>
          )}
        </span>
        <span className="rp-row-control">
          <button
            type="button"
            className="rp-spoon-btn"
            disabled={value <= min}
            onClick={() => setIngredientOverrides((prev) => ({ ...prev, [t.key]: Math.max(min, value - increment) }))}
          >−</button>
          <span className="rp-row-value" key={value}>{formatCompact(value, info.unit)}</span>
          <button
            type="button"
            className="rp-spoon-btn"
            disabled={increment === 0}
            onClick={() => setIngredientOverrides((prev) => ({ ...prev, [t.key]: value + increment }))}
          >+</button>
        </span>
      </li>
    );
  }

  const ingredientTemplates = adjustableTemplates.filter((t) => adjustableLabels[t.key]?.group === "ingredient");
  const timeTemplates = adjustableTemplates.filter((t) => adjustableLabels[t.key]?.group === "time");

  // Each option choice (e.g. omelette filling: колбаса/курица/другое мясо)
  // carries its own qty/unit in the recipe file — scaled the same way the
  // flat ingredient ledger above is, so "1 горсть" vs "8 кружочков" shows up
  // next to the right choice instead of silently disappearing (see
  // OptionsPicker.jsx).
  function withQtyLabels(choices, groupId) {
    // A group with its own adjustable ledger stepper (e.g. omelette milk)
    // already shows and controls the real, overridable quantity above —
    // repeating a second, non-overridable number under the picker pill
    // would just go stale the moment the cook nudges the stepper.
    const hasLedgerStepper = Object.values(adjustableLabels).some((info) => info.optionGroup === groupId);
    if (hasLedgerStepper) return choices.map((c) => ({ ...c, qtyLabel: null }));
    return choices.map((c) => ({
      ...c,
      // No qty (e.g. "сколько хочешь" filling amounts, not a measured
      // dose) — the unit column doubles as the free-text label instead.
      qtyLabel: c.qty != null
        ? formatCompact(scalePortionQty(c.qty, c.additiveStep, factor, c.coverDivisor), c.unit)
        : (c.unit ?? null),
    }));
  }

  return (
    <div className="params-layout">
      <div className="params-info-col">
        {student && (
          <div className="params-info-student">
            <div className="params-info-student__avatar">
              {student.photoDataUrl
                ? <img src={student.photoDataUrl} alt={student.name} />
                : getInitials(student.name)
              }
            </div>
            <div className="params-info-student__name">{student.name}</div>
          </div>
        )}
        <div className="params-info-start">
          <Button fullWidth onClick={startSession}>{tr("setup.startCooking")}</Button>
        </div>
      </div>

      <div className="params-settings-col">
        <div className="params-body">
          {fixedPortions ? (
            <div className="param-row">
              <div className="param-label">{tr("setup.portions")}</div>
              <span className="all-texts-portions-fixed">{tr("setup.fixedPortions", { count: fixedPortions })}</span>
            </div>
          ) : (
            <section className="rp-people-hero">
              <div className="rp-people-row">
                {Array.from({ length: maxPortions }, (_, i) => i + 1).map((n) => (
                  <span key={n} className={`rp-person ${n <= portions ? "rp-person--filled" : "rp-person--ghost"}`}>
                    <svg viewBox="0 0 26 32">
                      <path
                        className="rp-fig-body"
                        strokeWidth="1.7"
                        strokeLinejoin="round"
                        d="M9.5,11 Q6,11.5 5,13 Q2,15 2.6,17.2 Q3.4,19.4 6.2,17.6 Q8,16.4 9,15
                           L9,19 Q7.5,20 7,22 L6.4,29 Q6.2,31.4 8.6,31.2 Q10.6,31 10.8,29
                           L11.6,21.5 Q12,20.2 13,20 Q14,20.2 14.4,21.5 L15.2,29
                           Q15.4,31 17.4,31.2 Q19.8,31.4 19.6,29 L19,22 Q18.5,20 17,19
                           L17,15 Q18,16.4 19.8,17.6 Q22.6,19.4 23.4,17.2 Q24,15 21,13
                           Q20,11.5 16.5,11 Q15,10.2 13,10.2 Q11,10.2 9.5,11 Z"
                      />
                      <circle className="rp-fig-head" cx="13" cy="6.6" r="4.6" strokeWidth="1.7" />
                      <g className="rp-fig-eyes" fill="#fffaf0">
                        <circle cx="11.1" cy="6.4" r="0.85" />
                        <circle cx="14.9" cy="6.4" r="0.85" />
                      </g>
                    </svg>
                  </span>
                ))}
              </div>
              <p className="rp-people-phrase">{formatPortionsPhrase(portions)}</p>
              <div className="rp-people-control">
                <button className="rp-dial-btn" onClick={() => changePortions(Math.max(1, portions - 1))} disabled={portions <= 1} aria-label={tr("setup.fewerPortions")}>−</button>
                <span className="rp-people-count" key={portions}>{portions}</span>
                <button className="rp-dial-btn" onClick={() => changePortions(Math.min(maxPortions, portions + 1))} disabled={portions >= maxPortions} aria-label={tr("setup.morePortions")}>+</button>
              </div>
            </section>
          )}
          {ingredientTemplates.length > 0 && (
            <>
              <div className="rp-stitch">
                <svg className="rp-stitch-icon" viewBox="0 0 22 22" aria-hidden="true">
                  <path d="M4 9.5h14a7 6.3 0 0 1-14 0Z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M4.6 8c0-1 .6-1.6 1.2-1.6M17.4 8c0-1-.6-1.6-1.2-1.6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
                <span>{tr("setup.ingredients")}</span>
              </div>
              <ul className="rp-ledger">{ingredientTemplates.map(renderLedgerRow)}</ul>
            </>
          )}
          {timeTemplates.length > 0 && (
            <>
              <div className="rp-stitch">
                <svg className="rp-stitch-icon" viewBox="0 0 22 22" aria-hidden="true">
                  <circle cx="11" cy="12" r="7.4" fill="none" stroke="currentColor" strokeWidth="1.6" />
                  <path d="M11 7.6V12l3.2 2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M8.4 2.6h5.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
                <span>{tr("setup.cookTime")}</span>
              </div>
              <ul className="rp-ledger">{timeTemplates.map(renderLedgerRow)}</ul>
            </>
          )}
          <div className="param-row">
            <div className="param-label">{tr("setup.stoveNumbers")}</div>
            <button
              type="button"
              className="link-btn"
              onClick={() => setStoveModalOpen(true)}
            >{tr("setup.configure")}</button>
          </div>
          {optionGroups.map(([groupId, choices]) => (
            <OptionsPicker
              key={groupId}
              label={optionGroupsMeta[groupId]?.label ?? tr("setup.topping")}
              mode={optionGroupsMeta[groupId]?.mode ?? "multi"}
              choices={withQtyLabels(choices, groupId)}
              selected={effectiveOptions[groupId] ?? []}
              onChange={(next) => setOptions((prev) => ({ ...prev, [groupId]: next }))}
            />
          ))}
        </div>
        <div className="params-start-phone">
          <Button fullWidth onClick={startSession}>{tr("setup.startCooking")}</Button>
        </div>
      </div>

      {stoveModalOpen && <StoveHeatModal onClose={() => setStoveModalOpen(false)} />}
    </div>
  );
}

function ParamLabel({ label, info, onShowInfo }) {
  return (
    <div className="param-label-wrap">
      <span className="param-label">{label}</span>
      {info && (
        <button
          type="button"
          className="param-info-btn"
          aria-label={tr("setup.explain", { label })}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onShowInfo({ title: label, text: info.text, tip: info.tip });
          }}
        >
          i
        </button>
      )}
    </div>
  );
}

function NumberStepper({ label, value, min, max, onChange, info, onShowInfo, disabled = false }) {
  return (
    <div className="param-row">
      <ParamLabel label={label} info={info} onShowInfo={onShowInfo} />
      <div className="param-stepper">
        <button className="stepper-btn" disabled={disabled || value <= min} onClick={() => onChange(value - 1)}>−</button>
        <span className="stepper-value">{value}</span>
        <button className="stepper-btn" disabled={disabled || value >= max} onClick={() => onChange(value + 1)}>+</button>
      </div>
    </div>
  );
}

// `ordered`: the options are steps to take left to right (Монеты → Схема →
// Таблица) — arrows between them, the row on its own line; `hint` — a line under it.
function EnumParam({ label, options, labels, value, onChange, disabledValues, info, onShowInfo, disabled = false, compact = false, ordered = false, hint = "" }) {
  return (
    <div className={`param-row${compact ? " param-row--compact" : ""}${ordered ? " param-row--block" : ""}`}>
      <ParamLabel label={label} info={info} onShowInfo={onShowInfo} />
      <div className={`param-enum-group${ordered ? " param-enum-group--ordered" : ""}`}>
        {options.map((opt, i) => {
          const isDisabled = disabled || (disabledValues?.includes(opt) ?? false);
          return [
            ordered && i > 0 ? <span key={`${opt}-arrow`} className="param-enum-arrow" aria-hidden="true">→</span> : null,
            <button
              key={opt}
              className={`enum-btn${compact ? " enum-btn--compact" : ""} ${value === opt ? "enum-btn--active" : ""}`}
              onClick={() => onChange(opt)}
              disabled={isDisabled}
            >
              {labels?.[opt] ?? opt}
            </button>,
          ];
        })}
      </div>
      {hint ? <div className="param-hint param-hint--ordered">{hint}</div> : null}
    </div>
  );
}

// «Перенос / заём» of «Столбик — Тренажёр» (owner, 2026-11-26): one row — «Перенос» and «Заём» switch
// on and off, «любой» mixes; the button the sign has no use for is off (engine.js toggleRegroup).
function RegroupParam({ label, labels, operation, regroup, onChange, info, onShowInfo }) {
  const actions = regroupActions(operation);
  const anyOn = regroupAnyOn(regroup, operation);
  const pressed = { carry: !anyOn && regroup.carry === "with", borrow: !anyOn && regroup.borrow === "with", any: anyOn };
  return (
    <div className="param-row">
      <ParamLabel label={label} info={info} onShowInfo={onShowInfo} />
      <div className="param-enum-group">
        {["carry", "borrow", "any"].map((b) => (
          <button
            key={b}
            type="button"
            aria-pressed={pressed[b]}
            className={`enum-btn ${pressed[b] ? "enum-btn--active" : ""}`}
            disabled={b !== "any" && !actions.includes(b)}
            onClick={() => onChange(toggleRegroup(regroup, operation, b))}
          >
            {labels?.[b] ?? b}
          </button>
        ))}
      </div>
    </div>
  );
}

// Several values on at once, in one row of buttons («Где звук: Начало · Середина · Конец»,
// owner 2026-11-19). A tap turns a value on or off; the last one stays on.
export function MultiParam({ label, options, labels, value, onChange, info, onShowInfo, disabled = false, hint = "" }) {
  const on = new Set(Array.isArray(value) ? value : []);
  const toggle = (opt) => {
    const next = new Set(on);
    if (next.has(opt)) { if (next.size === 1) return; next.delete(opt); } else next.add(opt);
    onChange(options.filter((o) => next.has(o)));
  };
  return (
    <div className="param-row">
      <ParamLabel label={label} info={info} onShowInfo={onShowInfo} />
      <div className="param-enum-group">
        {options.map((opt) => (
          <button key={opt} type="button" aria-pressed={on.has(opt)} className={`enum-btn ${on.has(opt) ? "enum-btn--active" : ""}`} onClick={() => toggle(opt)} disabled={disabled}>
            {labels?.[opt] ?? opt}
          </button>
        ))}
      </div>
      {hint ? <div className="param-hint param-hint--ordered">{hint}</div> : null}
    </div>
  );
}

function figureCountLabel(count) { return tr("setup.taskCount", { count }); }

function FigureDifficultyParam({
  topicRecord,
  mode,
  params,
  onChange,
  onShowInfo,
  sessions,
  studentId,
  topicId,
  children,
}) {
  const { t: tr } = useUiTranslation();
  const def = mode?.params?.figureDifficulty;
  if (!def) return null;
  const figureFilter = getFigureFilter(params, mode);
  const value = figureFilter.type === "difficulty" ? figureFilter.difficulty : null;
  const labels = setupLabels(def.labels);
  const recommendation = getFigureDifficultyRecommendation(sessions, {
    studentId,
    topicId,
    modeId: mode.id,
    difficulty: value ?? "all",
  });
  return (
    <div className="param-row param-row--block figure-difficulty-param">
      <ParamLabel label={setupText(def.label) || tr("setup.figureDifficulty")} info={setupInfo(def.info)} onShowInfo={onShowInfo} />
      <div className="param-enum-group figure-difficulty-options">
        {def.values.map((option) => {
          const count = getConceptCards(topicRecord, mode, withFigureFilter(params, mode, { type: "difficulty", difficulty: option })).length;
          return (
            <button
              key={option}
              className={`enum-btn figure-difficulty-option ${value === option ? "enum-btn--active" : ""}`}
              onClick={() => onChange((current) => withFigureFilter(current, mode, { type: "difficulty", difficulty: option }))}
            >
              <span>{setupText(labels[option] ?? option)}</span>
              <span className="figure-difficulty-option__count">{figureCountLabel(count)}</span>
            </button>
          );
        })}
        {children}
      </div>
      {recommendation && figureFilter.type === "difficulty" && (
        <div className="param-hint figure-difficulty-recommendation" role="status">
          <span>{tr("setup.recommendation", { count: recommendation.successfulSessions, level: setupText(labels[recommendation.nextDifficulty] ?? recommendation.nextDifficulty) })}</span>
          <button
            type="button"
            className="link-btn"
            onClick={() => onChange((current) => withFigureFilter(current, mode, { type: "difficulty", difficulty: recommendation.nextDifficulty }))}
          >{tr("common.select")}</button>
        </div>
      )}
    </div>
  );
}

const THUMBNAIL_DIRECTIONS = {
  up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0],
  up_left: [-1, -1], up_right: [1, -1], down_left: [-1, 1], down_right: [1, 1],
};

function figurePreviewPaths(card) {
  if (card.sourcePaths?.length) return card.sourcePaths;
  if (card.points?.length) return [[card.start, ...card.points]];
  if (!card.start || !card.commands?.length) return [];
  const points = [{ ...card.start }];
  for (const command of card.commands) {
    const direction = THUMBNAIL_DIRECTIONS[command.direction];
    if (!direction) continue;
    const previous = points.at(-1);
    points.push({
      col: previous.col + direction[0] * command.cells,
      row: previous.row + direction[1] * command.cells,
    });
  }
  return [points];
}

function FigureThumbnail({ card }) {
  // For repeat/mirror tasks sourcePaths only cover the sample half of the
  // card (0..axisCol); the other half is blank workspace for the child to
  // draw in. Cropping the thumbnail to that half keeps the pictogram large
  // and legible instead of shrinking it into half an otherwise-empty grid.
  const hasSampleHalf = (card.sourcePaths?.length || card.sourceDots?.length || card.sourceCircles?.length) && card.axisCol != null;
  const columns = hasSampleHalf ? Number(card.axisCol) : Number(card.columns ?? 10);
  const rows = Number(card.rows ?? 8);
  const gridLines = [
    ...Array.from({ length: columns + 1 }, (_, col) => `M ${col} 0 V ${rows}`),
    ...Array.from({ length: rows + 1 }, (_, row) => `M 0 ${row} H ${columns}`),
  ].join(" ");
  return (
    <svg className="figure-picker__thumbnail" viewBox={`-0.35 -0.35 ${columns + 0.7} ${rows + 0.7}`} aria-hidden="true">
      <path className="figure-picker__thumbnail-grid" d={gridLines} />
      {figurePreviewPaths(card).map((path, index) => (
        <path
          key={index}
          className="figure-picker__line"
          d={path.map((point, pointIndex) => `${pointIndex ? "L" : "M"} ${point.col} ${point.row}`).join(" ")}
        />
      ))}
      {(card.sourceDots ?? []).map((point, index) => (
        <circle key={`dot-${index}`} className="figure-picker__dot" cx={point.col} cy={point.row} r="0.06" />
      ))}
      {(card.sourceCircles ?? []).map((circle, index) => (
        <circle key={`circle-${index}`} className="figure-picker__circle" cx={circle.col} cy={circle.row} r={circle.diameter / 2} />
      ))}
    </svg>
  );
}

function FigurePickerParam({ topicRecord, mode, params, onChange }) {
  const { t: tr } = useUiTranslation();
  const figureFilter = getFigureFilter(params, mode);
  const allFigures = getConceptCards(
    topicRecord,
    mode,
    withFigureFilter(params, mode, { type: "difficulty", difficulty: "all" }),
  );
  const activeFigures = getConceptCards(topicRecord, mode, params);
  const [open, setOpen] = useState(false);
  const [draftIds, setDraftIds] = useState(() => new Set());
  const [browseDifficulty, setBrowseDifficulty] = useState("all");
  const difficultyLabels = setupLabels(mode?.params?.figureDifficulty?.labels);
  const selectedIds = figureFilter.type === "manual" ? figureFilter.cardIds : null;
  const selectedCount = activeFigures.length;
  const minimumSelection = requiredFigureSelectionCount(allFigures.length);
  const selectionReady = draftIds.size >= minimumSelection;
  const visibleFigures = browseDifficulty === "all"
    ? allFigures
    : allFigures.filter((card) => card.difficulty === browseDifficulty);

  function openPicker() {
    setDraftIds(new Set(selectedIds ?? activeFigures.map((card) => card.id)));
    setBrowseDifficulty(figureFilter.type === "difficulty" ? figureFilter.difficulty : "all");
    setOpen(true);
  }

  function toggle(cardId) {
    setDraftIds((current) => {
      const next = new Set(current);
      // A session needs five figures so the child can always earn the
      // five-star reward before the first circuit ends.
      if (next.has(cardId)) {
        if (next.size <= minimumSelection) return current;
        next.delete(cardId);
      }
      else next.add(cardId);
      return next;
    });
  }

  function applySelection() {
    const cardIds = allFigures.filter((card) => draftIds.has(card.id)).map((card) => card.id);
    if (cardIds.length < minimumSelection) return;
    onChange((current) => withFigureFilter(current, mode, { type: "manual", cardIds }));
    setOpen(false);
  }

  return (
    <>
      <button
        type="button"
        className={`enum-btn figure-difficulty-option figure-picker-trigger ${selectedIds ? "enum-btn--active" : ""}`}
        onClick={openPicker}
      >
        <span>{tr("setup.customSet")}</span>
        <span className="figure-difficulty-option__count">
          {selectedIds
            ? (selectedCount >= minimumSelection ? tr("setup.selected", { count: selectedCount }) : tr("setup.selectMore", { count: minimumSelection - selectedCount }))
            : tr("setup.chooseFigures")}
        </span>
      </button>
      {open && (
        <Modal
          title={tr("setup.chooseFiguresTitle")}
          onClose={() => setOpen(false)}
          actions={(
            <>
              <Button variant="secondary" onClick={() => setOpen(false)}>{tr("common.cancel")}</Button>
              <Button onClick={applySelection} disabled={!selectionReady}>{tr("setup.applySelection", { count: draftIds.size || "" })}</Button>
            </>
          )}
        >
          <p className="figure-picker__intro">{tr("setup.figureSelectionHelp", { count: minimumSelection })}</p>
          <div className="figure-picker__filters" aria-label={tr("setup.filterFigures")}>
            {mode?.params?.figureDifficulty?.values?.map((difficulty) => (
              <button
                type="button"
                key={difficulty}
                className={`enum-btn enum-btn--compact ${browseDifficulty === difficulty ? "enum-btn--active" : ""}`}
                onClick={() => setBrowseDifficulty(difficulty)}
              >
                {setupText(difficultyLabels[difficulty] ?? difficulty)}
              </button>
            ))}
          </div>
          <div className="figure-picker__toolbar">
            <span className="param-hint">
              {tr("setup.selectionOf", { selected: draftIds.size, total: allFigures.length })}
              {!selectionReady && ` · ${tr("setup.selectMore", { count: minimumSelection - draftIds.size })}`}
            </span>
            <label className="figure-picker__select-all">
              <input
                type="checkbox"
                checked={allFigures.length > 0 && draftIds.size === allFigures.length}
                onChange={(event) => setDraftIds(event.target.checked ? new Set(allFigures.map((card) => card.id)) : new Set())}
              />
              <span>{tr("setup.allFigures")}</span>
            </label>
          </div>
          <div className="figure-picker__grid" role="group" aria-label={tr("setup.figures")}>
            {visibleFigures.map((card) => {
              const selected = draftIds.has(card.id);
              return (
                <button
                  type="button"
                  key={card.id}
                  className={`figure-picker__card ${selected ? "figure-picker__card--selected" : ""}`}
                  onClick={() => toggle(card.id)}
                  aria-pressed={selected}
                  disabled={selected && draftIds.size <= minimumSelection}
                >
                  <FigureThumbnail card={card} />
                  <span className="figure-picker__name">{card.label}</span>
                  <span className="figure-picker__level">{difficultyLabels[card.difficulty] ?? card.difficulty}</span>
                </button>
              );
            })}
          </div>
        </Modal>
      )}
    </>
  );
}

function EnumMultiParam({ label, options, labels, value, onChange, info, onShowInfo }) {
  const { t: tr } = useUiTranslation();
  const selected = Array.isArray(value) ? value : [];
  const allSelected = selected.length === 0;

  function toggle(opt) {
    if (allSelected) {
      onChange([opt]);
      return;
    }
    const next = selected.includes(opt)
      ? selected.filter(o => o !== opt)
      : [...selected, opt];
    onChange(next.length === options.length ? [] : next);
  }

  return (
    <div className="param-row param-row--block">
      <ParamLabel label={label} info={info} onShowInfo={onShowInfo} />
      <div className="param-enum-group">
        <button
          className={`enum-btn ${allSelected ? "enum-btn--active" : ""}`}
          onClick={() => onChange([])}
        >{tr("setup.all")}</button>
        {options.map((opt) => (
          <button
            key={opt}
            className={`enum-btn ${!allSelected && selected.includes(opt) ? "enum-btn--active" : ""}`}
            onClick={() => toggle(opt)}
          >
            {labels?.[opt] ?? opt}
          </button>
        ))}
      </div>
    </div>
  );
}

function StorySelectionParam({ options, labels, value, onChange, info, onShowInfo }) {
  const { t: tr } = useUiTranslation();
  const selected = Array.isArray(value) ? value.filter((id) => options.includes(id)) : [];
  const allSelected = selected.length === 0;
  const selectedCount = allSelected ? options.length : selected.length;

  function toggleStory(id) {
    if (allSelected) {
      onChange([id]);
      return;
    }
    const next = selected.includes(id)
      ? selected.filter((selectedId) => selectedId !== id)
      : [...selected, id];
    // An empty selection means «Все рассказы»: a session must always contain
    // something, and this preserves the deck's existing stored-param contract.
    onChange(next.length === 0 || next.length === options.length ? [] : next);
  }

  return (
    <div className="param-row param-row--block story-selection-param">
      <ParamLabel label={tr("setup.stories")} info={info} onShowInfo={onShowInfo} />
      <div className="story-selection-summary" aria-live="polite">
        {allSelected ? tr("setup.allStoryCount", { count: options.length }) : tr("setup.selectionOf", { selected: selectedCount, total: options.length })}
      </div>
      <div className="story-selection-options" role="group" aria-label={tr("setup.chooseStories")}>
        <label className={`story-selection-option story-selection-option--all${allSelected ? " story-selection-option--selected" : ""}`}>
          <input
            type="checkbox"
            checked={allSelected}
            onChange={() => onChange([])}
          />
          <span>{tr("setup.allStories")}</span>
        </label>
        {options.map((id) => {
          const checked = !allSelected && selected.includes(id);
          return (
            <label className={`story-selection-option${checked ? " story-selection-option--selected" : ""}`} key={id}>
              <input
                type="checkbox"
                checked={checked}
                onChange={() => toggleStory(id)}
              />
              <span>{labels?.[id] ?? id}</span>
            </label>
          );
        })}
      </div>
    </div>
  );
}

function StoryQuizEditorParam({ value, defaultText, previousDefaultTexts, stories, selectedStoryIds, onChange }) {
  const { t: tr } = useUiTranslation();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const effectiveText = mergeStoryQuizText(defaultText, value, previousDefaultTexts);
  const validation = validateStoryQuizText(effectiveText, stories, selectedStoryIds);
  const edited = Boolean(value?.trim());

  function openEditor() {
    setDraft(effectiveText);
    setOpen(true);
  }

  const draftValidation = validateStoryQuizText(draft, stories, selectedStoryIds);

  function save() {
    if (!draftValidation.valid) return;
    // An untouched base text needn't be copied into this child's settings.
    // That keeps a later deck update available until an adult deliberately
    // personalises the questions for this particular child.
    onChange(draft === defaultText ? "" : draft);
    setOpen(false);
  }

  return (
    <>
      <div className="param-row param-row--block story-quiz-param">
        <div className="param-label">{tr("setup.questions")}</div>
        <div className="param-concept-col">
          <div className={`param-hint${validation.valid ? "" : " story-quiz-param__invalid"}`}>
            {validation.valid
              ? (edited ? tr("setup.customQuestions") : tr("setup.defaultQuestions"))
              : tr("setup.invalidQuestions")}
          </div>
          <button type="button" className="link-btn" onClick={openEditor}>{tr("setup.edit")}</button>
        </div>
      </div>

      {open && (
        <Modal
          title={tr("setup.questions")}
          onClose={() => setOpen(false)}
          actions={(
            <>
              <Button variant="secondary" onClick={() => setDraft(defaultText)}>{tr("setup.restoreDefault")}</Button>
              <Button variant="secondary" onClick={() => setOpen(false)}>{tr("common.cancel")}</Button>
              <Button onClick={save} disabled={!draftValidation.valid}>{tr("common.save")}</Button>
            </>
          )}
        >
          <div className="story-quiz-editor__intro">
            <p>{tr("setup.quizSyntax")}</p>
            <p>{tr("setup.quizMinimum")}</p>
            <p>{tr("setup.quizDiscussion")}</p>
          </div>
          <textarea
            className="story-quiz-editor__textarea"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            spellCheck="true"
            aria-label={tr("setup.questionText")}
          />
          {!draftValidation.valid && (
            <div className="story-quiz-editor__errors" role="alert">
              {draftValidation.errors.map((error, index) => (
                <div key={`${error.line ?? "general"}_${index}`}>
                  {error.line ? tr("setup.errorLine", { line: error.line }) : ""}{error.message}
                </div>
              ))}
            </div>
          )}
        </Modal>
      )}
    </>
  );
}

function BooleanParam({ label, hint, value, onChange, disabled, info, onShowInfo }) {
  return (
    <>
      <div className={`param-row${disabled ? " param-row--disabled" : ""}`}>
        <ParamLabel label={label} info={info} onShowInfo={onShowInfo} />
        <button
          type="button"
          role="switch"
          aria-checked={Boolean(value)}
          aria-label={label}
          className={`param-toggle ${value ? "param-toggle--on" : ""}`}
          disabled={disabled}
          onClick={() => onChange(!value)}
        />
      </div>
      {hint ? <div className="param-hint param-hint--under-row">{hint}</div> : null}
    </>
  );
}

// `block: { ru: "Голос называет" }` on boolean params: the consecutive on/off choices of one kind as ticks in one plate under a
// small title (propis2 dictation, 2026-12-06: «what the voice says» — signs, capitals), instead of a card with a switch and a hint each.
function CheckBlock({ title, items }) {
  return (
    <div className="param-plate param-check-block">
      <div className="param-check-block__title">{title}</div>
      {items.map(({ key, label, value, disabled, onChange, info, onShowInfo }) => (
        <div key={key} className={`param-row param-check-row${disabled ? " param-row--disabled" : ""}`}>
          <button type="button" role="checkbox" aria-checked={Boolean(value)} className={`param-check${value ? " param-check--on" : ""}`} disabled={disabled} onClick={() => onChange(!value)}>
            <span className="param-check__box" aria-hidden="true" />
            <span className="param-label">{label}</span>
          </button>
          {info ? <ParamLabel label="" info={info} onShowInfo={(x) => onShowInfo({ ...x, title: label })} /> : null}
        </div>
      ))}
    </div>
  );
}

// `tag_cloud` + `item_picker` (propis2 word dictation; owner 2026-12-11, 2026-12-17) pick one set of words together. A tag is a filter
// (all on by default = null; within a group tags add up, groups narrow each other, filterByTags); the word list holds every word, and a
// tap on a word takes it out of or adds it to what the tags let through (`excludeParam` / `includeParam`, kept when the tags change).
// A tag shows how many of its words are picked (all: «35», some: «7/35»). «Все» / «Снять все» in either accordion reset all three.
// Both fold to one line.
function useWordSelection(def, params, setParams, mode, topicRecord) {
  const tagKey = def.type === "tag_cloud" ? def.key : def.tagsParam;
  const tagDef = mode.params?.[tagKey] ?? {};
  const exKey = tagDef.excludeParam;
  const incKey = tagDef.includeParam;
  const words = topicRecord?.[tagDef.source] ?? [];
  const state = {
    words,
    groups: tagDef.groups ?? [],
    selected: params[tagKey] ?? tagDef.default ?? null,
    excluded: exKey ? params[exKey] ?? [] : [],
    included: incKey ? params[incKey] ?? [] : [],
  };
  const picked = new Set(selectByTags(words, state.groups, state.selected, state.excluded, state.included).map((w) => w.id));
  const patch = (next) => setParams((p) => ({
    ...p,
    ...("selected" in next ? { [tagKey]: next.selected } : {}),
    ...(exKey && "excluded" in next ? { [exKey]: next.excluded } : {}),
    ...(incKey && "included" in next ? { [incKey]: next.included } : {}),
  }));
  return {
    ...state,
    picked,
    setTags: (selected) => patch({ selected }),
    toggleWord: (id) => patch(toggleWord(id, state)),
    all: () => patch({ selected: null, excluded: [], included: [] }),
    none: () => patch({ selected: [], excluded: [], included: [] }),
  };
}

function TagCloudParam({ label, sel, info, onShowInfo }) {
  const { t: tr } = useUiTranslation();
  const [open, setOpen] = useState(false);
  const { groups, words, selected: value, picked } = sel;
  const allIds = groups.flatMap((g) => g.tags.map((t) => t.id));
  const on = new Set(value ?? allIds);
  const used = new Map();
  const got = new Map();
  for (const w of words) for (const id of w.tags ?? []) {
    used.set(id, (used.get(id) ?? 0) + 1);
    if (picked.has(w.id)) got.set(id, (got.get(id) ?? 0) + 1);
  }
  const toggle = (id) => {
    const next = on.has(id) ? [...on].filter((x) => x !== id) : [...on, id];
    sel.setTags(next.length === allIds.length ? null : allIds.filter((x) => next.includes(x)));
  };
  const labelOf = new Map(groups.flatMap((g) => g.tags.map((t) => [t.id, setupText(t.label)])));
  const onLabels = (value ?? []).map((id) => labelOf.get(id)).filter(Boolean);
  const summary = value == null ? tr("setup.tagsAllPicked")
    : !value.length ? tr("setup.tagsNonePicked")
    : onLabels.length > 4 ? `${onLabels.slice(0, 4).join(", ")} …` : onLabels.join(", ");
  return (
    <div className={`param-row param-row--block param-tag-cloud${open ? " param-tag-cloud--open" : ""}`}>
      <div className="param-tag-cloud__head">
        <ParamLabel label={label} info={info} onShowInfo={onShowInfo} />
        <span className="param-tag-cloud__count">{tr("setup.tagsMatching", { count: picked.size })}</span>
      </div>
      <button type="button" className="param-tag-cloud__toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="param-tag-cloud__summary">{summary}</span>
        <span className="param-tag-cloud__chevron" aria-hidden="true" />
      </button>
      {open && (
        <>
          <div className="param-tag-cloud__actions">
            <button type="button" className="link-btn" onClick={sel.all}>{tr("setup.tagsAll")}</button>
            <button type="button" className="link-btn" onClick={sel.none}>{tr("setup.tagsNone")}</button>
          </div>
          {groups.map((g) => {
            const tags = g.tags.filter((t) => used.has(t.id));
            if (!tags.length) return null;
            return (
              <div key={g.id} className="param-tag-cloud__group">
                <div className="param-tag-cloud__group-label">{setupText(g.label)}</div>
                <div className="param-tag-cloud__tags">
                  {tags.map((t) => {
                    const total = used.get(t.id);
                    const n = got.get(t.id) ?? 0;
                    // a switched-on tag shows any shortfall, «0/35» too; a switched-off one only words added by hand
                    const partial = n < total && (on.has(t.id) || n > 0);
                    return (
                      <button key={t.id} type="button" aria-pressed={on.has(t.id)} className={`param-tag${on.has(t.id) ? " param-tag--on" : ""}${partial ? " param-tag--partial" : ""}`} onClick={() => toggle(t.id)}>
                        {setupText(t.label)}<span className="param-tag__n">{partial ? `${n}/${total}` : total}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}

function ItemPickerParam({ label, sel, labelField, info, onShowInfo }) {
  const { t: tr } = useUiTranslation();
  const [open, setOpen] = useState(false);
  const { words, picked } = sel;
  const byLetter = new Map();
  for (const w of [...words].sort((a, b) => String(a[labelField]).localeCompare(String(b[labelField]), "ru"))) {
    const letter = String(w[labelField])[0].toUpperCase();
    if (!byLetter.has(letter)) byLetter.set(letter, []);
    byLetter.get(letter).push(w);
  }
  return (
    <div className={`param-row param-row--block param-tag-cloud${open ? " param-tag-cloud--open" : ""}`}>
      <div className="param-tag-cloud__head">
        <ParamLabel label={label} info={info} onShowInfo={onShowInfo} />
      </div>
      <button type="button" className="param-tag-cloud__toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="param-tag-cloud__summary">{picked.size === words.length ? tr("setup.itemsAll", { count: words.length }) : tr("setup.itemsSome", { on: picked.size, count: words.length })}</span>
        <span className="param-tag-cloud__chevron" aria-hidden="true" />
      </button>
      {open && (
        <>
          <div className="param-tag-cloud__actions">
            <button type="button" className="link-btn" onClick={sel.all}>{tr("setup.tagsAll")}</button>
            <button type="button" className="link-btn" onClick={sel.none}>{tr("setup.tagsNone")}</button>
          </div>
          {[...byLetter].map(([letter, list]) => (
            <div key={letter} className="param-item-picker__letter">
              <span className="param-item-picker__head" aria-hidden="true">{letter}</span>
              <div className="param-tag-cloud__tags">
                {list.map((w) => (
                  <button key={w.id} type="button" aria-pressed={picked.has(w.id)} className={`param-tag${picked.has(w.id) ? " param-tag--on" : ""}`} onClick={() => sel.toggleWord(w.id)}>
                    {w[labelField]}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

// Wrappers: a hook may not be called inside the params loop's conditional branches.
function WordTagsParam({ def, params, setParams, mode, topicRecord, ...rest }) {
  const sel = useWordSelection(def, params, setParams, mode, topicRecord);
  return <TagCloudParam sel={sel} {...rest} />;
}
function WordPickerParam({ def, params, setParams, mode, topicRecord, ...rest }) {
  const sel = useWordSelection(def, params, setParams, mode, topicRecord);
  return <ItemPickerParam sel={sel} labelField={def.labelField ?? "label"} {...rest} />;
}

// Two-segment switch: left side is a text label (the "off" state), right side is a
// small preview of the actual visual it turns on — used where the setting IS a choice
// between two concrete looks, so showing the look directly reads faster than a label.
function VisualBooleanParam({ label, offLabel, value, onChange, disabled, info, onShowInfo }) {
  return (
    <div className={`param-row${disabled ? " param-row--disabled" : ""}`}>
      <ParamLabel label={label} info={info} onShowInfo={onShowInfo} />
      <div className="param-visual-toggle">
        <button
          type="button"
          className={`enum-btn ${!value ? "enum-btn--active" : ""}`}
          disabled={disabled}
          onClick={() => onChange(false)}
        >
          {offLabel}
        </button>
        <button
          type="button"
          className={`enum-btn enum-btn--visual ${value ? "enum-btn--active" : ""}`}
          disabled={disabled}
          onClick={() => onChange(true)}
        >
          <span className="param-visual-block">10</span>
        </button>
      </div>
    </div>
  );
}

function SentenceListParam({ label, predefined, value, onChange }) {
  const { t: tr } = useUiTranslation();
  const selected = Array.isArray(value) ? value : [];
  const [customText, setCustomText] = useState(() =>
    selected.filter((s) => !predefined.some((p) => p.text === s)).join("\n")
  );

  function togglePredefined(text) {
    if (selected.includes(text)) {
      onChange(selected.filter((s) => s !== text));
    } else {
      onChange([...selected, text]);
    }
  }

  function handleCustomChange(e) {
    setCustomText(e.target.value);
    const customLines = e.target.value
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    const predefinedSelected = selected.filter((s) => predefined.some((p) => p.text === s));
    onChange([...predefinedSelected, ...customLines]);
  }

  return (
    <div className="param-row param-row--block param-sentence-list">
      <div className="param-label">{label}</div>
      <div className="param-sentence-list__body">
        {predefined.length > 0 && (
          <div className="param-sentence-list__predefined">
            {predefined.map((s) => (
              <label key={s.id} className="param-sentence-list__item">
                <input
                  type="checkbox"
                  className="param-checkbox"
                  checked={selected.includes(s.text)}
                  onChange={() => togglePredefined(s.text)}
                />
                <span>{s.text}</span>
              </label>
            ))}
          </div>
        )}
        <div className="param-sentence-list__custom">
          <div className="param-hint">{tr("setup.customSentences")}</div>
          <textarea
            className="param-sentence-textarea"
            rows={3}
            value={customText}
            onChange={handleCustomChange}
            placeholder={tr("setup.sentenceExample")}
          />
        </div>
      </div>
    </div>
  );
}

// Modal picker, same open/draft/apply shape as FigurePickerParam ("Повтори рисунок") --
// added 2026-08-20 once the predefined list grew past what a single inline checkbox block
// comfortably fits on the params screen. Also reverses an earlier explicit decision (see git
// history): propis's read_text texts used to be pre-authored only, no free-text merge --
// the user asked for a "своего текста" section, same idea as SentenceListParam's custom
// textarea, just file-upload-capable too (texts here are full paragraphs, not one-liners).
// Both predefined and custom texts are stored as plain content strings in the same `value`
// array either way -- engine.js/ReadTextView never know or care which kind a given string
// is (see engine.js's read_text branch), so nothing downstream of this component changed.
const TEXT_LIST_CUSTOM_MAX_LENGTH_DEFAULT = 300;

function normalizeUploadedText(raw) {
  // Uploaded/typed text often has blank lines between paragraphs for readability --
  // layoutTextIntoRows treats every "\n" as a real row break (including blank ones), so
  // without collapsing those here, the text renders with an empty ruled row after every
  // single line (same fix as TextUploadParam.handleFile, applied here for the same reason).
  return raw.replace(/\r\n?/g, "\n").replace(/\n{2,}/g, "\n").trim();
}

function TextListParam({ label, predefined, value, maxLength, onChange }) {
  const { t: tr } = useUiTranslation();
  const selected = Array.isArray(value) ? value : [];
  const customMaxLength = maxLength ?? TEXT_LIST_CUSTOM_MAX_LENGTH_DEFAULT;

  const [open, setOpen] = useState(false);
  const [draftPredefinedIds, setDraftPredefinedIds] = useState(() => new Set());
  const [draftCustomTexts, setDraftCustomTexts] = useState([]);
  const [customDraftText, setCustomDraftText] = useState("");
  const [customError, setCustomError] = useState(null);
  const fileRef = useRef(null);

  const totalSelected = draftPredefinedIds.size + draftCustomTexts.length;

  function openPicker() {
    const predefinedTexts = new Set(predefined.map((t) => t.text));
    setDraftPredefinedIds(new Set(predefined.filter((t) => selected.includes(t.text)).map((t) => t.id)));
    setDraftCustomTexts(selected.filter((s) => !predefinedTexts.has(s)));
    setCustomDraftText("");
    setCustomError(null);
    setOpen(true);
  }

  function togglePredefined(id) {
    setDraftPredefinedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function addCustomText(raw) {
    const normalized = normalizeUploadedText(raw);
    if (!normalized) return;
    if (normalized.length > customMaxLength) {
      setCustomError(tr("setup.tooLong", { length: normalized.length, max: customMaxLength }));
      return;
    }
    setCustomError(null);
    setDraftCustomTexts((current) => [...current, normalized]);
    setCustomDraftText("");
  }

  function removeCustomText(index) {
    setDraftCustomTexts((current) => current.filter((_, i) => i !== index));
  }

  async function handleFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      addCustomText(await file.text());
    } catch {
      setCustomError(tr("setup.fileError"));
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function applySelection() {
    const predefinedTexts = predefined.filter((t) => draftPredefinedIds.has(t.id)).map((t) => t.text);
    const next = [...draftCustomTexts, ...predefinedTexts];
    if (!next.length) return;
    onChange(next);
    setOpen(false);
  }

  return (
    <>
      <button
        type="button"
        className={`enum-btn figure-difficulty-option figure-picker-trigger ${selected.length ? "enum-btn--active" : ""}`}
        onClick={openPicker}
      >
        <span>{label}</span>
        <span className="figure-difficulty-option__count">{selected.length ? tr("setup.selected", { count: selected.length }) : tr("setup.chooseTexts")}</span>
      </button>
      {open && (
        <Modal
          title={tr("setup.chooseTextsTitle")}
          onClose={() => setOpen(false)}
          actions={(
            <>
              <Button variant="secondary" onClick={() => setOpen(false)}>{tr("common.cancel")}</Button>
              <Button onClick={applySelection} disabled={!totalSelected}>{tr("setup.applySelection", { count: totalSelected || "" })}</Button>
            </>
          )}
        >
          <div className="text-picker__custom-section">
            <div className="param-hint">{tr("setup.customTexts")}</div>
            {draftCustomTexts.length > 0 && (
              <div className="text-picker__custom-list">
                {draftCustomTexts.map((t, i) => (
                  <div key={i} className="text-picker__custom-item">
                    <span className="text-picker__custom-item-preview">{t}</span>
                    <button
                      type="button"
                      className="text-picker__custom-item-remove"
                      onClick={() => removeCustomText(i)}
                      aria-label={tr("setup.deleteText")}
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
            <textarea
              className="param-sentence-textarea"
              rows={3}
              value={customDraftText}
              onChange={(e) => setCustomDraftText(e.target.value)}
              placeholder={tr("setup.typeText")}
            />
            <div className="text-picker__custom-actions">
              <button
                type="button"
                className="param-text-upload__link"
                onClick={() => addCustomText(customDraftText)}
                disabled={!customDraftText.trim()}
              >{tr("setup.addText")}</button>
              <button type="button" className="param-text-upload__link" onClick={() => fileRef.current?.click()}>{tr("setup.uploadTxt")}</button>
            </div>
            {customError && <div className="param-text-upload__error">{customError}</div>}
            <input
              ref={fileRef}
              type="file"
              accept=".txt,text/plain"
              onChange={handleFile}
              style={{ display: "none" }}
            />
          </div>

          <div className="figure-picker__toolbar">
            <span className="param-hint">{tr("setup.selectionOf", { selected: draftPredefinedIds.size, total: predefined.length })}</span>
            <label className="figure-picker__select-all">
              <input
                type="checkbox"
                checked={predefined.length > 0 && draftPredefinedIds.size === predefined.length}
                onChange={(e) => setDraftPredefinedIds(e.target.checked ? new Set(predefined.map((t) => t.id)) : new Set())}
              />
              <span>{tr("setup.allTexts")}</span>
            </label>
          </div>
          <div className="param-sentence-list__predefined text-picker__predefined-list">
            {predefined.map((t) => (
              <label key={t.id} className="param-sentence-list__item">
                <input
                  type="checkbox"
                  className="param-checkbox"
                  checked={draftPredefinedIds.has(t.id)}
                  onChange={() => togglePredefined(t.id)}
                />
                <span>{t.text}</span>
              </label>
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}

// Plain multi-line free text, no predefined/custom split or per-line add-remove
// controls — just a label, an optional hint, and a textarea. Used where a topic
// needs one editable text blob (e.g. daily_orientation's weekly plan) rather
// than a structured list.
function FreeTextParam({ label, hint, value, onChange, rows = 4, placeholder }) {
  return (
    <div className="param-row param-row--block">
      <div className="param-label">{label}</div>
      {hint && <div className="param-hint">{hint}</div>}
      <textarea
        className="param-sentence-textarea"
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
    </div>
  );
}

function TextUploadParam({ label, maxLength, value, onChange }) {
  const { t: tr } = useUiTranslation();
  const fileRef = useRef(null);
  const [error, setError] = useState(null);

  async function handleFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const raw = await file.text();
      // Uploaded files are often authored with blank lines between paragraphs/list items
      // for readability (see content/recipes/*.txt) — layoutTextIntoRows treats every "\n"
      // as a real row break (including blank ones, to support the on-screen keyboard's
      // double-Enter blank-line gesture), so without collapsing those here, an uploaded
      // file renders with an empty ruled row after every single line (2026-08-14).
      const normalized = raw.replace(/\r\n?/g, "\n").replace(/\n{2,}/g, "\n").trim();
      if (normalized.length > maxLength) {
        setError(tr("setup.tooLong", { length: normalized.length, max: maxLength }));
        return;
      }
      setError(null);
      onChange(normalized);
    } catch {
      setError(tr("setup.fileError"));
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="param-row param-row--block param-text-upload">
      <div className="param-label">{label}</div>
      <div className="param-text-upload__body">
        {value ? (
          <>
            <div className="param-text-upload__preview">{value}</div>
            <div className="param-text-upload__actions">
              <button type="button" className="param-text-upload__link" onClick={() => fileRef.current?.click()}>{tr("setup.replaceFile")}</button>
              <button type="button" className="param-text-upload__link" onClick={() => onChange("")}>{tr("setup.clear")}</button>
            </div>
          </>
        ) : (
          <button type="button" className="param-text-upload__trigger" onClick={() => fileRef.current?.click()}>{tr("setup.uploadTxt")}</button>
        )}
        {error && <div className="param-text-upload__error">{error}</div>}
        <input
          ref={fileRef}
          type="file"
          accept=".txt,text/plain"
          onChange={handleFile}
          style={{ display: "none" }}
        />
      </div>
    </div>
  );
}

function SentencePoolSelector({ lines, value, onChange }) {
  const { t: tr } = useUiTranslation();
  const allSelected = value === null || value === undefined;
  const selectedSet = allSelected
    ? new Set(lines.map((l) => l.id))
    : new Set(value);
  const count = selectedSet.size;

  function toggle(id) {
    const next = new Set(selectedSet);
    if (next.has(id)) {
      if (next.size <= 1) return;
      next.delete(id);
    } else {
      next.add(id);
    }
    onChange(next.size === lines.length ? null : [...next]);
  }

  return (
    <div className="param-row param-row--block param-sentence-list">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
        <div className="param-label" style={{ margin: 0 }}>{tr("setup.sentences")}<span className="param-hint" style={{ fontWeight: "normal", marginLeft: 6 }}>{count} / {lines.length}</span>
        </div>
        <label className="param-sentence-list__item" style={{ margin: 0 }}>
          <input
            type="checkbox"
            className="param-checkbox"
            checked={allSelected}
            onChange={(e) => onChange(e.target.checked ? null : [])}
          />
          <span>{tr("setup.selectAll")}</span>
        </label>
      </div>
      <div className="param-sentence-list__predefined" style={{ maxHeight: 300, overflowY: "auto" }}>
        {lines.map((line) => (
          <label key={line.id} className="param-sentence-list__item">
            <input
              type="checkbox"
              className="param-checkbox"
              checked={selectedSet.has(line.id)}
              onChange={() => toggle(line.id)}
            />
            <span>{line.text}{line.therapist && <span style={{ color: "var(--color-accent, #4a7fd4)", marginLeft: 4 }}>*</span>}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

function getModeTitle(mode) {
  return setupText(mode?.ui?.title) || mode?.id || "";
}

function getModeInstruction(mode) {
  return mode?.methodology?.uiLocalized ? setupText(mode.ui?.instruction) : getTopicTitle(mode?.ui?.instruction);
}







function ComparisonParams({ params, onChange }) {
  const { t: tr } = useUiTranslation();
  const VISUAL_LABELS = {
    pairing:      tr("setup.pairs"),
    dots:         tr("setup.dots"),
    dots_numbers: tr("setup.dotsNumbers"),
    numbers:      tr("setup.numbersOnly"),
  };

  const QUESTION_OPTIONS = [
    { value: "more", label: tr("setup.more"),  hint: tr("setup.alwaysMore") },
    { value: "less", label: tr("setup.less"),  hint: tr("setup.alwaysLess") },
    { value: "mix",  label: tr("setup.mix"),    hint: tr("setup.mixHint") },
  ];

  const LEVEL_DESCRIPTIONS = {
    1: tr("setup.levelOne"),
    2: tr("setup.levelTwo"),
    3: tr("setup.levelThree"),
    4: tr("setup.levelFour"),
    5: tr("setup.levelFive"),
  };

  const activeModeId     = useAppStore((s) => s.activeModeId);
  const levels           = COMPARISON_LEVELS.filter((l) => l.id !== 5 || PLACE_VALUE_MODE_IDS.includes(activeModeId));
  const shownLevel       = activeModeId === "compare_visual"
    ? visualModeLevel(params.visualMode ?? "pairing", params.level ?? 1)
    : params.level === 5 && !levels.some((l) => l.id === 5) ? 4 : params.level;
  const activeLevel      = levels.find((l) => l.id === shownLevel);
  const isEvaluateMode   = activeModeId === "compare_evaluate";
  const isVisualMode     = activeModeId === "compare_visual";
  // The sign to draw is fully determined by left vs right — "Что учим"
  // (more/less/mix) can't change which sign is correct, so it has no
  // effect for this mode and would just be a dead control. The same is
  // true of "Сравни и поставь знак" and "Контрольная работа" — both ask
  // the child to name the actual relationship between two numbers, so a
  // forced direction would either make the task trivial (rig every pair
  // to the same answer) or contradict itself (label says "больше" on a
  // pair where it isn't). See compare_first_number below for the one
  // evaluate-family mode where a fixed relationship genuinely is the task.
  const isDrawSignMode   = activeModeId === "compare_draw_sign";
  const isTestMode       = activeModeId === "compare_test";
  const isFirstNumberMode = activeModeId === "compare_first_number";
  const isApplyMode      = activeModeId === "compare_apply";
  // Unlike compare_evaluate/compare_apply above, "Что учим" (more/less/mix)
  // does apply here — engine.js's realLifeTaskFromScene takes the asked
  // direction as its own input and derives both the instruction wording and
  // which side actually answers it, rather than always hard-coding
  // "больше" the way this mode used to.
  const isRealLifeMode   = activeModeId === "compare_real_life";
  const isEvaluateFamily  = isEvaluateMode || isTestMode;

  const activeQuestion = QUESTION_OPTIONS.find((q) => q.value === (params.question ?? "more"));
  const multiMode       = isTestMode && (params.examplesCount ?? 1) > 1;

  const currentVisualMode = params.visualMode ?? "pairing";
  const visualMaxLevel = isVisualMode ? visualModeLevel(currentVisualMode, 4) : 5;

  // Pairs show «поровну» by themselves (every dot paired, none left over),
  // so the = option comes on with them; the other views keep the setting.
  function handleVisualModeChange(newMode) {
    onChange({
      ...params,
      visualMode: newMode,
      level: visualModeLevel(newMode, params.level ?? 1),
      showEqual: newMode === "pairing" ? true : params.showEqual,
    });
  }

  return (
    <>
      {/* compare_real_life draws from a fixed bank of 10 pre-illustrated
          scenes (see realLifeScenes.js) instead of generating numbers within
          a level's range, and always shows all three answer buttons
          (У {A} / Поровну / У {B}) — neither "Уровень" nor "=" has any
          effect there, so don't expose controls that can't change anything
          (same reasoning as compare_apply's showEqual exclusion below). */}
      {/* «Контрольная работа» has its own «Числа до» below instead of the
          shared level (a level picked in another mode used to carry over),
          and every sheet has its «равно» pairs, so no = toggle either. */}
      {isTestMode && (
        <EnumParam
          label={tr("setup.testRange")}
          options={TEST_RANGES}
          labels={Object.fromEntries(TEST_RANGES.map((r) => [r, tr("setup.upTo", { n: r })]))}
          value={params.testRange ?? 20}
          onChange={(v) => onChange({ ...params, testRange: Number(v) })}
        />
      )}

      {!isRealLifeMode && !isTestMode && (
        <div className="param-row param-row--block">
          <div className="param-label">{tr("setup.level")}</div>
          <div className="param-enum-row">
            <div className="param-enum-section">
              <div className="param-enum-group">
                {levels.map((lvl) => (
                  <button
                    key={lvl.id}
                    className={`enum-btn enum-btn--compact ${shownLevel === lvl.id ? "enum-btn--active" : ""}`}
                    disabled={lvl.id > visualMaxLevel}
                    onClick={() => onChange({ ...params, level: lvl.id })}
                  >
                    {lvl.id}
                  </button>
                ))}
              </div>
              {activeLevel && <div className="param-hint">{LEVEL_DESCRIPTIONS[activeLevel.id]}</div>}
              {visualMaxLevel < 4 && <div className="param-hint">{tr(`setup.levelRestriction.${currentVisualMode}`)}</div>}
            </div>

            {/* compare_apply never reads showEqual (see engine.js's
                compare_apply branch, which returns before the showEqual
                destructure below it) — both its task types need distinct
                numbers (a tied number breaks "choose one that fits" and
                "which slot does it go in"), so the toggle would just be
                dead UI there. */}
            {!isApplyMode && (
              <>
                <div className="param-enum-divider" />

                <div className="param-enum-section">
                  <button
                    className={`enum-btn enum-btn--compact ${params.showEqual ? "enum-btn--active" : ""}`}
                    onClick={() => onChange({ ...params, showEqual: !params.showEqual })}
                  >
                    =
                  </button>
                  <div className="param-hint">
                    {params.showEqual ? tr("setup.withEqual") : tr("setup.withoutEqual")}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {!isEvaluateFamily && !isDrawSignMode && !isFirstNumberMode && !isApplyMode && (
        <div className="param-row param-row--block">
          <div className="param-label">{tr("setup.teach")}</div>
          <div className="param-enum-section">
            <div className="param-enum-group">
              {QUESTION_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  className={`enum-btn ${params.question === opt.value ? "enum-btn--active" : ""}`}
                  onClick={() => onChange({ ...params, question: opt.value })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {activeQuestion && <div className="param-hint">{activeQuestion.hint}</div>}
          </div>
        </div>
      )}

      {isEvaluateFamily && (
        <EnumParam
          label={tr("setup.answerType")}
          options={["sign", "verbal"]}
          labels={{ sign: tr("setup.symbols"), verbal: tr("setup.answerWords") }}
          value={params.style ?? "sign"}
          onChange={(v) => onChange({ ...params, style: v })}
        />
      )}

      {isTestMode && (
        <NumberStepper
          label={tr("setup.examplesInTest")}
          value={params.examplesCount ?? 8}
          min={4}
          max={10}
          onChange={(v) => onChange({ ...params, examplesCount: v })}
        />
      )}

      {isFirstNumberMode && (
        <BooleanParam
          label={tr("setup.firstSecondLabels")}
          value={params.showLabels ?? true}
          onChange={(v) => onChange({ ...params, showLabels: v })}
        />
      )}

      {isApplyMode && (
        <EnumParam
          label={tr("setup.taskType")}
          options={["generate", "order"]}
          labels={{ generate: tr("setup.chooseNumber"), order: tr("setup.orderNumbers") }}
          value={params.taskType ?? "generate"}
          onChange={(v) => onChange({ ...params, taskType: v })}
        />
      )}

      {isApplyMode && params.taskType === "order" && (
        <NumberStepper
          label={tr("setup.numbersInTask")}
          value={params.numbersCount ?? 3}
          min={3}
          max={5}
          onChange={(v) => onChange({ ...params, numbersCount: v })}
        />
      )}

      {isApplyMode && params.taskType === "order" && (
        <EnumParam
          label={tr("setup.direction")}
          options={["asc", "desc"]}
          labels={{ asc: tr("setup.ascending"), desc: tr("setup.descending") }}
          value={params.orderDirection ?? "asc"}
          onChange={(v) => onChange({ ...params, orderDirection: v })}
        />
      )}

      {isVisualMode && (
        <div className="param-row param-row--block">
          <div className="param-label">{tr("setup.view")}</div>
          <div className="param-enum-section">
            <div className="param-enum-group">
              {VISUAL_MODES.map(({ value }) => (
                <button
                  key={value}
                  className={`enum-btn ${currentVisualMode === value ? "enum-btn--active" : ""}`}
                  onClick={() => handleVisualModeChange(value)}
                >
                  {VISUAL_LABELS[value]}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* «Сравни в жизни»: the verdict as a speech ladder — short → with the
          item → full (default, the step's target). The short ones are for a
          child who struggles to repeat the long sentence. */}
      {isRealLifeMode && (
        <EnumParam
          label={tr("setup.phrase")}
          options={REAL_LIFE_PHRASES}
          labels={Object.fromEntries(REAL_LIFE_PHRASES.map((v) => [v, tr(`setup.phrase.${v}`)]))}
          value={params.phrase ?? "full"}
          ordered
          hint={tr(`setup.phraseHint.${params.phrase ?? "full"}`)}
          onChange={(v) => onChange({ ...params, phrase: v })}
        />
      )}

      {/* «Всем хватает?» cards in turn with the scenes: «Всем детям хватает
          стульев?», then «Почему…?»; matching one to one only after a wrong
          answer. The hardest part of the mode for now, off by default. */}
      {isRealLifeMode && (
        <EnumParam
          label={tr("setup.enough")}
          options={ENOUGH_OPTIONS}
          labels={Object.fromEntries(ENOUGH_OPTIONS.map((v) => [v, tr(`setup.enough.${v}`)]))}
          value={normalizeEnoughOption(params.enough)}
          hint={tr(`setup.enoughHint.${normalizeEnoughOption(params.enough)}`)}
          onChange={(v) => onChange({ ...params, enough: v })}
        />
      )}

      {/* «Как лежат точки»: rows → scatter → lure, only where there is a pile
          of dots to judge (not pairs, not numbers). The lure brings «поровну»
          with it: its strongest task is an equal pair that looks unequal. */}
      {isVisualMode && DOT_LAYOUT_VIEWS.includes(currentVisualMode) && (
        <EnumParam
          label={tr("setup.dotLayout")}
          options={DOT_LAYOUTS}
          labels={Object.fromEntries(DOT_LAYOUTS.map((v) => [v, tr(`setup.dotLayout.${v}`)]))}
          value={params.dotLayout ?? "rows"}
          ordered
          hint={tr(`setup.dotLayoutHint.${params.dotLayout ?? "rows"}`)}
          onChange={(v) => onChange({ ...params, dotLayout: v, showEqual: v === "lure" ? true : params.showEqual })}
        />
      )}

      {!isFirstNumberMode && !isApplyMode && !isRealLifeMode && (
        // compare_first_number's own verdict is always spoken as words by
        // design ("Три меньше семи"), compare_apply has no left/right
        // verdict sentence at all, and compare_real_life's verdict is a
        // fixed character-based phrase — this toggle has no effect in any
        // of them, so don't expose a control that can't change anything
        // (same bug as compare_draw_sign's old "Что учим").
        <BooleanParam
          label={tr("setup.verbalAnswer")}
          hint={tr("setup.verbalHint")}
          value={params.wordsVerdict}
          disabled={multiMode}
          onChange={(v) => onChange({ ...params, wordsVerdict: v })}
        />
      )}
    </>
  );
}

export default function ParamsScreen({ drawingCard = null, onDrawingBack } = {}) {
  const { t: tr } = useUiTranslation();
  const { enabled: preview } = useTopicUiPreview();
  const wideSetup = useWideSetup();
  const setScreen              = useAppStore((s) => s.setScreen);
  const sessionReturnScreen    = useAppStore((s) => s.sessionReturnScreen);
  const setSessionReturnScreen = useAppStore((s) => s.setSessionReturnScreen);
  const activeTopicId          = useAppStore((s) => s.activeTopicId);
  const activeStudentId        = useAppStore((s) => s.activeStudentId);
  const activeTextId           = useAppStore((s) => s.activeTextId);
  const activeTextStored       = useAppStore((s) => s.activeText);
  const activeModeId           = useAppStore((s) => s.activeModeId);
  const topicRecords           = useAppStore((s) => s.topicRecords);
  const students               = useAppStore((s) => s.students);
  const studentTopicLinks      = useAppStore((s) => s.studentTopicLinks);
  const sessions               = useAppStore((s) => s.sessions);
  const adultPinHash           = useAppStore((s) => s.settings.adultPinHash);
  const patchSettings          = useAppStore((s) => s.patchSettings);
  const clearActiveSessionSnapshot = useAppStore((s) => s.clearActiveSessionSnapshot);

  const topicRecord = topicRecords.find((r) => r.meta.id === activeTopicId);
  const mode        = topicRecord?.modes.find((m) => m.id === activeModeId);
  const isFigureGrid = mode?.type === FIGURE_GRID_MODE;
  const gridCard = isFigureGrid ? topicRecord.cards.find(card => card.id === FIGURE_GRID_ID) : null;
  const isReading   = topicRecord?.meta.renderer === "reading";
  const isShortStories = activeTopicId === "reading_short_stories";
  const activeText  = isReading
    ? (topicRecord?.texts?.find((text) => text.id === activeTextId) ?? (activeTextStored?.id === activeTextId ? activeTextStored : null))
    : null;

  const linkKey = `${activeStudentId}_${activeTopicId}`;
  const link    = studentTopicLinks[linkKey] ?? {};

  const student   = students.find((s) => s.id === activeStudentId);
  const hasVideos = (student?.rewardVideos?.length ?? 0) > 0;

  const isComparison          = topicRecord?.meta.renderer === "comparison";
  const isReadingInstruction  = isReading && (activeText?.kind === "instruction" || activeText?.kind === "shopping_list");
  const isReadingSafeCode     = isReading && activeText?.kind === "safe_code";
  // Letter-recognition modes merged into propis from "Письменные буквы" (2026-09-29).
  const isLettersCase         = topicRecord?.meta.renderer === "propis2" && mode?.type === "letters_case";
  // Coordinate dictations need their own printable layout, so the print panel is
  // available for the directions variant only.
  const isSymmetryDrawPrint   = activeTopicId === "symmetry_draw" && ["mirror_draw", "repeat_draw"].includes(mode?.type);
  const isGraphicDictation   = activeTopicId === "symmetry_draw" && mode?.type === "graphic_dictation";
  const modeHasCategoryParam  = !!mode?.params?.category;
  const hideVideoReward       = mode?.hideVideoReward === true;
  const fixedRewardStreak     = mode?.fixedRewardStreak === true;

  const storyQuizStories = (topicRecord?.texts ?? [])
    .filter((text) => text.kind === "story")
    .map((text) => ({ ...text, title: getTopicTitle(text.title), lines: text.lines ?? [] }));

  if (isReadingInstruction) {
    return (
      <div className="screen">
        <div className="screen-header">
          <button
            className="back-btn"
            onClick={() => {
              setScreen(sessionReturnScreen ?? "texts");
              setSessionReturnScreen(null);
            }}
          ><BackArrowIcon /></button>
          <h1 className="screen-title">{getTopicTitle(activeText.title)}</h1>
        </div>
        {activeText.kind === "instruction"
          ? <RecipeStartParams topicId={activeTopicId} activeText={activeText} student={student} />
          : <InstructionParamsContent
              topicId={activeTopicId}
              textId={activeTextId}
              filePath={activeText.file}
              topicTitle={getInterfaceTopicTitle(topicRecord.meta.id, topicRecord.meta.title)}
              textTitle={getTopicTitle(activeText.title)}
              student={student}
              kind={activeText.kind}
              fixedPortions={activeText.fixedPortions ?? null}
            />
        }
      </div>
    );
  }

  if (isReadingSafeCode) {
    return (
      <div className="screen">
        <div className="screen-header">
          <button
            className="back-btn"
            onClick={() => {
              setScreen(sessionReturnScreen ?? "texts");
              setSessionReturnScreen(null);
            }}
          ><BackArrowIcon /></button>
          <h1 className="screen-title">{getTopicTitle(activeText.title)}</h1>
        </div>
        <SafeCodeParamsContent
          topicId={activeTopicId}
          topicTitle={getInterfaceTopicTitle(topicRecord.meta.id, topicRecord.meta.title)}
          textTitle={getTopicTitle(activeText.title)}
          student={student}
        />
      </div>
    );
  }

  function getInitialParams() {
    const saved = readModeParams(link.params, mode);
    if (isReading && activeText?.kind === "sentence_pool") {
      return { selectedLineIds: saved.selectedLineIds ?? null, group: mode?.group ?? null };
    }
    if (isComparison) {
      // compare_visual's own methodology recommends starting at level 1
      // (diff >= 5, most contrastive) — other modes keep the general default.
      const isVisualMode = activeModeId === "compare_visual";
      const defaultLevel = isVisualMode ? 1 : 2;
      // «Сравни и нажми» starts with pairs, and pairs come with «поровну».
      const visualMode = saved.visualMode ?? (isVisualMode ? "pairing" : "dots");
      // examplesCount is stored on the shared per-topic params object (this
      // link key isn't per-mode), but only "Контрольная работа" exposes a
      // control for it — force it to that mode's fixed shape on entry so a
      // value picked in one mode can't silently carry into another mode
      // that doesn't even show the control (e.g. "Сравни и поставь знак"
      // quietly running in worksheet mode because the student last set 4
      // examples in "Контрольная работа").
      const isTestMode = activeModeId === "compare_test";
      const examplesCount = isTestMode
        ? Math.max(4, Math.min(10, saved.examplesCount ?? 8))
        : 1;
      // Same per-topic-not-per-mode leakage guard as examplesCount above —
      // taskType only means anything in compare_apply.
      const isApplyMode = activeModeId === "compare_apply";
      const taskType = isApplyMode ? (saved.taskType ?? "generate") : "generate";
      const numbersCount = isApplyMode && taskType === "order"
        ? Math.max(3, Math.min(5, saved.numbersCount ?? 3))
        : 3;
      const orderDirection = isApplyMode && taskType === "order"
        ? (saved.orderDirection === "desc" ? "desc" : "asc")
        : "asc";
      return {
        level:         saved.level         ?? defaultLevel,
        question:      saved.question      ?? "more",
        showEqual:     saved.showEqual     ?? (isVisualMode && visualMode === "pairing"),
        wordsVerdict:  saved.wordsVerdict  ?? false,
        visualMode,
        dotLayout:     DOT_LAYOUTS.includes(saved.dotLayout) ? saved.dotLayout : "rows",
        phrase:        REAL_LIFE_PHRASES.includes(saved.phrase) ? saved.phrase : "full",
        enough:        normalizeEnoughOption(saved.enough),
        examplesCount,
        showLabels:    saved.showLabels    ?? true,
        style:         saved.style         ?? "sign",
        taskType,
        numbersCount,
        orderDirection,
        testRange:     TEST_RANGES.includes(saved.testRange) ? saved.testRange : 20,
      };
    }
    const modeParams = mode?.params ?? {};
    // Visual figure selections are deliberately namespaced by exercise inside
    // this object.  It is not a declared renderer option, so retain it while
    // normalizing the rest of the saved settings.
    const out = saved.figureFilters && typeof saved.figureFilters === "object"
      ? { figureFilters: saved.figureFilters }
      : {};
    for (const [key, def] of Object.entries(modeParams)) {
      if (def.type === "content_language") {
        out[key] = initialContentLanguage(topicRecord, mode.id, saved[key]);
        continue;
      }
      if (def.type === "concept_selector") continue;
      if (def.type === "sentence_list") {
        out[key] = saved[key] ?? [];
        continue;
      }
      if (def.type === "text_list") {
        out[key] = saved[key] ?? [];
        continue;
      }
      if (def.type === "text_upload") {
        out[key] = saved[key] ?? "";
        continue;
      }
      if (def.type === "story_quiz") {
        // Empty keeps the shared base text. A non-empty value is a personal
        // override in this student's topic settings.
        out[key] = saved[key] ?? "";
        continue;
      }
      if (def.type === "enum_multi") {
        out[key] = saved[key] ?? def.default ?? [];
        continue;
      }
      if (def.type === "column_operands") {
        // settings saved before 2026-11-15 carry the old «Разрядность» (digits)
        out[key] = resolveOperands({ operands: saved[key], digits: saved.digits });
        continue;
      }
      if (def.type === "column_regroup") continue; // draws carry / borrow, holds no value of its own
      if ((key === "carry" || key === "borrow") && mode?.type === "column_arithmetic") {
        // settings saved before 2026-11-26 carry one «Перенос / заём» (carryMode) for both actions
        out[key] = resolveRegroup(saved)[key];
        continue;
      }
      if (def.type === "dictation_numbers") {
        // settings saved before 2026-11-25 carry «Максимальное число» (maxNumber); with them the
        // other two settings of the cells change too (dictation.js resolveDictationParams)
        const resolved = resolveDictationParams(saved);
        out[key] = resolved.numbers;
        if (saved.operation == null && mode?.params?.operation) out.operation = resolved.operation;
        continue;
      }
      if (key === "stick" && mode?.type === "operation_result" && saved.stick == null) {
        // «Счётная палка» (2026-11-28) replaced «Кнопка счётного помощника» (showHelper) and a day-old
        // «Счётная палка на экране» (stickAlways): either one on reads as «Всегда на экране» (engine.js)
        out[key] = saved.showHelper || saved.stickAlways ? "always" : def.default;
        continue;
      }
      if (key === "crossTen" && mode?.type === "operation_audio") {
        // «Через десяток» saved before 2026-11-26 was none / cross / mixed (dictation.js)
        out[key] = resolveDictationParams(saved).crossTen;
        continue;
      }
      if (def.defaultFromUi && saved[key] == null) {
        // a language of the material that starts as the app's own (print_letters «Язык букв»); settings saved before
        // the choice existed stay in the declared default
        out[key] = Object.keys(saved).length ? def.default : uiLanguageDefault(def);
        continue;
      }
      out[key] = saved[key] ?? def.default ?? (def.type === "number" ? def.min : def.values?.[0]);
    }
    // «Видео в конце занятия» is not a declared mode option: kept with the params like figureFilters
    if (saved.videoAtEnd === true) out.videoAtEnd = true;
    if (isFigureGrid) {
      out.figureGrid = normalizeFigureGrid(saved.figureGrid ?? link.params?.byMode?.drawing_steps?.figureGrid);
    } else if (mode?.type === "drawing_steps" && saved.figureGrid) {
      out.figureGrid = saved.figureGrid;
    }
    if (isShortStories && activeModeId === "read_stories" && mode?.params?.selectedMicroStories) {
      out.storyStage = "micro";
      out.storyVideo = saved.storyVideo === true;
      out.storyVideoBar = [70, 80, 90, 100].includes(saved.storyVideoBar) ? saved.storyVideoBar : 80;
    }
    return mode?.type === "number_path" ? normalizeNumberPathParams(out) : out;
  }

  const [params,         setParams]        = useState(getInitialParams);
  const rewardPerPath = mode?.type === "number_path" && numberPathRewardPerCard(params.boardSize);
  const rewardPerMatrix = mode?.type === GRAPHIC_MATRIX_MODE;
  // Finger drawings earn a star when finished, so their strict switch is hidden (sessionEngine.js)
  const fingerDrawing = isFingerDrawingMode(mode?.type);
  // Mutually dependent settings (limitBy): a value that no longer fits the
  // other setting — «изменение до 10» with numbers up to 5 — becomes the
  // largest one that fits, and is saved that way.
  useEffect(() => {
    setParams((current) => applyParamLimits(mode?.params, current));
  }, [mode, params]);
  const selectedStoryQuizIds = getSelectedReadingStories(topicRecord, params).map((story) => story.id);
  const [videoReward,   setVideoReward]   = useState(hideVideoReward ? false : (link.videoRewardEnabled ?? true));
  const [answersPerStar, setAnswersPerStar] = useState(link.answersPerStar ?? 1);
  // «Видео в конце занятия» (owner, 2026-11-04): on top of the series videos, a session that ends on
  // its own offers «Смотреть видео» on the summary when it was gone through to the end. Kept with the
  // mode's params (link.params), so it rides the existing sync and lands in the session's paramsSnapshot.
  const isKitchen = isKitchenMode(mode?.type);
  const isWardrobe = mode?.type === CLOTHES_SORT && isWardrobeVariant(getSortVariant(params));
  const endsOnItsOwn = sessionEndsOnItsOwn(mode, topicRecord?.meta.renderer);
  const studentRewardSettings = effectiveRewardSettings(student?.rewardSettings);
  const rewardLossMode = studentRewardSettings.lossMode;
  // «Строгий подсчёт» — per topic, before the lesson, on the «Видеоприз» plate (owner, 2026-11-04): on —
  // stars burn by the student's rule (one / all), off — they do not burn. On unless switched off.
  const [strictStars, setStrictStars] = useState(link.strictStars ?? mode?.rewardDefaults?.strictStars ?? true);
  const [showModeInfo,   setShowModeInfo]    = useState(false);
  const [showPinGate,    setShowPinGate]     = useState(false);
  const [activeInfo,     setActiveInfo]      = useState(null);
  // Flash cards are an ungraded introduction. A video for repeatedly tapping
  // through them would look like a reward for guessing, not for learning.
  const isNavigatorFlashCards = activeTopicId === "symmetry_draw"
    && activeModeId === "navigator_learning"
    && params.learningExercise === "cards";
  // Every propis mode is evaluation:"none" already, so buildRewardProgress's own
  // mode.evaluation !== "none" check already keeps the reward video from ever firing here --
  // the toggle below was just dead UI for this topic (2026-09-15, user request: remove it
  // outright, not merely disable it). Диктант's own video-reward option is a separate,
  // mode-scoped param (mode.params.videoRewardEnabled) rendered through the generic
  // renderParam() path below -- that path isn't gated by isPropis at all, so it already
  // surfaces correctly without touching this flag (confirmed via a live dev-preview render).
  // Scoped to the evaluation:"none" modes: the letter-recognition modes merged in from
  // "Письменные буквы" (2026-09-29) are auto-evaluated and keep the video reward they had there.
  const isPropis = topicRecord?.meta.renderer === "propis2" && mode?.evaluation === "none";

  const allModes = topicRecord?.modes ?? [];
  // Shared reading is deliberately not a rewarded exercise. The separate
  // "Проверяем рассказ" mode keeps its video-bonus settings.
  const isShortStoriesReadingMode = isShortStories && activeModeId === "read_stories";
  // This deck chooses its stories on this screen. Sending the user back to the
  // generic text picker creates a loop, because that picker deliberately skips
  // itself for this combined-stories mode. Go home instead so another topic can
  // be chosen.
  const modeBackScreen = isShortStories || allModes.length > 1 ? "modes" : isReading ? "texts" : "home";

  if (!topicRecord || !mode) {
    return (
      <div className="screen">
        <div className="screen-header">
          <button className="back-btn" onClick={() => setScreen("modes")}><BackArrowIcon /></button>
          <h1 className="screen-title">{tr("setup.title")}</h1>
        </div>
        <div className="empty-state"><div className="empty-state__text">{tr("setup.noMode")}</div></div>
      </div>
    );
  }

  const allConcepts        = deriveConcepts(getConceptCards(topicRecord, mode, params));
  const modeSelectedConceptIds = readModeSelectedConceptIds(topicRecord, mode, link.selectedConceptIds?.length ? link.selectedConceptIds : null, params);
  const selectedConceptIds = modeSelectedConceptIds ?? allConcepts.map((c) => c.conceptId);
  const isMyPeople = topicRecord?.meta?.renderer === "my_people";
  const myPeopleReadiness = isMyPeople ? myPeopleModeReadiness(mode, student, params) : null;
  const myPeopleReady = !isMyPeople || myPeopleReadiness.ready;

  // Concept range filter — only in "Считаем на пальцах" mode
  const fcountCards    = activeModeId === "fingers_count"
    ? (topicRecord.cards ?? []).filter(c => c.params?.mode === "fingers_count")
    : [];
  const le5ConceptIds  = fcountCards.filter(c => c.params.a <= 5 && c.params.b <= 5).map(c => c.conceptId);
  const gt5ConceptIds  = fcountCards.filter(c => c.params.a > 5  || c.params.b > 5).map(c => c.conceptId);
  const showRangeFilter = fcountCards.length > 0 && le5ConceptIds.length > 0 && gt5ConceptIds.length > 0;

  const activeCFilter = (() => {
    const sel = link.selectedConceptIds;
    if (!sel || sel.length === 0) return "all";
    const selStr = [...sel].sort().join(",");
    if (selStr === allConcepts.map(c => c.conceptId).sort().join(",")) return "all";
    if (selStr === [...le5ConceptIds].sort().join(",")) return "le5";
    if (selStr === [...gt5ConceptIds].sort().join(",")) return "gt5";
    return null;
  })();

  function applyConceptFilter(filter) {
    const ids = filter === "all" ? null : filter === "le5" ? le5ConceptIds : gt5ConceptIds;
    persistStudentTopicLink(activeStudentId, activeTopicId, { selectedConceptIds: ids });
  }
  const modeTitle          = getModeTitle(mode);
  const modeInstruction    = getModeInstruction(mode);
  const modeGoal           = getModeGoal(mode);
  const { markSessionStart } = useTimer();

  function openPinGate() {
    if (topicRecord?.languageContract && !availableContentLanguages(topicRecord, mode?.id).includes(topicLanguageForStudent(topicRecord))) return;
    if (isReading && !activeText) {
      setScreen("texts");
      return;
    }
    if (isShortStoriesReadingMode && hasVideos && params.storyVideo) {
      setShowPinGate(true);
      return;
    }
    const bypassPin = (mode?.type === "story_forms" && !hasVideos) || mode?.requirePin === false || mode?.type === "daily_sentences" || isPropis;
    if (!shouldRequestSessionStartPin({ videoRewardEnabled: videoReward && !isNavigatorFlashCards, bypassPin })) {
      launchSession();
      return;
    }
    setShowPinGate(true);
  }

  function launchSession(verseIndex) {
    setShowPinGate(false);
    markSessionStart();

    // If the parent came here mid-session (Настройки button) and actually changed
    // something, an active-session snapshot for this exact student/topic/mode still
    // matches on identity and would otherwise silently resurrect the old task list and
    // old answersPerStar/strictStars. An unchanged round-trip (just opened Настройки
    // and left) must still resume normally, so only clear when settings really differ.
    const launchParams = mode.type === "verses" ? {verseIndex} : drawingCard ? { ...params, drawingCardId: drawingCard.id } : params;
    const baseline = {
      params: drawingCard ? { ...getInitialParams(), drawingCardId: readModeParams(link.params, mode).drawingCardId } : getInitialParams(),
      videoRewardEnabled: hideVideoReward ? false : (link.videoRewardEnabled ?? true),
      rewardLossMode,
      answersPerStar: link.answersPerStar ?? 1,
      strictStars: link.strictStars ?? mode?.rewardDefaults?.strictStars ?? true,
    };
    const current = { params: launchParams, videoRewardEnabled: hideVideoReward ? false : videoReward, answersPerStar, strictStars, rewardLossMode };
    if (((drawingCard || isFigureGrid) && sessionReturnScreen !== 'session') || sessionSettingsChanged(current, baseline)) {
      clearActiveSessionSnapshot();
      getDb().then((db) => clearPersistedActiveSessionSnapshot(db)).catch(() => {});
    }

    persistStudentTopicLink(activeStudentId, activeTopicId, {
      params: writeModeParams(topicRecord.languageContract ? { ...link.params, topicContentLanguage: topicLanguageForStudent(topicRecord) } : link.params, mode, launchParams),
      ...(!isFigureGrid && { videoRewardEnabled: hideVideoReward ? false : videoReward }),
      answersPerStar,
      strictStars,
    });
    setScreen("session");
    setSessionReturnScreen(null);
  }

  async function handleSetPin(hash) {
    patchSettings({ adultPinHash: hash });
    const db = await getDb();
    await kv.set(db, "settings", { ...useAppStore.getState().settings, adultPinHash: hash });
    api.patch("/account/settings", { adultPinHash: hash }).catch(() => {});
  }

  const isDailyOrientation = topicRecord?.meta.renderer === "daily_orientation";
  // "Важные даты" live on the student, not in these params; keep the
  // settings edited so far before leaving for them (they'd otherwise be
  // re-read from the last saved link on the way back).
  // Same for «Окружение ребёнка»: the tab that fixes this mode's gap, then
  // back here.
  function openMyPeopleProfile() {
    persistStudentTopicLink(activeStudentId, activeTopicId, { params });
    openMyPeopleSettings({ studentId: activeStudentId, returnScreen: "params", tab: myPeopleReadiness?.tab });
  }

  function openImportantDates() {
    persistStudentTopicLink(activeStudentId, activeTopicId, { params });
    const state = useAppStore.getState();
    state.setEditingStudentId(activeStudentId);
    state.setImportantDatesReturnScreen("params");
    setScreen("important_dates_settings");
  }
  const dailyOrientationContentKeys = [
    "showWeekday",
    "showDayOfMonth",
    "showMonth",
    "showSeason",
    "showDaypart",
    "showWeather",
    "showAnalogClock",
    "showTimeWords",
    "showDigitalTime",
  ];
  const dailyOrientationContentCount = isDailyOrientation
    ? dailyOrientationContentKeys.filter((key) => params[key] ?? mode?.params?.[key]?.default).length
    : 0;

  const paramsContent = isReading ? (
    <>
      {activeText?.kind !== "sentence_pool" && !isShortStories && (
        <div className="param-row param-row--block">
          <div className="param-label">{tr("setup.text")}</div>
          <div className="param-concept-col">
            <div className="param-hint">{getTopicTitle(activeText?.title) || tr("home.notSelected")}</div>
            <button className="link-btn" onClick={() => setScreen("texts")}>{tr("setup.edit")}</button>
          </div>
        </div>
      )}
      {activeText?.kind === "sentence_pool" && (
        <SentencePoolSelector
          lines={(activeText.lines ?? []).filter((l) => !mode?.group || l.group === mode.group)}
          value={params.selectedLineIds ?? null}
          onChange={(v) => setParams((p) => ({ ...p, selectedLineIds: v }))}
        />
      )}
      {Object.entries(mode.params ?? {}).map(([key, def]) => {
        // (a choice of one: «Мои языки» left a single language — propis2/myLanguagesView.js)
        if (def.hidden) return null;
        if (def.showWhen && !Object.entries(def.showWhen).every(([condition, expected]) => showWhenMatches(
          params[condition] ?? mode.params[condition]?.default, expected,
        ))) return null;
        if (def.type === "story_quiz") {
          return (
            <StoryQuizEditorParam
              key={key}
              value={params[key] ?? ""}
              defaultText={topicRecord?.storyQuiz?.defaultText ?? ""}
              previousDefaultTexts={topicRecord?.storyQuiz?.previousDefaultTexts}
              stories={storyQuizStories}
              selectedStoryIds={selectedStoryQuizIds}
              onChange={(value) => setParams((current) => ({ ...current, [key]: value }))}
            />
          );
        }
        if (def.type === "enum_multi") {
          if (isShortStories && key === "selectedMicroStories") {
            return (
              <MicroStoryShelf
                key={key}
                topicId={activeTopicId}
                stories={topicRecord?.texts ?? []}
                options={def.values}
                value={params[key] ?? def.default ?? []}
                onChange={(v) => setParams((p) => ({ ...p, [key]: v }))}
              />
            );
          }
          if (isShortStories && ["selectedStories", "selectedMicroStories"].includes(key)) {
            return (
              <StorySelectionParam
                key={key}
                options={def.values}
                labels={setupLabels(def.labels)}
                value={params[key] ?? def.default ?? []}
                onChange={(v) => setParams((p) => ({ ...p, [key]: v }))}
                info={setupInfo(def.info)}
                onShowInfo={setActiveInfo}
              />
            );
          }
          return (
            <EnumMultiParam
              key={key}
              label={setupText(def.label) || key}
              options={def.values}
              labels={setupLabels(def.labels)}
              value={params[key] ?? def.default ?? []}
              onChange={(v) => setParams((p) => ({ ...p, [key]: v }))}
              info={setupInfo(def.info)}
              onShowInfo={setActiveInfo}
            />
          );
        }
        if (def.type === "enum") {
          return (
            <EnumParam
              key={key}
              label={setupText(def.label) || key}
              options={allowedEnumValues(def, params, mode.params)}
              labels={setupLabels(def.labels)}
              value={params[key] ?? def.default}
              onChange={(v) => setParams((p) => ({ ...p, [key]: v }))}
              disabledValues={def.disabledValues}
              info={setupInfo(def.info)}
              onShowInfo={setActiveInfo}
              ordered={def.ordered === true}
              hint={setupText(def.hint) || ""}
            />
          );
        }
        if (def.type === "multi") {
          return (
            <MultiParam
              key={key}
              label={setupText(def.label) || key}
              options={def.values}
              labels={setupLabels(def.labels)}
              value={Array.isArray(params[key]) && params[key].length ? params[key] : def.default}
              onChange={(v) => setParams((p) => ({ ...p, [key]: v }))}
              info={setupInfo(def.info)}
              onShowInfo={setActiveInfo}
              hint={setupText(def.hint) || ""}
            />
          );
        }
        if (def.type === "boolean") {
          return (
            <BooleanParam
              key={key}
              label={setupText(def.label) || key}
              hint={setupText(def.hint) || ""}
              value={params[key] ?? def.default ?? false}
              disabled={def.dependsOn ? !params[def.dependsOn] : false}
              onChange={(v) => setParams((p) => ({ ...p, [key]: v }))}
              info={setupInfo(def.info)}
              onShowInfo={setActiveInfo}
            />
          );
        }
        return null;
      })}
    </>
  ) : isLettersCase ? (
    <>
      {/* a propis2 deck with several writing languages: the language of the cards (propis2/languages.js) */}
      {mode?.params?.writingLang?.type === "enum" && !mode.params.writingLang.hidden && (
        <EnumParam
          label={setupText(mode.params.writingLang.label) || "Язык"}
          options={mode.params.writingLang.values}
          labels={setupLabels(mode.params.writingLang.labels)}
          value={params.writingLang ?? mode.params.writingLang.default}
          onChange={(v) => setParams((p) => ({ ...p, writingLang: v }))}
        />
      )}
      {/* …and its writing style, when that language has several (English: print / British, docs/latin-letters.md) */}
      {mode?.params?.writingStyle?.type === "enum" && (() => {
        const langId = params.writingLang ?? mode.params.writingLang?.default;
        const styles = (topicRecord?.languages ?? []).find((l) => l.id === langId)?.styles ?? [];
        if (styles.length < 2) return null;
        const ids = styles.map((st) => st.id);
        return (
          <EnumParam
            label={setupText(mode.params.writingStyle.label) || "Стиль письма"}
            options={ids}
            labels={Object.fromEntries(styles.map((st) => [st.id, st.title]))}
            value={ids.includes(params.writingStyle) ? params.writingStyle : ids[0]}
            onChange={(v) => setParams((p) => ({ ...p, writingStyle: v }))}
          />
        );
      })()}
      <LetterGlyphProvider cards={topicRecord.cards}>
        <LettersCaseParams params={params} onChange={setParams} />
      </LetterGlyphProvider>
    </>
  ) : isComparison ? (
    <ComparisonParams params={params} onChange={setParams} />
  ) : isGraphicDictation ? (
    <>
      <FigureDifficultyParam
        topicRecord={topicRecord} mode={mode} params={params} onChange={setParams} onShowInfo={setActiveInfo}
        sessions={sessions} studentId={activeStudentId} topicId={activeTopicId}
      >
        <FigurePickerParam topicRecord={topicRecord} mode={mode} params={params} onChange={setParams} />
      </FigureDifficultyParam>
      <EnumParam
        label={tr("setup.buildDrawing")}
        options={["directions", "coordinates"]}
        labels={{ directions: tr("setup.byDirection"), coordinates: tr("setup.byCoordinate") }}
        value={params.dictationCommand ?? "directions"}
        onChange={(v) => setParams((p) => ({ ...p, dictationCommand: v }))}
        info={setupInfo(mode?.params?.dictationCommand?.info)}
        onShowInfo={setActiveInfo}
      />
      <div className="param-plate">
        <BooleanParam
          label={tr("setup.commandText")}
          value={params.showCommandText ?? true}
          onChange={(v) => setParams((p) => ({ ...p, showCommandText: v }))}
          info={setupInfo(mode?.params?.showCommandText?.info)}
          onShowInfo={setActiveInfo}
        />
        {(params.dictationCommand ?? "directions") === "directions" && (
          <BooleanParam
            label={tr("setup.directionArrow")}
            value={params.showArrow ?? true}
            onChange={(v) => setParams((p) => ({ ...p, showArrow: v }))}
            info={setupInfo(mode?.params?.showArrow?.info)}
            onShowInfo={setActiveInfo}
          />
        )}
        <BooleanParam
          label={tr("setup.voiceCommand")}
          value={params.playCommandVoice ?? true}
          onChange={(v) => setParams((p) => ({ ...p, playCommandVoice: v }))}
          info={setupInfo(mode?.params?.playCommandVoice?.info)}
          onShowInfo={setActiveInfo}
        />
      </div>
      {(params.dictationCommand ?? "directions") === "directions" && (
        <SymmetryDrawPrintParams topicRecord={topicRecord} mode={mode} params={params} />
      )}
    </>
  ) : isSymmetryDrawPrint ? (
    <>
      <FigureDifficultyParam
        topicRecord={topicRecord} mode={mode} params={params} onChange={setParams} onShowInfo={setActiveInfo}
        sessions={sessions} studentId={activeStudentId} topicId={activeTopicId}
      >
        <FigurePickerParam topicRecord={topicRecord} mode={mode} params={params} onChange={setParams} />
      </FigureDifficultyParam>
      <SymmetryDrawPrintParams topicRecord={topicRecord} mode={mode} params={params} />
    </>
  ) : (
    <>
      {!drawingCard && !isShortStories && !modeHasCategoryParam && !mode?.hideConceptPicker && preview && (
        // New interface: how many cards go into the lesson, no mastery dots —
        // those stay on the picker «Изменить» opens (owner, 2026-11-18).
        <button type="button" className="param-row topic-ui-param-pick" onClick={() => setScreen("concepts")}>
          <span className="topic-ui-param-pick__copy">
            {/* A topic whose cards are letters names them so (meta.conceptNoun) and, with
                meta.showSelectedConcepts, shows the chosen ones themselves (2026-11-19). */}
            <span className="param-label">{tr(topicRecord?.meta?.conceptNoun === "letters" ? "setup.letters" : "setup.cards")}</span>
            {topicRecord?.meta?.showSelectedConcepts ? (
              <span className="param-concept-chips">
                {allConcepts.filter((c) => selectedConceptIds.includes(c.conceptId)).map((c) => (
                  <span key={c.conceptId} className="param-concept-chip">{c.label ?? c.conceptId}</span>
                ))}
              </span>
            ) : (
            <span className="topic-ui-param-pick__value">
              {selectedConceptIds.length === allConcepts.length
                ? tr("setup.cardsAll", { count: allConcepts.length })
                : tr("setup.selectionOf", { selected: selectedConceptIds.length, total: allConcepts.length })}
            </span>
            )}
          </span>
          <span className="topic-ui-param-pick__action">{tr("setup.edit")}<ChevronRightIcon size={15} /></span>
        </button>
      )}
      {!drawingCard && !isShortStories && !modeHasCategoryParam && !mode?.hideConceptPicker && !preview && (
        <div className="param-row param-row--block">
          <div className="param-label">{tr(topicRecord?.meta?.conceptNoun === "letters" ? "setup.letters" : "setup.concepts")}</div>
          <div className="param-concept-col">
            {/* «Буквы и звуки» (meta.showSelectedConcepts): the chosen letters themselves,
                so the adult sees what the lesson is built from (teacher's request, 2026-11-19). */}
            {topicRecord?.meta?.showSelectedConcepts ? (
              <div className="param-concept-chips">
                {allConcepts.filter((c) => selectedConceptIds.includes(c.conceptId)).map((c) => (
                  <span key={c.conceptId} className="param-concept-chip">{c.label ?? c.conceptId}</span>
                ))}
              </div>
            ) : (
            <div className="param-concept-dots">
              {allConcepts.map((c) => (
                <ConceptDot
                  key={c.conceptId}
                  level={computeConceptLevel(sessions, activeStudentId, activeTopicId, c.conceptId)}
                  size={10}
                />
              ))}
            </div>
            )}
            <div className="param-concept-row">
              <span className="param-hint">{tr("setup.selectionOf", { selected: selectedConceptIds.length, total: allConcepts.length })}</span>
              <button className="link-btn" onClick={() => setScreen("concepts")}>{tr("setup.edit")}</button>
            </div>
          </div>
        </div>
      )}
      {/* fingers_count's quick range filter still narrows selectedConceptIds under the
          hood, but stands on its own now that hideConceptPicker hides the full concept
          picker (dots grid) for this mode — the parent never needs to see 88 topic-wide
          concept dots to pick "small numbers only". showRangeFilter is only ever true
          for fingers_count (see fcountCards above), which always sets hideConceptPicker,
          so this is the only place it can still render. */}
      {showRangeFilter && (
        <div className="param-row param-row--block">
          <ParamLabel
            label={tr("setup.numberRange")}
            info={{
              text: tr("setup.numberRangeInfo"),
              tip: tr("setup.numberRangeTip"),
            }}
            onShowInfo={setActiveInfo}
          />
          <div className="param-enum-group">
            {[{ key: "all", label: tr("setup.all") }, { key: "le5", label: "≤5" }, { key: "gt5", label: ">5" }].map(({ key, label }) => (
              <button key={key}
                className={`enum-btn enum-btn--compact ${activeCFilter === key ? "enum-btn--active" : ""}`}
                onClick={() => applyConceptFilter(key)}>
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
      {(() => {
        if (isDailyOrientation) {
          return <DailyOrientationSettings params={params} setParams={setParams} student={student} onOpenImportantDates={openImportantDates} />;
        }
        function renderParam(key, def) {
          const isNumberPath = mode.type === "number_path";
          if(mode?.type==='drawing_coloring'&&['penWidth','outsideTolerance','fillTarget'].includes(key)&&def.type==='number') {
            return <DrawingColoringSlider key={key} kind={key} definition={def} params={params} onChange={value=>setParams(previous=>({...previous,[key]:value}))}/>;
          }
          if (def.type === "concept_selector" || def.type === "content_language") return null;
          if (def.showWhen && !Object.entries(def.showWhen).every(([condKey, condVal]) => showWhenMatches(params[condKey] ?? mode.params?.[condKey]?.default, condVal))) return null;
          const isDisabled = def.disabledWhen
            ? Object.entries(def.disabledWhen).some(([condKey, condValue]) => (params[condKey] ?? mode.params?.[condKey]?.default) === condValue)
            : false;
          if (def.type === "number") {
            return (
              <NumberStepper
                key={key}
                label={setupText(def.label) || key}
                value={params[key] ?? def.default}
                min={isNumberPath
                  ? (key === "maxNumber" ? params.minNumber : numberPathMinForBoard(params.boardSize))
                  : def.min}
                max={isNumberPath && key === "minNumber" ? params.maxNumber : def.max}
                onChange={(v) => setParams((p) => {
                  const updated = { ...p, [key]: v };
                  return isNumberPath ? normalizeNumberPathParams(updated) : updated;
                })}
                info={setupInfo(def.info)}
                onShowInfo={setActiveInfo}
                disabled={isDisabled}
              />
            );
          }
          if (def.type === "levels") {
            return <LevelsParam key={key} def={def} value={params[key]} onChange={(v) => setParams((p) => ({ ...p, [key]: v }))} />;
          }
          if (def.type === "multi") {
            return (
              <MultiParam
                key={key}
                label={setupText(def.label) || key}
                options={def.values}
                labels={setupLabels(def.labels)}
                value={Array.isArray(params[key]) && params[key].length ? params[key] : def.default}
                onChange={(v) => setParams((p) => ({ ...p, [key]: v }))}
                disabled={isDisabled}
                info={setupInfo(def.info)}
                onShowInfo={setActiveInfo}
                hint={setupText(def.hint) || ""}
              />
            );
          }
          if (def.type === "enum" || def.type === "content_language") {
            return (
              <EnumParam
                key={key}
                label={setupText(def.label) || key}
                options={isNumberPath && key === "boardSize"
                  ? numberPathBoardSizes(params.maxNumber)
                  : allowedEnumValues(def, params, mode.params)}
                labels={setupLabels(def.labels)}
                // (a saved value no longer offered — a propis2 style of another language, «Мои языки» changed, a value switched off by `disabledValues` — shows the default)
                value={Array.isArray(def.values) && params[key] !== undefined && (!def.values.includes(params[key]) || def.disabledValues?.includes(params[key])) ? def.default : (params[key] ?? def.default)}
                onChange={(v) => setParams((p) => {
                  const updated = { ...p, [key]: v };
                  return isNumberPath && key === "boardSize" ? normalizeNumberPathParams(updated) : updated;
                })}
                disabledValues={def.disabledValues}
                disabled={isDisabled}
                compact={def.compact}
                info={setupInfo(def.info)}
                onShowInfo={setActiveInfo}
                ordered={def.ordered === true}
                hint={setupText(def.hint) || ""}
              />
            );
          }
          if (def.type === "story_picker") {
            return (
              <DictationStoriesParam
                key={key}
                def={{ ...def, key }}
                params={params}
                setParams={setParams}
                topicRecord={topicRecord}
                label={setupText(def.label) || key}
                info={setupInfo(def.info)}
                onShowInfo={setActiveInfo}
                ParamLabel={ParamLabel}
              />
            );
          }
          if (def.type === "tag_cloud" || def.type === "item_picker") {
            const Param = def.type === "tag_cloud" ? WordTagsParam : WordPickerParam;
            return (
              <Param
                key={key}
                def={{ ...def, key }}
                params={params}
                setParams={setParams}
                mode={mode}
                topicRecord={topicRecord}
                label={setupText(def.label) || key}
                info={setupInfo(def.info)}
                onShowInfo={setActiveInfo}
              />
            );
          }
          if (def.type === "column_regroup") {
            return (
              <RegroupParam
                key={key}
                label={setupText(def.label) || key}
                labels={setupLabels(def.labels)}
                operation={params.operation ?? mode.params?.operation?.default}
                regroup={resolveRegroup(params)}
                onChange={(r) => setParams((p) => ({ ...p, ...r }))}
                info={setupInfo(def.info)}
                onShowInfo={setActiveInfo}
              />
            );
          }
          if (def.type === "column_operands") {
            const label = setupText(def.label) || key;
            return (
              <ColumnOperandsParam
                key={key}
                label={label}
                labelNode={<ParamLabel label={label} info={setupInfo(def.info)} onShowInfo={setActiveInfo} />}
                value={params[key]}
                operation={params.operation ?? mode.params?.operation?.default}
                regroup={resolveRegroup(params)}
                onOperationChange={(v) => setParams((p) => ({ ...p, operation: v }))}
                onChange={(v) => setParams((p) => ({ ...p, [key]: v }))}
              />
            );
          }
          if (def.type === "dictation_numbers") {
            const label = setupText(def.label) || key;
            return (
              <DictationNumbersParam
                key={key}
                label={label}
                labelNode={<ParamLabel label={label} info={setupInfo(def.info)} onShowInfo={setActiveInfo} />}
                value={params[key]}
                operation={params.operation ?? mode.params?.operation?.default}
                crossTen={params.crossTen ?? mode.params?.crossTen?.default}
                onOperationChange={(v) => setParams((p) => ({ ...p, operation: v }))}
                onChange={(v) => setParams((p) => ({ ...p, [key]: v }))}
              />
            );
          }
          if (def.type === "enum_multi") {
            return (
              <EnumMultiParam
                key={key}
                label={setupText(def.label) || key}
                options={def.values}
                labels={setupLabels(def.labels)}
                value={params[key] ?? def.default ?? []}
                onChange={(v) => setParams((p) => ({ ...p, [key]: v }))}
                info={setupInfo(def.info)}
                onShowInfo={setActiveInfo}
              />
            );
          }
          if (def.type === "number") {
            return (
              <NumberStepper
                key={key}
                label={setupText(def.label) || key}
                value={params[key] ?? def.default ?? def.min}
                min={def.min}
                max={def.max}
                onChange={(v) => setParams((p) => ({ ...p, [key]: v }))}
                info={setupInfo(def.info)}
                onShowInfo={setActiveInfo}
              />
            );
          }
          if (def.type === "boolean") {
            const value = params[key] ?? def.default ?? false;
            const isLastDailyOrientationContent = isDailyOrientation
              && dailyOrientationContentKeys.includes(key)
              && value
              && dailyOrientationContentCount <= 1;
            return (
              <BooleanParam
                key={key}
                label={setupText(def.label) || key}
                hint={setupText(def.hint) || ""}
                value={value}
                disabled={(def.dependsOn ? !params[def.dependsOn] : false) || isLastDailyOrientationContent}
                onChange={(v) => setParams((p) => ({ ...p, [key]: v }))}
                info={setupInfo(def.info)}
                onShowInfo={setActiveInfo}
              />
            );
          }
          if (def.type === "visual_boolean") {
            return (
              <VisualBooleanParam
                key={key}
                label={setupText(def.label) || key}
                offLabel={setupText(def.offLabel) || tr("setup.off")}
                value={params[key] ?? def.default ?? false}
                disabled={def.dependsOn ? !params[def.dependsOn] : false}
                onChange={(v) => setParams((p) => ({ ...p, [key]: v }))}
                info={setupInfo(def.info)}
                onShowInfo={setActiveInfo}
              />
            );
          }
          if (def.type === "sentence_list") {
            const predefined = topicRecord?.sentences ?? [];
            return (
              <SentenceListParam
                key={key}
                label={setupText(def.label) || key}
                predefined={predefined}
                value={params[key] ?? []}
                onChange={(v) => setParams((p) => ({ ...p, [key]: v }))}
              />
            );
          }
          if (def.type === "text_list") {
            const predefined = topicRecord?.texts ?? [];
            return (
              <TextListParam
                key={key}
                label={setupText(def.label) || key}
                predefined={predefined}
                maxLength={def.maxLength}
                value={params[key] ?? []}
                onChange={(v) => setParams((p) => ({ ...p, [key]: v }))}
              />
            );
          }
          if (def.type === "text_upload") {
            return (
              <TextUploadParam
                key={key}
                label={setupText(def.label) || key}
                maxLength={def.maxLength}
                value={params[key] ?? ""}
                onChange={(v) => setParams((p) => ({ ...p, [key]: v }))}
              />
            );
          }
          if (def.type === "free_text") {
            return (
              <FreeTextParam
                key={key}
                label={setupText(def.label) || key}
                hint={setupText(def.hint)}
                value={params[key] ?? def.default ?? ""}
                onChange={(v) => setParams((p) => ({ ...p, [key]: v }))}
                rows={def.rows}
                placeholder={def.placeholder?.ru}
              />
            );
          }
          return null;
        }

        // (a choice of one is not shown: «Мои языки» left a single language — propis2/myLanguagesView.js; a propis2 deck's writing style:
        // only the styles of the language picked above, as «Строчная и заглавная» does)
        const styleOfLang = (def) => {
          const langId = params.writingLang ?? mode.params.writingLang?.default;
          const own = (topicRecord?.languages ?? []).find((l) => l.id === langId)?.styles?.map((st) => st.id) ?? [];
          const values = (def.values ?? []).filter((v) => own.includes(v));
          return values.length < 2 ? { ...def, hidden: true } : { ...def, values, default: values.includes(def.default) ? def.default : values[0] };
        };
        const allEntries = Object.entries(mode.params ?? {})
          .map(([key, def]) => [key, key === "writingStyle" && topicRecord?.meta?.renderer === "propis2" && def.type === "enum" ? styleOfLang(def) : def])
          .filter(([, def]) => !def.hidden);
        const ungrouped  = allEntries.filter(([, def]) => !def.section);
        const sectionMap = {};
        for (const [key, def] of allEntries) {
          if (def.section) {
            if (!sectionMap[def.section]) sectionMap[def.section] = [];
            sectionMap[def.section].push([key, def]);
          }
        }

        // `block` (CheckBlock): rendered once, where its first visible member stands
        const shown = (def) => !def.showWhen || Object.entries(def.showWhen).every(([k, v]) => showWhenMatches(params[k] ?? mode.params?.[k]?.default, v));
        const blockDone = new Set();
        const renderEntry = ([key, def]) => {
          if (!def.block || def.type !== "boolean") return renderParam(key, def);
          if (!shown(def)) return null;
          const name = setupText(def.block);
          if (blockDone.has(name)) return null;
          blockDone.add(name);
          const items = ungrouped.filter(([, d]) => d.block && d.type === "boolean" && setupText(d.block) === name && shown(d)).map(([k, d]) => ({
            key: k, label: setupText(d.label) || k, value: params[k] ?? d.default ?? false, disabled: d.dependsOn ? !params[d.dependsOn] : false,
            onChange: (v) => setParams((p) => ({ ...p, [k]: v })), info: setupInfo(d.info), onShowInfo: setActiveInfo,
          }));
          return <CheckBlock key={`block:${name}`} title={name} items={items} />;
        };

        return (
          <>
            {ungrouped.map(renderEntry)}
            {Object.entries(sectionMap).map(([sectionName, entries]) => (
              <div key={sectionName} className="param-section">
                <div className="param-section__header">{setupText(sectionName)}</div>
                {entries.map(([key, def]) => renderParam(key, def))}
              </div>
            ))}
          </>
        );
      })()}
    </>
  );

  const hasSentenceListParam = Object.values(mode?.params ?? {}).some((d) => d.type === "sentence_list");
  const sentenceListEmpty = hasSentenceListParam && (params.sentences ?? []).length === 0;
  const hasTextListParam = Object.values(mode?.params ?? {}).some((d) => d.type === "text_list");
  const textListEmpty = hasTextListParam && (params.texts ?? []).length === 0;
  const poolEmpty = isReading && activeText?.kind === "sentence_pool" && Array.isArray(params.selectedLineIds) && params.selectedLineIds.length === 0;
  const storyQuizValidation = mode?.type === "story_quiz"
    ? validateStoryQuizText(
        mergeStoryQuizText(topicRecord?.storyQuiz?.defaultText, params.storyQuizText, topicRecord?.storyQuiz?.previousDefaultTexts),
        storyQuizStories,
        selectedStoryQuizIds,
      )
    : null;
  const isManualFigureSetTooSmall = topicRecord?.meta?.id === "symmetry_draw"
    && ["mirror_draw", "repeat_draw", "graphic_dictation"].includes(mode?.type)
    && getFigureFilter(params, mode).type === "manual"
    && !hasMinimumFigureSelection(
      getConceptCards(topicRecord, mode, params).length,
      getConceptCards(topicRecord, mode, withFigureFilter(params, mode, { type: "difficulty", difficulty: "all" })).length,
    );
  // A mode can ask for at least one of some switches before it starts — the
  // place-value checks: at least one skill, and a picture once a skill with
  // pictures is on (`startRequires` in topicLoader.js).
  const isOn = (key) => Boolean(params[key] ?? mode?.params?.[key]?.default);
  const unmetStartRequirement = (mode?.startRequires ?? []).find((req) => (!req.when || req.when.some(isOn)) && !req.anyOf.some(isOn));
  const needsContentLanguage = Boolean(topicRecord?.languageContract) && !availableContentLanguages(topicRecord, mode?.id).includes(topicLanguageForStudent(topicRecord));
  const isStartDisabled = (isFigureGrid && !gridCard?.lesson?.availablePencils) || needsContentLanguage || sentenceListEmpty || textListEmpty || poolEmpty || !myPeopleReady || (storyQuizValidation && !storyQuizValidation.valid) || isManualFigureSetTooSmall || Boolean(unmetStartRequirement);

  // a mode that moved to another topic (the checks → «Листы по математике»); here, after every hook
  if (mode?.type === "topic_link") return <TopicLinkScreen mode={mode} onBack={() => setScreen("modes")} />;

  if (isShortStories && mode?.type === "verses") return <VerseShelf Picture={VersePicture} onBack={() => setScreen("modes")} onPick={launchSession}/>;
  if (isShortStories && mode?.type === "story_forms" && mode.params?.formsAnswer) {
    return <>
      <FormsSetup definitions={mode.params} params={params} setParams={setParams}
        onBack={() => setScreen(modeBackScreen)} onStart={openPinGate} disabled={isStartDisabled}
        reward={hasVideos && !hideVideoReward && <VideoPrizeCard
          enabled={videoReward} onEnabled={setVideoReward}
          answersPerStar={answersPerStar} onAnswersPerStar={setAnswersPerStar}
          showStrict strict={strictStars} onStrict={setStrictStars}
          rules={studentRewardSettings} onShowInfo={setActiveInfo} />}>
        <BackArrowIcon />
      </FormsSetup>
      {activeInfo && <Modal title={activeInfo.title} onClose={() => setActiveInfo(null)}>
        <p className="info-modal-text">{activeInfo.text}</p>
      </Modal>}
      {showPinGate && <PinGateModal pinHash={adultPinHash} onSuccess={launchSession}
        onSetPin={handleSetPin} onCancel={() => setShowPinGate(false)} />}
    </>;
  }

  if (isShortStoriesReadingMode && mode?.params?.selectedMicroStories) {
    return <>
      <MicroReadingSetup hasVideos={hasVideos} definition={mode.params.selectedMicroStories} params={params} setParams={setParams}
        onBack={() => setScreen(modeBackScreen)} onStart={openPinGate} disabled={isStartDisabled}>
        <BackArrowIcon />
      </MicroReadingSetup>
      {showPinGate && <PinGateModal pinHash={adultPinHash} onSuccess={() => {
        if (params.storyVideo && hasVideos) useAppStore.setState({ storyVideoApproval: activeStudentId });
        launchSession();
      }}
        onSetPin={handleSetPin} onCancel={() => setShowPinGate(false)} />}
    </>;
  }

  const showPreview = hasTaskPreview(topicRecord);
  return (
    <div className={["screen", preview && "topic-ui-params", drawingCard && "drawing-settings-screen"].filter(Boolean).join(" ")}>
      <div className={drawingCard ? "screen-header drawing-settings-header" : "screen-header"}>
        <button className="back-btn" onClick={() => onDrawingBack ? onDrawingBack() : setScreen(modeBackScreen)}><BackArrowIcon /></button>
        <h1 className="screen-title">{drawingCard ? tr("setup.drawingSettings") : modeTitle}</h1>
        <button className="header-info-btn" onClick={() => setShowModeInfo(true)} title={tr("mode.about")}>?</button>
      </div>

      {drawingCard && <div className="drawing-launch-summary"><DrawingCover card={drawingCard} topicId={activeTopicId} loadTopicFileUrl={loadTopicFileUrl} /></div>}
      {needsContentLanguage && <div className="param-hint" role="alert"><p>{tr("topicLanguage.required")}</p><button className="link-btn" onClick={() => requestTopicLanguage({ record: topicRecord })}>{tr("topicLanguage.change")}</button></div>}
      <div className="params-layout">
        {/* Left info column — visible only on tablet via CSS */}
        <div className="params-info-col">
          <div className="params-info-topic">
            {getInterfaceTopicTitle(topicRecord.meta.id, topicRecord.meta.title)}
          </div>
          <div className="params-info-mode">
            {modeTitle}
            <button className="params-info-mode-btn" onClick={() => setShowModeInfo(true)} title={tr("mode.about")}>?</button>
          </div>
          {modeInstruction && (
            <div className="params-info-desc">{modeInstruction}</div>
          )}
          {modeGoal && (
            <div className="params-info-goal">
              <span>{tr("setup.goal")}</span>
              {modeGoal}
            </div>
          )}
          {showPreview && wideSetup && <TaskPreview topicRecord={topicRecord} mode={mode} params={params} />}
          {student && (
            <div className="params-info-student">
              <div className="params-info-student__avatar">
                {getInitials(student.name)}
              </div>
              <div className="params-info-student__name">{student.name}</div>
            </div>
          )}
          <div className="params-info-start">
            <Button fullWidth onClick={openPinGate} disabled={isStartDisabled}>{tr("setup.start")}</Button>
          </div>
        </div>

        {/* Right settings column */}
        <div className="params-settings-col">
          <div className="params-body">
            {gridCard?.lesson?.availablePencils && (
              <FigureGridSettings options={params.figureGrid} palette={gridCard.lesson.availablePencils}
                onChange={figureGrid => setParams(previous => ({ ...previous, figureGrid }))} />
            )}
            {paramsContent}
            {showPreview && !wideSetup && <TaskPreview topicRecord={topicRecord} mode={mode} params={params} />}
            {isWardrobe && <WardrobePreview zones={wardrobeZoneIds(getSortVariant(params))} />}
            {isKitchen && <ProductsKitchenPreview params={params} language={productLanguage(params)} topicId={activeTopicId} />}
            {isManualFigureSetTooSmall && (
              <div className="param-hint" role="alert">{tr("setup.minimumFigures", { count: MIN_FIGURES_FOR_REWARD })}</div>
            )}
            {unmetStartRequirement && (
              <div className="param-hint param-hint--start-required" role="alert">{setupText(unmetStartRequirement.message)}</div>
            )}
            {isMyPeople && !myPeopleReady && (
              <div className="param-section" role="status">
                <div className="param-section__header">
                  {myPeopleReadiness.tab ? tr("setup.missingPeople") : tr("setup.unavailable")}
                </div>
                <div className="param-hint">{myPeopleReadiness.reason}</div>
                {myPeopleReadiness.tab && student && (
                  <Button variant="secondary" onClick={openMyPeopleProfile}>{tr("mode.setup")}</Button>
                )}
              </div>
            )}
          </div>

          {hasVideos && isNavigatorFlashCards && (
            <div className="param-section">
              <div className="param-section__header">{tr("setup.flashcards")}</div>
              <div className="param-hint">{tr("setup.flashcardsHelp")}</div>
            </div>
          )}

          {hasVideos && !hideVideoReward && !isNavigatorFlashCards && !isPropis && !isShortStoriesReadingMode && (
            <div className="param-section">
              {/* «Видеоприз» — the standard prize block (src/features/rewards/VideoPrizeCard.jsx) */}
              <VideoPrizeCard
                enabled={videoReward}
                onEnabled={setVideoReward}
                showSeries={!fixedRewardStreak && !isWardrobe && !isKitchen && mode.evaluation !== "none" && !rewardPerPath && !rewardPerMatrix}
                answersPerStar={answersPerStar}
                onAnswersPerStar={setAnswersPerStar}
                showAtEnd={!isWardrobe && !isKitchen && !isGridDrawingMode(mode.type) && mode.evaluation !== "none" && endsOnItsOwn}
                atEnd={params.videoAtEnd === true}
                onAtEnd={(on) => setParams((p) => ({ ...p, videoAtEnd: on }))}
                showStrict={!fixedRewardStreak && !isWardrobe && !isKitchen && mode.evaluation !== "none" && !rewardPerPath && !fingerDrawing}
                strict={strictStars}
                onStrict={setStrictStars}
                rules={!fixedRewardStreak && !isWardrobe && !isKitchen && mode.evaluation !== "none" && !rewardPerPath && !fingerDrawing ? studentRewardSettings : null}
                note={fixedRewardStreak ? tr("setup.fixedVideoStreak") : rewardPerPath ? tr("setup.rewardPerPathNote") : rewardPerMatrix ? tr("setup.matrixRewardNote") : fingerDrawing ? tr("setup.drawingRewardNote") : null}
                onShowInfo={setActiveInfo}
              />
            </div>
          )}

          {/* Start button — phone only, hidden on tablet via CSS */}
          <div className="params-start-phone">
            <Button fullWidth onClick={openPinGate} disabled={isStartDisabled}>{tr("setup.start")}</Button>
          </div>
        </div>
      </div>

      {showModeInfo && (
        <Modal title={modeTitle} onClose={() => setShowModeInfo(false)}>
          <ModeMethodology mode={mode} />
        </Modal>
      )}

      {activeInfo && (
        <Modal title={activeInfo.title} onClose={() => setActiveInfo(null)}>
          <p className="info-modal-text">{activeInfo.text}</p>
          {activeInfo.tip && (
            <div className="info-modal-tip"><b>{tr("setup.tip")}</b> {activeInfo.tip}</div>
          )}
        </Modal>
      )}

      {showPinGate && (
        <PinGateModal
          pinHash={adultPinHash}
          onSuccess={launchSession}
          onSetPin={handleSetPin}
          onCancel={() => setShowPinGate(false)}
        />
      )}
    </div>
  );
}
