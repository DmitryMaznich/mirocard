// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  auditDialogLiterals, auditUntranslatedLiterals, BASELINE_PATH, DIALOG_BASELINE_PATH,
  findNewDialogLiterals, findUntranslatedLiterals,
} from "../../../scripts/untranslated-ui-literals.mjs";

// Interface text goes into the dictionaries (src/shared/i18n), never straight
// into a screen: otherwise it cannot be translated (owner, 2026-11-19). The
// Russian strings already in the code are the baseline; a file may only lose
// them. See scripts/untranslated-ui-literals.mjs.
describe("interface text lives in the dictionaries", () => {
  it("no file has more Russian strings in its code than its baseline", () => {
    const baseline = JSON.parse(readFileSync(BASELINE_PATH, "utf8"));
    const grown = Object.entries(auditUntranslatedLiterals())
      .filter(([file, matches]) => matches.length > (baseline[file] ?? 0))
      .map(([file, matches]) => ({
        file, baseline: baseline[file] ?? 0, count: matches.length,
        candidates: matches.map(({ line, text }) => `${line}: ${text}`),
      }));
    expect(grown).toEqual([]);
  });

  it("reports new untranslated dialog text, even when it replaces an existing string", () => {
    const baseline = JSON.parse(readFileSync(DIALOG_BASELINE_PATH, "utf8"));
    expect(findNewDialogLiterals(auditDialogLiterals(), baseline)).toEqual([]);
    const file = Object.keys(baseline)[0];
    const changed = findUntranslatedLiterals('<Modal title="Новое сообщение для проверки" />');
    expect(findNewDialogLiterals({ [file]: changed }, baseline)).toEqual([
      `${file}:1:14 Новое сообщение для проверки`,
    ]);
  }, 20000);

  it("finds dialog titles, accessible labels, actions, help text and native prompts", () => {
    const source = `
      // Комментарий
      const sample = /* i18n: lesson content */ "ан";
      const dialog = <Modal title="Заголовок" actions={<button aria-label="Закрыть">Готово</button>}>
        Справка
      </Modal>;
      const other = <section role="alertdialog">Ошибка</section>;
      const caption = <p>Подпись</p>;
      window.confirm("Продолжить?");
    `;
    const matches = findUntranslatedLiterals(source);
    expect(matches.filter(({ dialog }) => dialog).map(({ text }) => text)).toEqual([
      "Заголовок", "Закрыть", "Готово", "Справка", "Ошибка", "Продолжить?",
    ]);
    expect(matches.filter(({ dialog }) => !dialog).map(({ text }) => text)).toEqual(["Подпись"]);
  });
});
