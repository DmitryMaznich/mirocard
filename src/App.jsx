import DrawingLaunchScreen from '@/features/session/DrawingLaunchScreen';
import TopicUiPreviewContext from "@/features/topics/TopicUiPreviewContext";
import TopicLanguageDialog from "@/features/topics/TopicLanguageDialog.jsx";
import { useCallback, useEffect, useRef, useState, Component } from "react";
import { useAppStore } from "@/core/store";
import { getDb } from "@/core/db";
import { api, setApiToken } from "@/core/api";
import { loadLocalBootstrap, applyBootstrapToStore, persistBootstrap, mergeStudents } from "@/core/bootstrap";
import { flushQueue, setupOnlineListener } from "@/core/syncApi";
import { useKioskMode } from "@/shared/hooks/useKioskMode";
import { useHeartbeat } from "@/shared/hooks/useHeartbeat";
import { useBackButtonGuard } from "@/shared/hooks/useBackButtonGuard";
import { getActiveOrientationLock } from "@/shared/utils/orientationLock";
import { clearActiveSessionSnapshot as clearPersistedActiveSessionSnapshot, canResumeActiveSession } from "@/features/session/activeSession";
import { requestStoragePersistence } from "@/core/storagePersistence";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";
import { needsFirstLanguage, translateUi } from "@/shared/i18n/uiLanguage.js";

import LoginScreen from "@/features/account/LoginScreen";
import FirstLanguageScreen from "@/features/account/FirstLanguageScreen";
import RegisterScreen from "@/features/account/RegisterScreen";
import VerifyEmailSentScreen from "@/features/account/VerifyEmailSentScreen";
import VerifyEmailScreen from "@/features/account/VerifyEmailScreen";
import GoogleCompleteProfileScreen from "@/features/account/GoogleCompleteProfileScreen";
import { reportStorageState } from "@/core/storageReport";
import { restoreSession } from "@/features/account/sessionRestore";
import { handleGoogleCode } from "@/features/account/googleSignIn";
import { googleAuthErrorKey } from "@/features/account/authErrors";
import { loginDiagnosticCode } from "@/features/account/loginDiagnostics";
import ForgotPasswordScreen from "@/features/account/ForgotPasswordScreen";
import ResetPasswordScreen from "@/features/account/ResetPasswordScreen";
import HomeScreen from "@/features/home/HomeScreen";
import StudentsScreen from "@/features/students/StudentsScreen";
import StudentEditScreen from "@/features/students/StudentEditScreen";
import MyPeopleSettingsScreen from "@/features/myPeople/MyPeopleSettingsScreen";
import ImportantDatesScreen from "@/features/importantDates/ImportantDatesScreen";
import TopicLibraryScreen from "@/features/topics/TopicLibraryScreen";
import TextPickerScreen from "@/features/reading/TextPickerScreen";
import AllTextsScreen from "@/features/reading/AllTextsScreen";
import ModePickerScreen from "@/features/home/ModePickerScreen";
import ParamsScreen from "@/features/session/ParamsScreen";
import Propis2Home from "@/features/propis2/Propis2Home";
import PrintLettersScreen from "@/features/printLetters/PrintLettersScreen";
import GamesScreen from "@/features/games/GamesScreen";
import ConceptPickerScreen from "@/features/session/ConceptPickerScreen";
import SessionScreen from "@/features/session/SessionScreen";
import SessionSummary from "@/features/session/SessionSummary";
import ChatSessionScreen from "@/features/chat/ChatSessionScreen";
import ChatParamsScreen from "@/features/chat/ChatParamsScreen";
import StudentHistoryScreen from "@/features/history/StudentHistoryScreen";
import SettingsScreen from "@/features/settings/SettingsScreen";
import AccountScreen from "@/features/settings/AccountScreen";
import HelpScreen from "@/features/help/HelpScreen";
import WhatsNewScreen from "@/features/announcements/WhatsNewScreen";
import PrivacyScreen from "@/features/help/PrivacyScreen";
import GlobalTimer from "@/features/timer/GlobalTimer";
import { useTimer } from "@/features/timer/TimerContext";
import InstallBanner from "@/shared/components/InstallBanner";
import AnnouncementHost from "@/features/announcements/AnnouncementHost";
import PlannerMenuScreen from "@/features/planner/PlannerMenuScreen";
import PlannerShoppingScreen from "@/features/planner/PlannerShoppingScreen";
import PlannerPutawayScreen from "@/features/planner/PlannerPutawayScreen";
import InstructionRunnerScreen from "@/features/instructions/InstructionRunnerScreen";
import InstructionConstructorScreen from "@/features/instructions/InstructionConstructorScreen";
import PeriodPlanScreen from "@/features/lessonPlan/PeriodPlanScreen";
import LessonPlanHistoryScreen from "@/features/lessonPlan/LessonPlanHistoryScreen";
import SubscriptionScreen from "@/features/billing/SubscriptionScreen";
import CheckoutRedirectScreen from "@/features/billing/CheckoutRedirectScreen";
import CheckoutReturnScreen from "@/features/billing/CheckoutReturnScreen";
import { showsPaidPlans, shouldOpenSubscription, wasSubscriptionOffered, markSubscriptionOffered } from "@/features/billing/entitlement";

