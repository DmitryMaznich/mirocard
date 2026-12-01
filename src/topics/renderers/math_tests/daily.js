// «Каждый день» (owner, 2026-12-01): daily practice of what the child already does — ~15 minutes, one A4 sheet, one
// video prize (on the screen, or «Сделано на бумаге» in the editor after a printed sheet). The same frame every day
// (a child with ASD knows what comes next): warm-up → crossing ten → round numbers → ±1 / ±10 at round numbers →
// place value and comparing → column up to 100 → the day's accent (column up to 1000). Three variants differ only by
// the accent: А — adding with carries, Б — subtracting with a borrow across a zero, В — mixed and comparing expressions.
// The tests are open: every solving has other numbers, so the same sheet can be given every day.
// Skills (owner's list, 2026-12-01): ± up to 100 without crossing; crossing ten up to 20 and with a one-digit number
// up to 100; round tens and hundreds; 30 − 1, 300 − 1; 39 + 1, 399 + 1; 700 − 10; 295 + 10; splitting 2- and 3-digit
// numbers; comparing numbers and an expression with a number; column ± up to 100 and up to 1000, a borrow across zero.
import { num as N, sign as S, cAny, cOpt, cDig } from "./mask.js";

const A = cAny;
const O = cOpt;
const D = (d, f = null) => cDig(d, f);
const X = (label, instruction, count, rows, seeks, form = "line", cols = "auto") => ({ type: "expr", label, instruction, count, mask: { rows, seeks }, form, cols });
const SOLVE = "Реши примеры";
const COL = "Реши столбиком, переносы и займы пиши сверху";
const CMP = "Поставь знак >, < или =";
const THREE = () => N(A(), A(), A());

// page 1 — mental (warm-up, crossing ten, round numbers, ±1 / ±10 at round numbers); page 2 — written (place value,
// comparing, column up to 100, the day's accent). A4 printed on both sides of one sheet; ~15 minutes in all.
const page2 = (b) => ({ ...b, pageBreak: true });
const warmup = X("Разминка", SOLVE, 3, [N(A(), D(1, "ge")), S("±", "none"), N(A(), D(1, "ge")), S("="), N(O(), A())], [4], "line", 3);
const crossTen = X("Через десяток", SOLVE, 9, [N(O(), D(1, "ge")), S("±", "with"), N(A()), S("="), N(O(), A())], [4], "line", 3);
const round = X("Круглые числа", SOLVE, 4, [N(O(), D(1, "ge"), D(0)), S("±"), N(O(), D(1, "ge"), D(0)), S("="), N(O(), A(), D(0))], [4], "line", 2);
const minusOne = X("Минус один", SOLVE, 3, [N(A(), D(0), D(0)), S("−"), N(D(1)), S("="), N(O(), A(), A())], [4], "line", 3);
const minusOneTens = X("Минус один", SOLVE, 3, [N(O(), A(), D(0)), S("−"), N(D(1)), S("="), N(O(), A(), D(9))], [4], "line", 3);
const plusOne = X("Плюс один", SOLVE, 3, [N(O(), D(9), D(9)), S("+"), N(D(1)), S("="), N(O(), A(), D(0), D(0))], [4], "line", 3);
const minusTen = X("Минус десять", SOLVE, 3, [N(A(), D(0), A()), S("−"), N(D(1), D(0)), S("="), N(O(), A(), A())], [4], "line", 3);
const plusTen = X("Плюс десять", SOLVE, 3, [N(D(8, "le"), D(9), A()), S("+"), N(D(1), D(0)), S("="), THREE()], [4], "line", 3);
const split2 = page2(X("Разложи на разряды", "Разложи на десятки и единицы", 3, [N(A(), D(1, "ge")), S("="), N(A(), D(0)), S("+"), N(A())], [2, 4], "line", 3));
const split3 = page2(X("Разложи на разряды", "Разложи на сотни, десятки и единицы", 2, [THREE(), S("="), N(A(), D(0), D(0)), S("+"), N(A(), D(0)), S("+"), N(A())], [2, 4, 6], "line", 2));
const cmpNum = (X("Сравни", CMP, 6, [N(O(), A(), A()), S("≶"), N(O(), A(), A())], [1], "line", 3));
const cmpExpr = (X("Сравни", CMP, 6, [N(A(), A()), S("±"), N(A(), D(0)), S("≶"), N(O(), A(), A())], [3], "line", 3));
const col100 = (sign) => X("Столбик до 100", COL, 2, [N(A(), A()), S(sign, "with"), N(A(), A()), S("="), N(O(), A())], [4], "column");

export const DAILY = [
  {
    id: "dailyA", title: "Каждый день А", note: "≈15 мин, лист А4 с двух сторон · акцент: сложение столбиком", pages: 2,
    blocks: [warmup, crossTen, round, minusOne, plusOne, plusTen, split3, cmpNum, col100("+"),
      X("Столбик: сложение", COL, 3, [THREE(), S("+", "with"), THREE(), S("="), THREE()], [4], "column")],
  },
  {
    id: "dailyB", title: "Каждый день Б", note: "≈15 мин, лист А4 с двух сторон · акцент: вычитание через ноль", pages: 2,
    blocks: [warmup, crossTen, round, minusOne, plusOne, minusTen, split2, cmpNum, col100("−"),
      X("Столбик: вычитание через ноль", COL, 2, [N(A(), D(0), D(4, "le")), S("−"), N(O(), A(), D(5, "ge")), S("="), N(O(), A(), A())], [4], "column"),
      X("Из круглых сотен", COL, 1, [N(A(), D(0), D(0)), S("−"), THREE(), S("="), N(O(), A(), A())], [4], "column")],
  },
  {
    id: "dailyC", title: "Каждый день В", note: "≈15 мин, лист А4 с двух сторон · акцент: столбик вперемешку", pages: 2,
    blocks: [warmup, crossTen, round, minusOneTens, plusOne, minusTen, split3, cmpExpr, col100("±"),
      X("Столбик вперемешку", COL, 3, [THREE(), S("±", "with"), THREE(), S("="), THREE()], [4], "column")],
  },
].map((e) => ({ ...e, group: "Каждый день" }));
