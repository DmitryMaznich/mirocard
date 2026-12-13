import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";
import ruPrivacy from "../../../backend/legal/privacy.html?raw";
import slPrivacy from "../../../backend/legal/sl/privacy.html?raw";
import enPrivacy from "../../../backend/legal/en/privacy.html?raw";
import { legalLanguageFor } from "../../../shared/ui-languages.mjs";

// The published policy per legal language (backend/legal/privacy.html for
// Russian, backend/legal/<code>/privacy.html for the rest), shown as is so the
// in-app text can never drift from /privacy. Shown in the interface language
// if the policy exists in it, else in the registry's fallback
// (shared/ui-languages.mjs).
const PRIVACY_HTML = { ru: ruPrivacy, sl: slPrivacy, en: enPrivacy };

export default function PrivacyContent() {
  const { language } = useUiTranslation();
  const legal = legalLanguageFor(language);
  const html = PRIVACY_HTML[legal] ?? PRIVACY_HTML.ru;
  return <div className="privacy-body" lang={legal in PRIVACY_HTML ? legal : "ru"} dangerouslySetInnerHTML={{ __html: html.replace(/<h1>[\s\S]*?<\/h1>/, "") }} />;
}
