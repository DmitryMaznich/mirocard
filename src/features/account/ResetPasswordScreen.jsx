import AuthScreen from "./AuthScreen";
import PasswordInput from "./PasswordInput";
import { useState } from "react";
import { authErrorMessage } from "./authErrors";
import { useAppStore } from "@/core/store";
import { api, setApiToken, ApiError } from "@/core/api";
import { getDb } from "@/core/db";
import { persistBootstrap, applyBootstrapToStore } from "@/core/bootstrap";
import Button from "@/shared/components/Button";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";

export default function ResetPasswordScreen() {
  const { t } = useUiTranslation();
  const setScreen = useAppStore((s) => s.setScreen);
  const token = useAppStore((s) => s.passwordResetToken);

  const [password,        setPassword]        = useState("");
  const [error,           setError]           = useState("");
  const [loading,         setLoading]         = useState(false);
  const [invalidOrExpired, setInvalidOrExpired] = useState(!token);

  async function handleSubmit(e) {
    e.preventDefault();
    if (password.length < 8) {
      setError(t("auth.shortPassword"));
      return;
    }
    setError("");
    setLoading(true);
    try {
      const { account, token: authToken } = await api.post("/auth/reset-password", {
        token,
        newPassword: password,
      });
      setApiToken(authToken);

      const [bootstrap, sessionsRaw] = await Promise.all([
        api.get("/account/bootstrap"),
        api.get("/sessions?limit=200"),
      ]);

      const payload = {
        token: authToken,
        account,
        builtinVisibility: bootstrap.builtinVisibility ?? {},
        archivedTopicIds: bootstrap.archivedTopicIds ?? [],
          erasedStudentIds: bootstrap.erasedStudentIds ?? [],
          subscription: bootstrap.subscription ?? null,
        settings: bootstrap.settings,
        students: bootstrap.students,
        ownedTopics: bootstrap.ownedTopics,
        studentTopicLinks: bootstrap.studentTopicLinks,
        conceptProgress: bootstrap.conceptProgress,
        sessions: sessionsRaw,
      };

      const db = await getDb();
      await persistBootstrap(db, payload);
      applyBootstrapToStore(payload);
      setScreen("home");
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) {
        setInvalidOrExpired(true);
      } else {
        setError(authErrorMessage(err, t("auth.resetFailed")));
      }
    } finally {
      setLoading(false);
    }
  }

  if (invalidOrExpired) {
    return (
      <AuthScreen>
        <div className="auth-form" style={{ textAlign: "center", gap: 20 }}>
          <p className="form-error">
            {t("auth.linkInvalid")}
          </p>
          <Button onClick={() => setScreen("forgot_password")} fullWidth variant="secondary">
            {t("auth.requestNewLink")}
          </Button>
          <button className="auth-link" onClick={() => setScreen("login")}>
            {t("auth.backToLogin")}
          </button>
        </div>
      </AuthScreen>
    );
  }

  return (
    <AuthScreen>
      <form className="auth-form" onSubmit={handleSubmit}>
        <p className="auth-hint">
          {t("auth.newPasswordIntro")}
        </p>
        <PasswordInput value={password} onChange={setPassword} placeholder={t("auth.newPasswordPlaceholder")} autoComplete="new-password" autoFocus />
        {error && <div className="form-error">{error}</div>}
        <Button type="submit" disabled={loading} fullWidth>
          {loading ? t("auth.saving") : t("auth.saveNewPassword")}
        </Button>
      </form>
    </AuthScreen>
  );
}
