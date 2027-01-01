import { mironiumLogoSvg } from "@/shared/brand/mironiumLogo.js";
import NightSky from "@/shared/components/NightSky";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";
import { firstLaunchUiLanguages, uiLanguageEntry } from "../../../shared/ui-languages.mjs";
import "./authScreen.css";

const LOGO = mironiumLogoSvg({ ink: "#ffffff", gold: "#f2c45a" });

// The frame of every screen before the sign-in: the splash's sky, the logo and the language in the corner — the same
// languages as the first-launch question offers, so that a slip there can be put right here.
export default function AuthScreen({ children }) {
  const { language, saved, setLanguage, t } = useUiTranslation();
  return (
    <main className="auth-screen auth-screen--night">
      <NightSky />
      <label className="auth-language">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18" /></svg>
        <select value={language} onChange={(event) => setLanguage(event.target.value)} aria-label={t("common.language")}>
          {firstLaunchUiLanguages([]).map(({ code, nativeName }) => <option key={code} value={code} lang={code}>{nativeName}</option>)}
        </select>
        <svg className="auth-language__open" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5" /></svg>
      </label>
      <div className="auth-body">
        <div className="auth-logo" dangerouslySetInnerHTML={{ __html: LOGO }} />
        {uiLanguageEntry(language).status === "draft" && <p className="auth-hint">{t("auth.firstLanguageDraft")}</p>}
        {!saved && <p className="auth-hint" role="status">{t("common.notSaved")}</p>}
        {children}
      </div>
    </main>
  );
}
