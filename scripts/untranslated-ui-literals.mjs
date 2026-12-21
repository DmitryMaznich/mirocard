// Russian text written straight into the app's interface code instead of the
// dictionaries (src/shared/i18n). Counts, per file, string literals, template
// text and JSX text containing Cyrillic — comments do not count.
//
//   node scripts/untranslated-ui-literals.mjs          list the counts
//   node scripts/untranslated-ui-literals.mjs --details show every candidate and its source location
//   node scripts/untranslated-ui-literals.mjs --dialogs show candidates inside dialog markup and native prompts
//   node scripts/untranslated-ui-literals.mjs --write  save them as the baseline
//   node scripts/untranslated-ui-literals.mjs --write --dialogs  save known dialog strings
//
// src/shared/i18n/untranslatedLiterals.test.js fails when a file gets more
// such strings than its baseline (or a new file has any): new interface text
// goes into the dictionaries. Moving a screen to the dictionaries lowers its
// count; then run --write so the baseline follows. Lesson material in topics
// (src/topics) is outside this check: it is content, not interface
// (docs/localization/adding-a-language.md).
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";
import { parse } from "@babel/parser";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const BASELINE_PATH = join(ROOT, "src/shared/i18n/untranslated-baseline.json");
export const DIALOG_BASELINE_PATH = join(ROOT, "src/shared/i18n/untranslated-dialog-baseline.json");
const SCOPE = ["src/features", "src/shared/components", "src/App.jsx", "src/core"];
const DIALOG_SCOPE = [...SCOPE, "src/topics/renderers"];
const CYRILLIC = /[А-Яа-яЁё]/;
const DIALOG_SOURCE = /Modal|Dialog|Prompt|Sheet|Drawer|dialog|modal|action-sheet|\b(?:alert|confirm|prompt)\b/;
const ENCODED_TEXT = /\\[ux]|&#/;
const SKIP_KEYS = new Set(["loc", "start", "end", "leadingComments", "trailingComments", "innerComments", "extra"]);

function isDialog(node) {
  if (node.type === "CallExpression") {
    const callee = node.callee;
    const name = callee.type === "Identifier" ? callee.name
      : callee.object?.name === "window" && !callee.computed ? callee.property?.name : null;
    return ["alert", "confirm", "prompt"].includes(name);
  }
  if (node.type !== "JSXElement") return false;
  const { name, attributes } = node.openingElement;
  return /(?:Modal|Dialog|Prompt|Sheet|Drawer)$/.test(name.name ?? name.property?.name ?? "")
    || attributes.some(({ name: attribute, value }) =>
      (attribute?.name === "role" && ["dialog", "alertdialog"].includes(value?.value))
      || (attribute?.name === "aria-modal" && (value?.value === "true" || value?.expression?.value === true))
      || (attribute?.name === "className" && /\b(?:modal|dialog|action-sheet)\b/.test(value?.value ?? "")));
}

export function findUntranslatedLiterals(source) {
  const matches = [];
  const walk = (node, inDialog = false) => {
    if (!node || typeof node.type !== "string") return;
    const dialog = inDialog || isDialog(node);
    const text = node.type === "StringLiteral" ? node.value
      : node.type === "TemplateElement" ? node.value.cooked
      : node.type === "JSXText" ? node.value : null;
    const lessonContent = node.leadingComments?.some(({ value }) => value.trim() === "i18n: lesson content");
    if (text && CYRILLIC.test(text) && !lessonContent) {
      matches.push({ line: node.loc.start.line, column: node.loc.start.column + 1, text: text.trim().replace(/\s+/g, " "), dialog });
    }
    for (const key of Object.keys(node)) {
      if (SKIP_KEYS.has(key)) continue;
      const value = node[key];
      if (Array.isArray(value)) value.forEach((child) => walk(child, dialog));
      else if (value && typeof value === "object") walk(value, dialog);
    }
  };
  walk(parse(source, { sourceType: "module", plugins: ["jsx"], errorRecovery: true }).program);
  return matches;
}

export function auditUntranslatedLiterals(scopes = SCOPE, { dialogOnly = false } = {}) {
  const files = scopes.flatMap((scope) => {
    const path = join(ROOT, scope);
    if (statSync(path).isFile()) return [scope];
    return readdirSync(path, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => relative(ROOT, join(entry.parentPath, entry.name)));
  }).filter((file) => /\.(jsx?|mjs)$/.test(file) && !/\.(test|spec)\./.test(file)).sort();
  const audit = {};
  for (const file of files) {
    const source = readFileSync(join(ROOT, file), "utf8");
    if (!ENCODED_TEXT.test(source) && (!CYRILLIC.test(source) || (dialogOnly && !DIALOG_SOURCE.test(source)))) continue;
    const matches = findUntranslatedLiterals(source).filter(({ dialog }) => !dialogOnly || dialog);
    if (matches.length > 0) audit[file] = matches;
  }
  return audit;
}

export function scanUntranslatedLiterals(audit = auditUntranslatedLiterals()) {
  return Object.fromEntries(Object.entries(audit).map(([file, matches]) => [file, matches.length]));
}

function dialogFingerprint(text) {
  return createHash("sha256").update(text).digest("hex").slice(0, 16);
}

export function auditDialogLiterals() {
  return auditUntranslatedLiterals(DIALOG_SCOPE, { dialogOnly: true });
}

export function findNewDialogLiterals(audit, baseline) {
  return Object.entries(audit).flatMap(([file, matches]) => {
    const remaining = [...(baseline[file] ?? [])];
    return matches.filter(({ text }) => {
      const index = remaining.indexOf(dialogFingerprint(text));
      if (index < 0) return true;
      remaining.splice(index, 1);
      return false;
    }).map(({ line, column, text }) => `${file}:${line}:${column} ${text}`);
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dialogOnly = process.argv.includes("--dialogs");
  const audit = dialogOnly ? auditDialogLiterals() : auditUntranslatedLiterals();
  const counts = scanUntranslatedLiterals(audit);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  if (process.argv.includes("--write")) {
    const path = dialogOnly ? DIALOG_BASELINE_PATH : BASELINE_PATH;
    const baseline = dialogOnly ? Object.fromEntries(Object.entries(audit).map(([file, matches]) =>
      [file, matches.map(({ text }) => dialogFingerprint(text)).sort()])) : counts;
    writeFileSync(path, `${JSON.stringify(baseline, null, 2)}\n`);
    console.log(`baseline: ${total} strings in ${Object.keys(counts).length} files → ${path}`);
  } else if (process.argv.includes("--dialogs") || process.argv.includes("--details")) {
    let reported = 0;
    for (const [file, matches] of Object.entries(audit)) {
      for (const { line, column, text } of matches) {
        console.log(`${file}:${line}:${column} ${text}`);
        reported += 1;
      }
    }
    console.log(`${reported} candidate strings`);
  } else {
    for (const [file, n] of Object.entries(counts).sort((a, b) => b[1] - a[1])) console.log(String(n).padStart(5), file);
    console.log(`${total} strings in ${Object.keys(counts).length} files`);
  }
}
