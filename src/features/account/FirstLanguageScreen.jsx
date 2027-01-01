import MironiumLogo from "@/shared/components/MironiumLogo";
import { readBrowserLanguages, setUiLanguage, translateUiMessage } from "@/shared/i18n/uiLanguage.js";
import { firstLaunchUiLanguages } from "../../../shared/ui-languages.mjs";
import "./firstLanguage.css";

// Asked once, before the sign-in form, when the browser's language is none of the app's own. Nothing here is in
// "the current language": it is not known yet, so the heading and each button speak their own.
export default function FirstLanguageScreen({ onDone }) {
  const languages = firstLaunchUiLanguages(readBrowserLanguages());
  return (
    <main className="auth-screen">
      <MironiumLogo className="auth-logo" />
      <h1 className="first-language__title">
        {languages.map(({ code }) => <span key={code} lang={code}>{translateUiMessage(code, "auth.firstLanguage")}</span>)}
      </h1>
      <div className="first-language__list">
        {languages.map(({ code, nativeName, status }) => (
          <button key={code} type="button" lang={code} className="first-language__option" onClick={() => { setUiLanguage(code); onDone(); }}>
            <b>{nativeName}</b>
            {status === "draft" && <small>{translateUiMessage(code, "auth.firstLanguageDraft")}</small>}
          </button>
        ))}
      </div>
    </main>
  );
}
