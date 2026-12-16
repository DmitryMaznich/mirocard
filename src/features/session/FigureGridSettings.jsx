import {
  createFigureGridLesson,
  FIGURE_GRID_COLORS,
  FIGURE_GRID_FORM_SET_IDS,
  FIGURE_GRID_PRESETS,
  gridCapacity,
  MAX_GRID_LINES,
  normalizeFigureGrid,
} from '@/topics/renderers/drawing/figureGrid.js';
import { useUiTranslation } from '@/shared/i18n/useUiTranslation.js';
import './figureGridSettings.css';

const lineCounts = Array.from({ length: MAX_GRID_LINES }, (_, index) => index + 1);

function CountSelect({ label, value, values, onChange }) {
  return <label>{label}
    <select value={value} onChange={event => onChange(Number(event.target.value))}>
      {values.map(count => <option key={count} value={count}>{count}</option>)}
    </select>
  </label>;
}

export default function FigureGridSettings({ options, palette, onChange }) {
  const { t } = useUiTranslation();
  const capacity = gridCapacity(options);
  const lesson = createFigureGridLesson(options, palette);
  const currentPreset = FIGURE_GRID_PRESETS.find(({ options: preset }) => JSON.stringify(preset) === JSON.stringify(options));
  const update = patch => onChange(normalizeFigureGrid({ ...options, ...patch }));
  const toggleColor = color => {
    const colors = options.colors.includes(color) ? options.colors.filter(item => item !== color) : [...options.colors, color];
    update({ colors });
  };

  return <fieldset className="figure-grid-settings param-section">
    <legend className="param-section__header">{t("figureGrid.title")}</legend>
    <label>{t("figureGrid.preset")}
      <select value={currentPreset?.id ?? 'custom'} onChange={event => {
        const preset = FIGURE_GRID_PRESETS.find(item => item.id === event.target.value);
        if (preset) onChange(normalizeFigureGrid(preset.options));
      }}>
        <option value="custom" disabled>{t("figureGrid.custom")}</option>
        {FIGURE_GRID_PRESETS.map(preset => <option key={preset.id} value={preset.id}>{t(`figureGrid.preset.${preset.id}`)}</option>)}
      </select>
    </label>
    <p className="figure-grid-settings__hint" aria-live="polite">
      {t(currentPreset ? `figureGrid.hint.${currentPreset.id}` : "figureGrid.customHint")}
    </p>
    <div className="figure-grid-settings__preview">
      <svg viewBox={lesson.viewBox} role="img" aria-label={t("figureGrid.preview")}>
        <rect {...lesson.paperFrame} fill="#fffefa" stroke="#bbbfb4" strokeWidth="2" />
        {lesson.steps.filter(step => step.kind === 'color').map((step, index) => <path key={index} d={step.d} fill={step.fill} />)}
        <g fill="none" stroke="#26352d" strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round">
          {lesson.steps.filter(step => step.kind === 'stroke').map((step, index) => <path key={index} d={step.paths[0]} />)}
        </g>
      </svg>
    </div>
    <details className="figure-grid-settings__details">
      <summary>{t("figureGrid.manual")}</summary>
      <div className="figure-grid-settings__fields">
        <div className="figure-grid-settings__counts">
          <CountSelect label={t("figureGrid.vertical")} value={options.verticalLines} values={lineCounts} onChange={verticalLines => update({ verticalLines })} />
          <CountSelect label={t("figureGrid.horizontal")} value={options.horizontalLines} values={lineCounts} onChange={horizontalLines => update({ horizontalLines })} />
          <CountSelect label={t("figureGrid.count")} value={options.figureCount} values={Array.from({ length: capacity + 1 }, (_, index) => index)} onChange={figureCount => update({ figureCount })} />
        </div>
        <label>{t("figureGrid.forms")}
          <select disabled={!options.figureCount} value={options.formSet} onChange={event => update({ formSet: event.target.value })}>
            {FIGURE_GRID_FORM_SET_IDS.map(id => <option key={id} value={id}>{t(`figureGrid.form.${id}`)}</option>)}
          </select>
        </label>
        {options.figureCount > 0 && options.formSet === 'circles' &&
          <label className="figure-grid-settings__check">
            <input type="checkbox" checked={options.placement === 'bottom'}
              onChange={event => update({ placement: event.target.checked ? 'bottom' : 'center' })} />
            {t("figureGrid.bottom")}
          </label>}
        <label className="figure-grid-settings__check"><input type="checkbox" disabled={options.figureCount < 2} checked={options.varySize} onChange={event => update({ varySize: event.target.checked })} /> {t("figureGrid.varySize")}</label>
        <label className="figure-grid-settings__check"><input type="checkbox" disabled={!options.figureCount} checked={options.coloring} onChange={event => update({ coloring: event.target.checked })} /> {t("figureGrid.coloring")}</label>
        {options.coloring && options.figureCount > 0 && <fieldset className="figure-grid-settings__colors">
          <legend>{t("figureGrid.pencils")}</legend>
          {palette.filter(pencil => FIGURE_GRID_COLORS.includes(pencil.id)).map(pencil => {
            const checked = options.colors.includes(pencil.id);
            return <label key={pencil.id} className="figure-grid-settings__check">
              <input type="checkbox" checked={checked} disabled={checked && options.colors.length === 1} onChange={() => toggleColor(pencil.id)} />
              <span className="figure-grid-settings__swatch" style={{ backgroundColor: pencil.color }} aria-hidden="true" />
              {t(`figureGrid.color.${pencil.id}`)}
            </label>;
          })}
        </fieldset>}
      </div>
    </details>
  </fieldset>;
}