function BootScreen() { const { t } = useUiTranslation(); return <div className="screen-center">{t("common.loading")}</div>; }
function NotFoundScreen() { const { t } = useUiTranslation(); return <div className="screen-center">{t("common.notFound")}</div>; }

class ErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 24, fontFamily: "monospace", whiteSpace: "pre-wrap", color: "red" }}>
          <strong>{translateUi("common.renderError")}</strong>{"\n"}
          {String(this.state.error)}{"\n\n"}
          {this.state.error?.stack}
        </div>
      );
    }
    return this.props.children;
  }
}

// `propis2` owns its home screen for its constructor mode (and `print_letters` for its constructor); its other modes (copied from `propis` («Прописи старые»), 2026-10-10) and every other
// topic keep the generic settings screen.
function ParamsRoute() {
  const activeStudentId = useAppStore((s) => s.activeStudentId);
  const activeTopicId = useAppStore((s) => s.activeTopicId);
  const activeModeId = useAppStore((s) => s.activeModeId);
  const topicRecords = useAppStore((s) => s.topicRecords);
  const record = topicRecords.find((r) => r.meta.id === activeTopicId);
  const mode = record?.modes?.find((m) => m.id === activeModeId);
  if (record?.meta.renderer === "games") return <GamesScreen key={activeTopicId} />;
  if (record?.meta.renderer === "propis2" && (!mode || mode.type === "builder")) return <Propis2Home />;
  // «Печатные буквы»: its notebook constructor is a full screen too (owner, 2026-11-03); «Пишу на
  // экране» (screen_write) and «Почини букву» (fix_letter) are ordinary sessions with the generic settings screen
  if (record?.meta.renderer === "print_letters" && !["screen_write", "fix_letter"].includes(mode?.type)) return <PrintLettersScreen />;
  // «Листы по математике»: the test constructor and its «Решать на экране» are one full screen too
  // (PrintLettersScreen hosts any such renderer: it passes accountKv and onBack)
  if (record?.meta.renderer === "math_tests") return <PrintLettersScreen />;
  if (record?.meta.renderer === "drawing" && mode?.type === "drawing_steps") return <DrawingLaunchScreen key={`${activeStudentId}:${activeTopicId}:${activeModeId}`} />;
  return <ParamsScreen />;
}

const SCREENS = {
  boot: BootScreen,
  login: LoginScreen,
  register: RegisterScreen,
  verify_email_sent: VerifyEmailSentScreen,
  verify_email: VerifyEmailScreen,
  google_complete_profile: GoogleCompleteProfileScreen,
  forgot_password: ForgotPasswordScreen,
  reset_password: ResetPasswordScreen,
  home: HomeScreen,
  students: StudentsScreen,
  student_edit: StudentEditScreen,
  my_people_settings: MyPeopleSettingsScreen,
  important_dates_settings: ImportantDatesScreen,
  topics: TopicLibraryScreen,
  texts: TextPickerScreen,
  all_texts: AllTextsScreen,
  modes: ModePickerScreen,
  params: ParamsRoute,
  concepts: ConceptPickerScreen,
  session: SessionScreen,
  summary: SessionSummary,
  chat_params: ChatParamsScreen,
  chat_session: ChatSessionScreen,
  history: StudentHistoryScreen,
  settings: SettingsScreen,
  account: AccountScreen,
  help: HelpScreen,
  whatsNew: WhatsNewScreen,
  privacy: PrivacyScreen,
  planner_menu: PlannerMenuScreen,
  planner_shopping: PlannerShoppingScreen,
  planner_putaway: PlannerPutawayScreen,
  instruction_runner: InstructionRunnerScreen,
  instruction_constructor: InstructionConstructorScreen,
  lesson_plan_period: PeriodPlanScreen,
  lesson_plan_history: LessonPlanHistoryScreen,
  subscription: SubscriptionScreen,
  checkout_redirect: CheckoutRedirectScreen,
  checkout_return: CheckoutReturnScreen,
};

