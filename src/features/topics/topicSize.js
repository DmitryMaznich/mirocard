import { localeFor } from "../../../shared/ui-languages.mjs";

// «11 МБ», «2,5 MB», «< 1 MB» — unit name and decimal mark from the language's locale.
export function formatSize(bytes, language) {
  const mb = bytes / (1024 * 1024);
  const format = (value, digits) => new Intl.NumberFormat(localeFor(language), { style: "unit", unit: "megabyte", maximumFractionDigits: digits }).format(value);
  if (mb < 1) return `< ${format(1, 0)}`;
  return format(mb < 10 ? Math.round(mb * 10) / 10 : Math.round(mb), mb < 10 ? 1 : 0);
}
