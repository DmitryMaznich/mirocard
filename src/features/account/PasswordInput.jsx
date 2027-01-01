import { useState } from "react";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";

export default function PasswordInput({ value, onChange, placeholder, ...rest }) {
  const { t } = useUiTranslation();
  const [shown, setShown] = useState(false);
  return (
    <div className="auth-password-wrap">
      <input className="auth-input" type={shown ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder} aria-label={placeholder} required {...rest} />
      <button type="button" className="auth-password-toggle" onClick={() => setShown((v) => !v)} tabIndex={-1}
        aria-label={t(shown ? "auth.hidePassword" : "auth.showPassword")}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" />
          {shown && <path d="m4 20 16-16" />}
        </svg>
      </button>
    </div>
  );
}