function OrientationGuard({ orientationLock }) {
  const { t } = useUiTranslation();
  if (!orientationLock) return null;
  const isLandscape = orientationLock.startsWith("landscape");

  return (
    <div className={`orientation-guard orientation-guard--active orientation-guard--${isLandscape ? "landscape" : "portrait"}`}>
      <div className="orientation-guard-card">
        <div className="orientation-guard-icon">↻</div>
        <div className="orientation-guard-title">
          {t(isLandscape ? "app.rotateLandscape" : "app.rotatePortrait")}
        </div>
        <div className="orientation-guard-text">
          {t(isLandscape ? "app.orientationLandscape" : "app.orientationPortrait")}
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const screen = useAppStore((s) => s.screen);
  const account = useAppStore((s) => s.account);
  const setScreen = useAppStore((s) => s.setScreen);
  const students = useAppStore((s) => s.students);
  const activeStudentId = useAppStore((s) => s.activeStudentId);
  const topicRecords = useAppStore((s) => s.topicRecords);
  const activeTopicId = useAppStore((s) => s.activeTopicId);
  const activeModeId = useAppStore((s) => s.activeModeId);
  const { isOpen: isTimerOpen, setIsOpen, resetSession } = useTimer();
  const sessionExitPromptOpen  = useAppStore((s) => s.sessionExitPromptOpen);
  const openSessionExitPrompt  = useAppStore((s) => s.openSessionExitPrompt);
  const closeSessionExitPrompt = useAppStore((s) => s.closeSessionExitPrompt);
  const setVerifyEmailToken = useAppStore((s) => s.setVerifyEmailToken);
  const setPasswordResetToken = useAppStore((s) => s.setPasswordResetToken);
  const pendingCheckoutPlan = useAppStore((s) => s.pendingCheckoutPlan);
  const closeTimer = useCallback(() => setIsOpen(false), [setIsOpen]);
  const storageRequestAttempted = useRef(false);

  // After the start, not during it: a weak tablet has enough to do then.
  const accountId = account?.id;
  useEffect(() => {
    if (!accountId) return;
    const timer = setTimeout(() => void reportStorageState(), 15_000);
    return () => clearTimeout(timer);
  }, [accountId]);

  useEffect(() => {
    if (!account || screen === "boot" || storageRequestAttempted.current) return;

    function removeListeners() {
      window.removeEventListener("pointerdown", onInteraction, true);
      window.removeEventListener("keydown", onInteraction, true);
      window.removeEventListener("click", onInteraction, true);
    }
    function onInteraction() {
      storageRequestAttempted.current = true;
      removeListeners();
      // This is an origin-wide request: it covers all existing and future
      // IndexedDB/Cache data, regardless of which screen writes it. Never
      // block the user's action when the browser declines the request.
      void requestStoragePersistence();
    }

    window.addEventListener("pointerdown", onInteraction, true);
    window.addEventListener("keydown", onInteraction, true);
    window.addEventListener("click", onInteraction, true);
    return removeListeners;
  }, [account, screen]);

  useEffect(() => {
    if (screen !== "session") resetSession();
  }, [screen]); // eslint-disable-line react-hooks/exhaustive-deps

  const showSessionExitPrompt = screen === "session" && sessionExitPromptOpen;
  const orientationLock = getActiveOrientationLock({ screen, topicRecords, activeTopicId, activeModeId });

  useKioskMode(orientationLock);
  useHeartbeat();

  useBackButtonGuard({
    screen,
    isTimerOpen,
    onCloseTimer: closeTimer,
    isSessionExitPromptOpen: showSessionExitPrompt,
    onCloseSessionExitPrompt: closeSessionExitPrompt,
    onRequestSessionExit: openSessionExitPrompt,
  });

  useEffect(() => {
    // Handle /verify-email?token= deep links before normal boot
    const urlParams = new URLSearchParams(window.location.search);
    const verifyToken = urlParams.get("token");
    if (window.location.pathname === "/verify-email" && verifyToken) {
      setVerifyEmailToken(verifyToken);
      window.history.replaceState({}, "", "/");
      setScreen("verify_email");
      return;
    }

    // Google sign-in lands back here as /?google_code=… (or ?google_error=…)
    // from the backend callback; the code is single-use, so drop it from the URL first.
    const googleCode = urlParams.get("google_code");
    const googleError = urlParams.get("google_error");
    if (googleCode || googleError) {
      window.history.replaceState({}, "", "/");
      if (googleError) {
        useAppStore.setState({ authNotice: { key: "auth.googleFailed", diagnostic: loginDiagnosticCode(null, "google-callback") } });
        setScreen("login");
        return;
      }
      handleGoogleCode(googleCode).catch((error) => {
        useAppStore.setState({ authNotice: { key: googleAuthErrorKey(error), diagnostic: loginDiagnosticCode(error, "google-exchange") } });
        setScreen("login");
      });
      return;
    }

    // Handle /reset?token= deep links — same shape as /verify-email above.
    const resetToken = urlParams.get("token");
    if (window.location.pathname === "/reset" && resetToken) {
      setPasswordResetToken(resetToken);
      window.history.replaceState({}, "", "/");
      setScreen("reset_password");
      return;
    }

    // Handle ?plan= from the marketing landing page's pricing CTAs — captured
    // regardless of login state, consumed once the boot/login flow lands on
    // "home" (see the pendingCheckoutPlan redirect effect below).
    const planParam = urlParams.get("plan");
    if (planParam && ["monthly", "half_year", "annual"].includes(planParam)) {
      useAppStore.setState({ pendingCheckoutPlan: planParam });
      window.history.replaceState({}, "", "/");
    }

    (async () => {
      try {
        const _t0 = performance.now();
        const db = await getDb();
        console.log(`[boot] db ${(performance.now()-_t0).toFixed(0)}ms`);

        const _t1 = performance.now();
        const bootstrap = await loadLocalBootstrap(db);
        console.log(`[boot] localBootstrap ${(performance.now()-_t1).toFixed(0)}ms (topics:${bootstrap.topicRecords?.length}, sessions:${bootstrap.sessions?.length})`);
        applyBootstrapToStore(bootstrap);

        if (bootstrap.token && bootstrap.account) {
          setApiToken(bootstrap.token);
          setupOnlineListener();
          const resumable = canResumeActiveSession(bootstrap.activeSession, bootstrap.topicRecords);
          setScreen(resumable ? "session" : "home");
          if (bootstrap.activeSession?.sessionState && !resumable) {
            useAppStore.setState({ activeSessionSnapshot: null });
            clearPersistedActiveSessionSnapshot(db).catch(() => {});
          }

          (async () => {
            try {
              const _t2 = performance.now();
              const [serverBootstrap, sessionsRaw] = await Promise.all([
                api.get("/account/bootstrap"),
                api.get("/sessions?limit=200"),
              ]);
              if (useAppStore.getState().token !== bootstrap.token) return;
              console.log(`[boot] serverBootstrap ${(performance.now()-_t2).toFixed(0)}ms (students:${serverBootstrap.students?.length}, sessions:${sessionsRaw?.length})`);
              const localStudents = useAppStore.getState().students;
              const merged = mergeStudents(localStudents, serverBootstrap.students);
              const payload = {
                token: bootstrap.token,
                account: serverBootstrap.account,
                builtinVisibility: serverBootstrap.builtinVisibility ?? {},
                archivedTopicIds: serverBootstrap.archivedTopicIds ?? [],
          erasedStudentIds: serverBootstrap.erasedStudentIds ?? [],
          subscription: serverBootstrap.subscription,
          providerSubscription: serverBootstrap.providerSubscription,
                settings: serverBootstrap.settings,
                students: merged,
                ownedTopics: serverBootstrap.ownedTopics,
                studentTopicLinks: serverBootstrap.studentTopicLinks,
                conceptProgress: serverBootstrap.conceptProgress,
                sessions: sessionsRaw,
              };
              const _t3 = performance.now();
              await persistBootstrap(db, payload);
              console.log(`[boot] persistBootstrap ${(performance.now()-_t3).toFixed(0)}ms`);
              if (useAppStore.getState().token === bootstrap.token) applyBootstrapToStore(payload);
            } catch (err) {
              if (err?.status === 401) setScreen("login");
            }
            flushQueue().catch(() => {});
          })();
        } else if (!await restoreSession()) {
          setScreen("login");
        }
      } catch (error) {
        useAppStore.setState({ authNotice: { key: "auth.loginFailed", diagnostic: loginDiagnosticCode(error, "boot-local") } });
        setScreen("login");
      }
    })();
  }, [setScreen, setVerifyEmailToken, setPasswordResetToken]);

  useEffect(() => {
    if (screen === "home" && pendingCheckoutPlan) {
      setScreen("subscription");
    }
  }, [screen, pendingCheckoutPlan, setScreen]);

  // No access yet → the subscription screen opens by itself once per account
  // (shouldOpenSubscription, wasSubscriptionOffered); afterwards only the
  // user's own tap opens it. Asks the server, not the cached bootstrap, so a
  // subscription bought on another device never sends anyone to the plans.
  const subscriptionOfferedFor = useRef(null);
  useEffect(() => {
    if (screen !== "home" || !account?.id || subscriptionOfferedFor.current === account.id) return;
    if (!showsPaidPlans(account) || wasSubscriptionOffered(account.id)) return;
    subscriptionOfferedFor.current = account.id;
    api.get("/billing/subscription")
      .then((subscription) => {
        useAppStore.setState({ subscription });
        if (shouldOpenSubscription(account, subscription) && useAppStore.getState().screen === "home") {
          markSubscriptionOffered(account.id);
          setScreen("subscription");
        }
      })
      .catch(() => {});
  }, [screen, account, setScreen]);

  // Re-sync from server whenever the tab becomes visible or every 20 s while active.
  // This ensures Device B picks up changes made on Device A even if the tab never hides.
  useEffect(() => {
    let lastSyncAt = 0;
    let syncing = false;
    async function syncFromServer({ force = false } = {}) {
      const syncToken = useAppStore.getState().token;
      if (!syncToken) return;
      if (syncing) return;
      if (!force && Date.now() - lastSyncAt < 15_000) return;
      syncing = true;
      lastSyncAt = Date.now();
      try {
        const db = await getDb();
        // Push queued local edits before pulling: the pull replaces topic
        // links, settings and kv values wholesale, so pulling first briefly
        // reverts an edit whose upload had failed (offline, 5xx) on this device.
        await flushQueue().catch(() => {});
        const [serverBootstrap, sessionsRaw] = await Promise.all([
          api.get("/account/bootstrap"),
          api.get("/sessions?limit=200"),
        ]);
        if (useAppStore.getState().token !== syncToken) return;
        const localStudents = useAppStore.getState().students;
        const merged = mergeStudents(localStudents, serverBootstrap.students);
        const payload = {
          account: serverBootstrap.account,
          builtinVisibility: serverBootstrap.builtinVisibility ?? {},
          archivedTopicIds: serverBootstrap.archivedTopicIds ?? [],
          erasedStudentIds: serverBootstrap.erasedStudentIds ?? [],
          subscription: serverBootstrap.subscription,
          providerSubscription: serverBootstrap.providerSubscription,
          settings: serverBootstrap.settings,
          students: merged,
          ownedTopics: serverBootstrap.ownedTopics,
          studentTopicLinks: serverBootstrap.studentTopicLinks,
          conceptProgress: serverBootstrap.conceptProgress,
          sessions: sessionsRaw,
          kvStore: serverBootstrap.kvStore,
        };
        await persistBootstrap(db, payload);
        if (useAppStore.getState().token === syncToken) applyBootstrapToStore(payload);
      } catch {
        // A temporary network failure must not interrupt local use.
      }
      finally { syncing = false; }
      flushQueue().catch(() => {});
    }
    // Visibility change always syncs immediately — user explicitly switched to this device.
    function onVisible() { if (!document.hidden) syncFromServer({ force: true }); }
    document.addEventListener("visibilitychange", onVisible);
    const interval = setInterval(syncFromServer, 20_000);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(interval);
    };
  }, []);

  const activeStudent = students?.find(s => s.id === activeStudentId);
  const rewardVideos = activeStudent?.rewardVideos || [];
  // A first launch on a browser in a language the app has not got asks for the language before the sign-in form
  const [, languageChosen] = useState(false);
  const askLanguage = screen === "login" && needsFirstLanguage();
  const Screen = SCREENS[screen] ?? NotFoundScreen;
  const activeTopicRecord = topicRecords.find(r => r.meta.id === activeTopicId);
  const timerEnabled = activeTopicRecord?.meta?.requiresTimer === true;

  return (
    <>
      {timerEnabled && <GlobalTimer rewardVideos={rewardVideos} />}
      <ErrorBoundary key={screen}>
        {askLanguage ? <FirstLanguageScreen onDone={() => languageChosen(true)} /> : <Screen />}
      </ErrorBoundary>
      <TopicUiPreviewContext />
      <TopicLanguageDialog />
      <AnnouncementHost />
      <OrientationGuard orientationLock={orientationLock} />
      {screen !== "boot" && screen !== "session" && !askLanguage && <InstallBanner />}
    </>
  );
}
